package co.hernan.lectorpdf;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.Rect;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintDocumentInfo;
import android.print.PrintManager;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.util.Base64;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends Activity {
    private static final String HOST = "app.local";
    private static final int PICK = 41, CHOOSE = 42, CAMERA = 43, SAVE = 44, EXPORT = 45, IMPORT = 46;

    private WebView web;
    private DocStore docs;
    // Abrir no espera a que termine de guardarse o imprimirse otro archivo
    private final ExecutorService work = Executors.newSingleThreadExecutor(), save = Executors.newSingleThreadExecutor();
    private boolean pageReady = false, full = false;
    private String pendingJs;
    private ValueCallback<Uri[]> chooser;
    private Uri shot;
    private String saveId;
    private TextToSpeech tts;
    private int ttsState = 0; // 0 sin iniciar, 1 iniciando, 2 lista, 3 falló
    private Runnable ttsNext;
    private TextRecognizer ocr;
    private static volatile boolean exporting = false;
    private volatile CancellationSignal incoming; // el PDF que está llegando de otra app
    private boolean restored = false; // Android había cerrado la app y la devuelve donde iba
    private AudioFocusRequest focus;
    private boolean speaking = false;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        docs = new DocStore(this);
        // Antes que nada, y también al volver desde Recientes: es justo cuando el teléfono pudo cortar la copia
        if (!exporting) checkBackup(state == null);
        if (state == null) work.execute(() -> { if (!exporting) docs.cleanTemps(); cleanShots(); });
        else {
            restored = true;
            saveId = state.getString("saveId");
            String s = state.getString("shot");
            if (s != null) shot = Uri.parse(s);
        }

        web = new WebView(this);
        web.setBackgroundColor(night() ? 0xFF10131D : 0xFFBDDDF5);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setBuiltInZoomControls(false);
        s.setSupportZoom(false);
        s.setTextZoom(100);
        web.addJavascriptInterface(bridge, "Android");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) { return serve(req.getUrl()); }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                Uri u = req.getUrl();
                // La app es una sola página: nada puede sacarla de ahí. Los enlaces pasan por openUrl, con confirmación
                return !(HOST.equals(u.getHost()) && "/index.html".equals(u.getPath()));
            }

            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                // Sin esto Android cierra toda la app. Los cambios sin guardar vuelven del borrador
                pageReady = false;
                ViewGroup p = (ViewGroup) v.getParent();
                if (p != null) p.removeView(v);
                v.destroy();
                web = null;
                toast("El teléfono se quedó sin memoria. Se reinició el lector.");
                if (!isFinishing() && !isDestroyed()) recreate();
                return true;
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                pageReady = true;
                if (pendingJs != null) { v.evaluateJavascript(pendingJs, null); pendingJs = null; }
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (chooser != null) chooser.onReceiveValue(null);
                chooser = cb;
                String type = p.getAcceptTypes().length > 0 && !p.getAcceptTypes()[0].isEmpty() ? p.getAcceptTypes()[0] : "*/*";
                try {
                    if (p.isCaptureEnabled()) {
                        String name = System.currentTimeMillis() + ".jpg";
                        FilesProvider.shotFile(MainActivity.this, name).createNewFile();
                        shot = FilesProvider.shot(name);
                        Intent i = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                        i.putExtra(MediaStore.EXTRA_OUTPUT, shot);
                        i.setClipData(ClipData.newRawUri("", shot));
                        i.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivityForResult(i, CAMERA);
                    } else {
                        Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                        i.addCategory(Intent.CATEGORY_OPENABLE);
                        i.setType(type);
                        i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                        startActivityForResult(i, CHOOSE);
                    }
                } catch (Exception e) {
                    toast(p.isCaptureEnabled() ? "No se pudo abrir la cámara" : "No hay selector de archivos");
                    chooser = null;
                    cb.onReceiveValue(null);
                }
                return true;
            }
        });

        if (state == null) handle(getIntent());
        web.loadUrl("https://" + HOST + "/index.html");
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        out.putString("saveId", saveId);
        if (shot != null) out.putString("shot", shot.toString());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handle(intent);
    }

    @Override
    public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        js("window.onTheme&&onTheme(" + night() + ");window.onFont&&onFont(" + c.fontScale + ")");
    }

    @Override
    protected void onDestroy() {
        if (tts != null) tts.shutdown();
        if (ocr != null) ocr.close();
        audio(false);
        work.shutdown();
        save.shutdown();
        if (web != null) web.destroy();
        super.onDestroy();
    }

    private void cleanShots() {
        File[] l = new File(getCacheDir(), "shots").listFiles();
        if (l != null) for (File f : l) f.delete();
    }

    /** Datos de la copia en curso. Van en un archivo porque Android puede cerrar la pantalla mientras se elige el destino. */
    private File backupFile(boolean started) { return new File(getNoBackupFilesDir(), started ? "respaldo.enmarcha" : "respaldo.json"); }

    /** Si la app se cerró a mitad de una copia, ese archivo quedó incompleto: hay que decirlo. */
    private void checkBackup(boolean fresh) {
        if (backupFile(true).delete()) toast("La última copia de seguridad no terminó y está incompleta. Vuelve a crearla.");
        if (fresh) backupFile(false).delete(); // si no, el usuario aún puede estar eligiendo dónde guardarla
    }

    private boolean night() {
        return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    private void toast(String t) { runOnUiThread(() -> Toast.makeText(this, t, Toast.LENGTH_LONG).show()); }

    private void js(String code) {
        runOnUiThread(() -> { if (pageReady && web != null && !isDestroyed()) web.evaluateJavascript(code, null); });
    }

    /** Como js, pero si la página todavía está cargando lo ejecuta al terminar. */
    private void jsSoon(String code) {
        runOnUiThread(() -> { if (pageReady && web != null) web.evaluateJavascript(code, null); else pendingJs = pendingJs == null ? code : pendingJs + ";" + code; });
    }

    private void handle(Intent intent) {
        // Volver desde Recientes repite el mensaje anterior, ya sin permiso para leer el archivo
        if (intent == null || (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        String act = intent.getAction() == null ? "" : intent.getAction();
        if (act.startsWith("co.hernan.lectorpdf.")) {
            String k = act.substring(20);
            if (k.equals("ABRIR")) bridge.pick();
            else if (k.equals("ESCANEAR") || k.equals("SEGUIR")) jsSoon("window.onShortcut&&onShortcut('" + (k.equals("SEGUIR") ? "read" : "scan") + "')");
            return;
        }
        if (receive(intent, act)) return;
        Uri uri = null;
        try {
            if (Intent.ACTION_VIEW.equals(intent.getAction())) uri = intent.getData();
            else if (Intent.ACTION_SEND.equals(intent.getAction()) && intent.getExtras() != null) {
                Object o = intent.getExtras().get(Intent.EXTRA_STREAM);
                if (o instanceof Uri) uri = (Uri) o;
            }
        } catch (RuntimeException ignored) { }
        if (uri == null) return;
        if (!"content".equals(uri.getScheme()) || FilesProvider.AUTH.equals(uri.getAuthority())) { toast("No se pudo abrir ese archivo"); return; }
        CancellationSignal stop = new CancellationSignal(), before = incoming;
        incoming = stop;
        if (before != null) before.cancel(); // vale el último que se mandó
        jsSoon("window.onIncoming&&onIncoming()");
        setDocument(uri, false, stop);
    }

    /** Fotos, o varios PDF a la vez, compartidos desde otra app: se copian y la página decide qué hacer con ellos. */
    private boolean receive(Intent intent, String act) {
        boolean many = Intent.ACTION_SEND_MULTIPLE.equals(act), photo = intent.getType() != null && intent.getType().startsWith("image/");
        if (!many && !(photo && Intent.ACTION_SEND.equals(act))) return false;
        List<Uri> l = new ArrayList<>();
        try {
            Object o = intent.getExtras() == null ? null : intent.getExtras().get(Intent.EXTRA_STREAM);
            if (o instanceof Uri) l.add((Uri) o);
            else if (o instanceof List) for (Object x : (List<?>) o) if (x instanceof Uri) l.add((Uri) x);
        } catch (RuntimeException ignored) { }
        if (l.size() == 1 && !photo) { setShared(l.get(0)); return true; }
        work.execute(() -> {
            JSONArray out = new JSONArray();
            long t = System.currentTimeMillis();
            int n = 0;
            for (Uri u : l) {
                if (n >= 100 || !"content".equals(u.getScheme()) || FilesProvider.AUTH.equals(u.getAuthority())) continue;
                String f = t + "-" + n++ + (photo ? ".jpg" : ".pdf");
                try {
                    File to = FilesProvider.shotFile(this, f);
                    try (InputStream in = getContentResolver().openInputStream(u); OutputStream o = new FileOutputStream(to)) {
                        if (in == null) continue;
                        Backup.copy(in, o);
                    }
                    out.put(new JSONObject().put("f", f).put("n", nameOf(u, f)));
                } catch (Exception ignored) { }
            }
            if (out.length() == 0) { toast("No se pudieron recibir los archivos"); return; }
            jsSoon("window.onShared&&onShared('" + (photo ? "img" : "pdf") + "'," + safe(out.toString()) + ")");
        });
        return true;
    }

    private void setShared(Uri uri) {
        if (!"content".equals(uri.getScheme()) || FilesProvider.AUTH.equals(uri.getAuthority())) { toast("No se pudo abrir ese archivo"); return; }
        CancellationSignal stop = new CancellationSignal();
        incoming = stop;
        jsSoon("window.onIncoming&&onIncoming()");
        setDocument(uri, false, stop);
    }

    private String nameOf(Uri uri, String other) {
        try (Cursor c = getContentResolver().query(uri, null, null, null, null)) {
            int n = c == null ? -1 : c.getColumnIndex(OpenableColumns.DISPLAY_NAME);
            if (n >= 0 && c.moveToFirst() && !c.isNull(n)) return c.getString(n);
        } catch (Exception ignored) { }
        return other;
    }

    private void setDocument(Uri uri, boolean persistable, CancellationSignal stop) {
        work.execute(() -> {
            String name = uri.getLastPathSegment();
            long size = -1;
            try (Cursor c = getContentResolver().query(uri, null, null, null, null)) {
                if (c != null && c.moveToFirst()) {
                    int n = c.getColumnIndex(OpenableColumns.DISPLAY_NAME), z = c.getColumnIndex(OpenableColumns.SIZE);
                    if (n >= 0 && !c.isNull(n)) name = c.getString(n);
                    if (z >= 0 && !c.isNull(z)) size = c.getLong(z);
                }
            } catch (Exception ignored) { }
            if (name == null || name.isEmpty()) name = "documento.pdf";
            try {
                String id = docs.register(uri, name, persistable, stop);
                String code = "window.openFromApp&&openFromApp(" + JSONObject.quote(id) + "," + JSONObject.quote(name) + "," + size + "," + !persistable + ")";
                if (incoming == stop) incoming = null;
                if (!stop.isCanceled()) jsSoon(code);
            } catch (Exception e) {
                if (stop.isCanceled()) return; // lo canceló el usuario, o llegó otro después
                if (incoming == stop) incoming = null;
                jsSoon("window.onIncomingEnd&&onIncomingEnd()");
                toast(e instanceof DocStore.NotPdf ? "Ese archivo no es un PDF" : docs.free() < (20L << 20) ? "No hay espacio en el teléfono para abrir ese archivo" : "No se pudo abrir ese archivo");
            }
        });
    }

    private static WebResourceResponse notFound(Map<String, String> h) {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", h, new ByteArrayInputStream(new byte[0]));
    }

    private WebResourceResponse serve(Uri url) {
        String scheme = url.getScheme();
        if ("data".equals(scheme) || "blob".equals(scheme)) return null;
        Map<String, String> h = new HashMap<>();
        h.put("Cache-Control", "no-store");
        h.put("X-Content-Type-Options", "nosniff");
        if (!HOST.equals(url.getHost())) return notFound(h); // la app nunca carga nada de internet
        String path = url.getPath() == null ? "/" : url.getPath();
        try {
            if (path.startsWith("/doc/")) return new WebResourceResponse("application/pdf", null, 200, "OK", h, docs.open(path.substring(5)));
            if (path.startsWith("/shot/")) return new WebResourceResponse(FilesProvider.mime(path), null, 200, "OK", h, new FileInputStream(FilesProvider.shotFile(this, path.substring(6))));
            String file = path.substring(1);
            if (file.isEmpty()) file = "index.html";
            String mime = file.endsWith(".html") ? "text/html" : file.endsWith(".js") ? "application/javascript"
                    : file.endsWith(".css") ? "text/css" : file.endsWith(".txt") ? "text/plain" : file.endsWith(".woff") ? "font/woff" : "application/octet-stream";
            return new WebResourceResponse(mime, file.endsWith(".woff") ? null : "utf-8", 200, "OK", h, getAssets().open(file));
        } catch (Exception e) { return notFound(h); }
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        boolean ok = res == RESULT_OK;
        if (req == PICK && ok && data != null && data.getData() != null) setDocument(data.getData(), true, new CancellationSignal());
        if (req == CHOOSE || req == CAMERA) {
            Uri[] out = null;
            if (ok && req == CAMERA && shot != null) out = new Uri[]{shot};
            else if (ok && data != null) {
                ClipData c = data.getClipData();
                if (c != null && c.getItemCount() > 0) {
                    out = new Uri[c.getItemCount()];
                    for (int i = 0; i < out.length; i++) out[i] = c.getItemAt(i).getUri();
                } else if (data.getData() != null) out = new Uri[]{data.getData()};
            }
            if (chooser != null) chooser.onReceiveValue(out);
            else if (req == CAMERA && out != null) {
                // Android cerró la app con la cámara abierta: la foto se entrega a la página nueva
                String code = "window.onOrphan&&onOrphan(" + JSONObject.quote(shot.getLastPathSegment()) + ")";
                jsSoon(code);
            }
            chooser = null;
            shot = null;
        }
        if (req == SAVE && ok && data != null && data.getData() != null && saveId != null) {
            Uri to = data.getData();
            String id = saveId;
            writeTo(to, out -> {
                try (InputStream in = docs.open(id)) { Backup.copy(in, out); }
            }, "Guardado en el teléfono");
        }
        if (req == EXPORT && !ok) backupFile(false).delete();
        if (req == EXPORT && ok && data != null && data.getData() != null) export(data.getData());
        if (req == IMPORT && ok && data != null && data.getData() != null) {
            Uri from = data.getData();
            jsSoon("window.onBackup&&onBackup(true,'Restaurando… No cierres la app.')");
            save.execute(() -> {
                String json = null, why = null;
                try (InputStream in = getContentResolver().openInputStream(from)) {
                    json = in == null ? null : Backup.read(docs, in);
                    // El texto pasa por JSONObject: así solo llega a la página como datos
                    if (json != null) json = safe(new JSONObject(json).toString());
                } catch (Backup.NoSpace e) { why = "No hay espacio en el teléfono para restaurar la copia"; }
                catch (org.json.JSONException e) { why = "La copia está dañada"; }
                catch (Exception e) { why = "No se pudo leer la copia: está incompleta o dañada"; }
                jsSoon("window.onRestore&&onRestore(" + (json == null || why != null ? "null" : json) + "," + (why == null ? "null" : JSONObject.quote(why)) + ")");
            });
        }
    }

    private void export(Uri to) {
        jsSoon("window.onBackup&&onBackup(true)");
        exporting = true;
        save.execute(() -> {
            String say;
            try {
                backupFile(true).createNewFile();
                JSONObject o;
                try (InputStream in = new FileInputStream(backupFile(false))) {
                    java.io.ByteArrayOutputStream b = new java.io.ByteArrayOutputStream();
                    Backup.copy(in, b);
                    o = new JSONObject(b.toString("UTF-8"));
                }
                JSONArray a = o.getJSONArray("ids");
                List<String> ids = new ArrayList<>();
                for (int i = 0; i < a.length(); i++) ids.add(a.getString(i));
                int n;
                try (OutputStream out = getContentResolver().openOutputStream(to, "wt")) {
                    if (out == null) throw new java.io.IOException();
                    n = Backup.write(docs, o.getString("json"), ids, out);
                }
                say = n == 0 ? "Copia guardada" : "Copia guardada, pero " + n + (n == 1 ? " documento no se pudo leer (está en la nube o se borró) y no se incluyó" : " documentos no se pudieron leer (están en la nube o se borraron) y no se incluyeron");
            } catch (Exception e) {
                // Una copia a medias engaña: se borra
                try { DocumentsContract.deleteDocument(getContentResolver(), to); } catch (Exception ignored) { }
                say = "No se pudo guardar la copia. Revisa el espacio libre o la conexión e inténtalo de nuevo.";
            }
            backupFile(false).delete();
            backupFile(true).delete();
            exporting = false;
            jsSoon("window.onBackup&&onBackup(false," + JSONObject.quote(say) + ")");
            if (isDestroyed()) toast(say);
        });
    }

    private interface Writer { void to(OutputStream out) throws Exception; }

    /** Avisa solo cuando el archivo quedó cerrado; si falla, no deja un archivo a medias que antes no existía. */
    private void writeTo(Uri to, Writer w, String done) {
        save.execute(() -> {
            boolean fresh = false;
            try (Cursor c = getContentResolver().query(to, new String[]{OpenableColumns.SIZE}, null, null, null)) {
                fresh = c != null && c.moveToFirst() && !c.isNull(0) && c.getLong(0) == 0;
            } catch (Exception ignored) { }
            try {
                try (OutputStream out = getContentResolver().openOutputStream(to, "wt")) {
                    if (out == null) throw new java.io.IOException();
                    w.to(out);
                }
                toast(done);
            } catch (Exception e) {
                if (fresh) try { DocumentsContract.deleteDocument(getContentResolver(), to); } catch (Exception ignored) { }
                toast("No se pudo guardar el archivo. Revisa el espacio libre o la conexión.");
            }
        });
    }

    private static String safe(String json) { return json.replace("\u2028", " ").replace("\u2029", " "); }

    @Override
    public void onBackPressed() {
        if (full) { setFull(false); return; }
        if (!pageReady || web == null) { super.onBackPressed(); return; }
        web.evaluateJavascript("window.onBack?onBack():false", r -> { if (!"true".equals(r)) finish(); });
    }

    @SuppressWarnings("deprecation")
    private void setFull(boolean on) {
        full = on;
        View d = getWindow().getDecorView();
        if (Build.VERSION.SDK_INT >= 28) { // sin franja negra junto a la cámara
            WindowManager.LayoutParams p = getWindow().getAttributes();
            p.layoutInDisplayCutoutMode = on ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_DEFAULT;
            getWindow().setAttributes(p);
        }
        if (on) {
            d.setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        } else {
            d.setSystemUiVisibility(0);
            if (!speaking) getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            js("bars()");
        }
    }

    private void withVoice(Runnable r) {
        if (ttsState == 2) { r.run(); return; }
        ttsNext = r;
        if (ttsState == 1) return;
        ttsState = 1;
        tts = new TextToSpeech(this, st -> runOnUiThread(() -> {
            if (isDestroyed()) return; // se cerró mientras arrancaba
            // Sin motor de voz Android contesta antes de entregar el objeto: también hay que avisar
            ttsState = st == TextToSpeech.SUCCESS && tts != null ? 2 : 3;
            if (ttsState == 2) tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String id) { }
                @Override public void onDone(String id) { spoken(id, true); }
                @Override public void onError(String id) { spoken(id, false); }
            });
            Runnable n = ttsNext;
            ttsNext = null;
            if (n != null) n.run();
        }));
    }

    private void spoken(String id, boolean ok) {
        if (!ok) resetVoice();
        js("window.onSpeech&&onSpeech(" + JSONObject.quote(id) + "," + ok + ")");
    }

    private void noVoice(String id) { audio(false); js("window.onSpeech&&onSpeech(" + JSONObject.quote(id) + ",\"voz\")"); }

    /** Tras un fallo se empieza de cero la próxima vez, sin tener que cerrar la app. */
    private void resetVoice() {
        runOnUiThread(() -> {
            if (tts != null) tts.shutdown();
            tts = null;
            ttsState = 0;
            audio(false);
        });
    }

    /** Pide el sonido al empezar a leer y lo devuelve al parar; mientras lee, la pantalla no se apaga. */
    @SuppressWarnings("deprecation")
    private void audio(boolean on) {
        if (on == speaking) return;
        AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        if (on) {
            int r;
            if (Build.VERSION.SDK_INT >= 26) {
                focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                        .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
                        .setOnAudioFocusChangeListener(focusChange).build();
                r = am.requestAudioFocus(focus);
            } else r = am.requestAudioFocus(focusChange, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN);
            speaking = r == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
            if (speaking) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        } else {
            speaking = false;
            if (Build.VERSION.SDK_INT >= 26) { if (focus != null) am.abandonAudioFocusRequest(focus); }
            else am.abandonAudioFocus(focusChange);
            if (!full) getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        }
    }

    private final AudioManager.OnAudioFocusChangeListener focusChange = c -> {
        if (c == AudioManager.AUDIOFOCUS_LOSS) js("window.onAudioLost&&onAudioLost()");
        else if (c == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) { // una llamada o un mensaje: se calla sin soltar el turno
            js("window.onAudioLost&&onAudioLost(true)");
            if (tts != null && ttsState == 2) tts.stop();
        } else if (c == AudioManager.AUDIOFOCUS_GAIN) js("window.onAudioBack&&onAudioBack()");
    };

    /** Prefiere una voz que funcione sin internet: el texto del PDF no debería salir del teléfono. */
    private boolean pickVoice(Locale l) {
        int a = tts.setLanguage(l);
        if (a == TextToSpeech.LANG_MISSING_DATA || a == TextToSpeech.LANG_NOT_SUPPORTED) a = tts.setLanguage(new Locale(l.getLanguage()));
        if (a == TextToSpeech.LANG_MISSING_DATA || a == TextToSpeech.LANG_NOT_SUPPORTED) return false;
        try {
            Voice now = tts.getVoice();
            if (now == null || !now.isNetworkConnectionRequired()) return true;
            Voice best = null;
            for (Voice v : tts.getVoices()) {
                if (v.isNetworkConnectionRequired() || !v.getLocale().getLanguage().equals(l.getLanguage())
                        || v.getFeatures() != null && v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) continue;
                if (best == null || v.getLocale().getCountry().equals(l.getCountry())) best = v;
            }
            if (best == null) return false;
            tts.setVoice(best);
        } catch (Exception ignored) { }
        return true;
    }

    private final Bridge bridge = new Bridge();

    private class Bridge {
        private File out;
        private FileOutputStream stream;
        private String outName;

        @JavascriptInterface
        public void pick() {
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("application/pdf");
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
                try { startActivityForResult(i, PICK); } catch (Exception e) { toast("No hay selector de archivos"); }
            });
        }

        @JavascriptInterface public void toggleFull() { runOnUiThread(() -> setFull(!full)); }
        @JavascriptInterface public boolean isNight() { return night(); }

        @SuppressWarnings("deprecation")
        @JavascriptInterface
        public void bars(String top, boolean darkIconsTop, String bottom, boolean darkIconsBottom) {
            runOnUiThread(() -> {
                if (full) return;
                Window w = getWindow();
                w.setStatusBarColor(Color.parseColor(top));
                int f = darkIconsTop ? View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR : 0;
                if (android.os.Build.VERSION.SDK_INT >= 26) {
                    w.setNavigationBarColor(Color.parseColor(bottom));
                    if (darkIconsBottom) f |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                }
                w.getDecorView().setSystemUiVisibility(f);
            });
        }

        /* Guardado por partes: un PDF grande no cabe en un solo mensaje */
        @JavascriptInterface
        public synchronized String saveBegin(String name) {
            try {
                if (stream != null) { stream.close(); out.delete(); }
                out = docs.temp();
                stream = new FileOutputStream(out);
                outName = name;
                return out.getName();
            } catch (Exception e) { stream = null; return ""; }
        }

        @JavascriptInterface
        public synchronized boolean saveChunk(String token, String data) {
            if (stream == null || !out.getName().equals(token)) return false;
            try { stream.write(Base64.decode(data, Base64.DEFAULT)); return true; }
            catch (Exception e) {
                try { stream.close(); } catch (Exception ignored) { }
                stream = null;
                out.delete();
                return false;
            }
        }

        @JavascriptInterface
        public synchronized String saveEnd(String token) {
            if (stream == null || !out.getName().equals(token)) return "";
            try {
                stream.close();
                stream = null;
                return docs.adopt(out, "n" + Long.toString(System.currentTimeMillis(), 36) + Integer.toString((int) (Math.random() * 1e6), 36), outName);
            } catch (Exception e) { stream = null; return ""; }
        }

        @JavascriptInterface public void rename(String id, String name) { docs.rename(id, name); }
        @JavascriptInterface public void cancelIncoming() { CancellationSignal c = incoming; incoming = null; if (c != null) c.cancel(); }
        @JavascriptInterface public boolean readable(String id) { return docs.readable(id); }
        @JavascriptInterface public boolean known(String id) { return docs.known(id); }
        /** Solo la primera vez: si se recarga la página por un fallo, no se vuelve a abrir lo que pudo causarlo. */
        @JavascriptInterface public boolean restored() { boolean r = restored; restored = false; return r; }
        @JavascriptInterface public void leave() { runOnUiThread(() -> moveTaskToBack(true)); }

        @JavascriptInterface
        public void keep(String id) {
            save.execute(() -> {
                boolean ok = true;
                try { docs.keep(id); } catch (Exception e) { ok = false; }
                js("window.onKept&&onKept(" + JSONObject.quote(id) + "," + ok + ")");
            });
        }

        @JavascriptInterface
        public void shareText(String t) {
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType("text/plain");
                i.putExtra(Intent.EXTRA_TEXT, t);
                try { startActivity(Intent.createChooser(i, "Compartir")); } catch (Exception e) { toast("El texto es demasiado largo para compartirlo"); }
            });
        }

        @JavascriptInterface
        public void shareMany(String ids) {
            runOnUiThread(() -> {
                try {
                    JSONArray a = new JSONArray(ids);
                    ArrayList<Uri> l = new ArrayList<>();
                    ClipData c = null;
                    String mime = null;
                    for (int k = 0; k < a.length(); k++) {
                        String id = a.getString(k);
                        if (!DocStore.validId(id)) continue;
                        String name = docs.name(id);
                        Uri u = FilesProvider.doc(id, name);
                        l.add(u);
                        if (c == null) c = ClipData.newRawUri(name, u); else c.addItem(new ClipData.Item(u));
                        mime = mime == null || mime.equals(FilesProvider.mime(name)) ? FilesProvider.mime(name) : "*/*";
                    }
                    if (l.isEmpty()) return;
                    Intent i = new Intent(Intent.ACTION_SEND_MULTIPLE);
                    i.setType(mime);
                    i.putParcelableArrayListExtra(Intent.EXTRA_STREAM, l);
                    i.setClipData(c);
                    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivity(Intent.createChooser(i, "Compartir"));
                } catch (Exception e) { toast("No se pudo compartir"); }
            });
        }

        @JavascriptInterface public void forget(String id) { docs.forget(id); }

        @JavascriptInterface
        public void share(String id) {
            if (!DocStore.validId(id)) return;
            runOnUiThread(() -> {
                String name = docs.name(id);
                Uri u = FilesProvider.doc(id, name);
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType(FilesProvider.mime(name));
                i.putExtra(Intent.EXTRA_STREAM, u);
                i.setClipData(ClipData.newRawUri(name, u));
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                try { startActivity(Intent.createChooser(i, "Compartir")); } catch (Exception ignored) { }
            });
        }

        @JavascriptInterface
        public void saveAs(String id) {
            if (!DocStore.validId(id)) return;
            runOnUiThread(() -> {
                saveId = id;
                String name = docs.name(id);
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType(FilesProvider.mime(name));
                i.putExtra(Intent.EXTRA_TITLE, name);
                try { startActivityForResult(i, SAVE); } catch (Exception e) { toast("No hay dónde guardar el archivo"); }
            });
        }

        @JavascriptInterface
        public void copy(String t) {
            runOnUiThread(() -> ((ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("Texto", t)));
        }

        @JavascriptInterface
        public void speak(String id, String text, String lang, float rate) {
            runOnUiThread(() -> withVoice(() -> {
                if (ttsState != 2) { noVoice(id); resetVoice(); return; }
                if (!pickVoice(Locale.forLanguageTag(lang))) { noVoice(id); return; }
                audio(true);
                tts.setSpeechRate(rate);
                if (tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, id) != TextToSpeech.SUCCESS) spoken(id, false);
            }));
        }

        @JavascriptInterface public void hush() { runOnUiThread(() -> { ttsNext = null; if (tts != null && ttsState == 2) tts.stop(); audio(false); }); }

        @JavascriptInterface public String version() { return BuildConfig.VERSION_NAME; }
        @JavascriptInterface public float fontScale() { return getResources().getConfiguration().fontScale; }
        @JavascriptInterface public void dropShots() { work.execute(() -> cleanShots()); }

        @JavascriptInterface
        public void openUrl(String url) {
            Uri u = Uri.parse(url);
            String c = u.getScheme() == null ? "" : u.getScheme().toLowerCase(Locale.ROOT);
            // Un PDF solo puede abrir enlaces normales, nunca otras partes del teléfono
            if (!(c.equals("https") || c.equals("http") || c.equals("mailto") || c.equals("tel"))) return;
            runOnUiThread(() -> {
                try { startActivity(new Intent(c.equals("tel") ? Intent.ACTION_DIAL : Intent.ACTION_VIEW, u)); }
                catch (Exception e) { toast("No hay una app para abrir ese enlace"); }
            });
        }

        @JavascriptInterface
        public void prune(String ids) {
            try {
                Set<String> keep = new HashSet<>();
                JSONArray a = new JSONArray(ids);
                for (int i = 0; i < a.length(); i++) keep.add(a.getString(i));
                if (!keep.isEmpty()) work.execute(() -> docs.prune(keep));
            } catch (Exception ignored) { }
        }

        @JavascriptInterface
        public void exportAll(String json, String ids, String name) {
            if (exporting) { toast("Ya se está guardando una copia"); return; }
            try (OutputStream o = new FileOutputStream(backupFile(false))) {
                o.write(new JSONObject().put("json", json).put("ids", new JSONArray(ids)).toString().getBytes("UTF-8"));
            } catch (Exception e) { toast("No hay espacio para preparar la copia"); return; }
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("application/zip");
                i.putExtra(Intent.EXTRA_TITLE, name);
                try { startActivityForResult(i, EXPORT); } catch (Exception e) { toast("No hay dónde guardar la copia"); }
            });
        }

        @JavascriptInterface
        public void importAll() {
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                i.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"application/zip", "application/x-zip-compressed", "application/octet-stream"});
                try { startActivityForResult(i, IMPORT); } catch (Exception e) { toast("No hay selector de archivos"); }
            });
        }

        @JavascriptInterface
        public void ocr(int id, String jpeg) {
            byte[] b = Base64.decode(jpeg, Base64.DEFAULT);
            Bitmap bmp = BitmapFactory.decodeByteArray(b, 0, b.length);
            if (bmp == null) { js("onOcr(" + id + ",null)"); return; }
            runOnUiThread(() -> {
                try {
                    if (ocr == null) ocr = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
                    ocr.process(InputImage.fromBitmap(bmp, 0))
                            .addOnSuccessListener(t -> js("onOcr(" + id + "," + lines(t) + ")"))
                            .addOnFailureListener(e -> js("onOcr(" + id + ",null)"));
                } catch (Exception e) { js("onOcr(" + id + ",null)"); }
            });
        }

        private String lines(Text t) {
            JSONArray a = new JSONArray();
            for (Text.TextBlock k : t.getTextBlocks()) for (Text.Line l : k.getLines()) {
                Rect r = l.getBoundingBox();
                if (r == null) continue;
                try { a.put(new JSONObject().put("t", l.getText()).put("x", r.left).put("y", r.top).put("w", r.width()).put("h", r.height())); }
                catch (Exception ignored) { }
            }
            // Separadores de línea que JavaScript antiguo no acepta dentro de un texto
            return safe(a.toString());
        }

        @JavascriptInterface
        public void print(String id) {
            if (!DocStore.validId(id)) return;
            runOnUiThread(() -> {
                String name = docs.name(id);
                PrintDocumentAdapter ad = new PrintDocumentAdapter() {
                    @Override
                    public void onLayout(PrintAttributes o, PrintAttributes n, CancellationSignal c, LayoutResultCallback cb, Bundle x) {
                        if (c.isCanceled()) { cb.onLayoutCancelled(); return; }
                        cb.onLayoutFinished(new PrintDocumentInfo.Builder(name).setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT).build(), !n.equals(o));
                    }

                    @Override
                    public void onWrite(PageRange[] p, ParcelFileDescriptor to, CancellationSignal c, WriteResultCallback cb) {
                        save.execute(() -> {
                            try (InputStream in = docs.open(id); OutputStream out = new FileOutputStream(to.getFileDescriptor())) {
                                Backup.copy(in, out);
                                cb.onWriteFinished(new PageRange[]{PageRange.ALL_PAGES});
                            } catch (Exception e) { cb.onWriteFailed("No se pudo leer el PDF"); }
                        });
                    }
                };
                try { ((PrintManager) getSystemService(Context.PRINT_SERVICE)).print(name, ad, null); }
                catch (Exception e) { toast("No se pudo abrir la impresión"); }
            });
        }
    }
}
