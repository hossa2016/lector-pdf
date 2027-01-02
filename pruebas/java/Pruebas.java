package co.hernan.lectorpdf;

import android.app.Activity;
import android.content.*;
import android.net.Uri;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.webkit.WebView;
import android.widget.Toast;

import java.io.*;
import java.util.*;
import java.util.concurrent.TimeUnit;
import java.util.zip.*;

public class Pruebas {
    static int malos = 0;
    static void ok(String n, boolean c) { if (!c) malos++; System.out.println((c ? "OK  " : "MAL ") + n + (c ? "" : "  js=" + WebView.js + " avisos=" + Toast.shown)); }
    static byte[] pdf(int n) { byte[] b = new byte[n]; new Random(n).nextBytes(b); System.arraycopy("%PDF-1.4".getBytes(), 0, b, 0, 8); return b; }
    /** Hace de hilo principal durante un rato */
    static void corre(long ms) throws Exception { long f = System.currentTimeMillis() + ms; while (System.currentTimeMillis() < f) { Runnable r = Activity.q.poll(10, TimeUnit.MILLISECONDS); if (r != null) r.run(); } }
    static void limpia() { WebView.js.clear(); Toast.shown.clear(); ContentResolver.log.clear(); }
    static MainActivity nueva(Bundle s, boolean lista) { MainActivity a = new MainActivity(); a.onCreate(s); if (lista) WebView.client.onPageFinished(new WebView(a), ""); return a; }
    static Object puente(String m, Object... x) throws Exception { for (var k : WebView.bridge.getClass().getDeclaredMethods()) if (k.getName().equals(m)) { k.setAccessible(true); return k.invoke(WebView.bridge, x); } throw new Exception(m); }
    static Intent ver(String u) { return new Intent(Intent.ACTION_VIEW, Uri.parse(u)); }
    static boolean js(String t) { return String.join(";", WebView.js).contains(t); }
    static int cuantos(String t) { return String.join(";", WebView.js).split(java.util.regex.Pattern.quote(t), -1).length - 1; }
    static InputStream lento(int trozos, int ms) {
        return new InputStream() { int k = 0; volatile boolean c;
            public int read() { return 0; }
            public int read(byte[] b) throws IOException { if (c) throw new IOException("cerrado"); if (k++ >= trozos) return -1; try { Thread.sleep(ms); } catch (Exception e) { } byte[] p = pdf(1000); System.arraycopy(p, 0, b, 0, 1000); return 1000; }
            public void close() { c = true; } };
    }
    static byte[] zip(String json, Map<String, byte[]> d) throws IOException { var o = new ByteArrayOutputStream(); try (var z = new ZipOutputStream(o)) { z.putNextEntry(new ZipEntry("datos.json")); z.write(json.getBytes()); for (var e : d.entrySet()) { z.putNextEntry(new ZipEntry("docs/" + e.getKey())); z.write(e.getValue()); } } return o.toByteArray(); }
    static File docs() { return new File("/tmp/dobles/nb/docs"); }

    public static void main(String[] q) {
        try { todo(); } catch (Throwable e) { e.printStackTrace(System.out); malos++; }
        System.exit(malos > 0 ? 1 : 0);
    }

    static void todo() throws Exception {
        Activity.ui = Thread.currentThread();
        ContentResolver.files.put("content://nube/A", () -> lento(50, 40));
        ContentResolver.files.put("content://tel/B", () -> new ByteArrayInputStream(pdf(2000)));
        ContentResolver.files.put("content://tel/C", () -> new ByteArrayInputStream(pdf(3000)));
        ContentResolver.files.put("content://tel/foto", () -> new ByteArrayInputStream(new byte[500]));
        MainActivity a = nueva(null, true); corre(100); limpia();

        a.onNewIntent(ver("content://tel/C")); corre(250); ok("«Abrir con» desde otra app abre el PDF", js("openFromApp") && Toast.shown.isEmpty()); limpia();
        a.onNewIntent(ver("content://tel/foto")); corre(250); ok("  y dice si no es un PDF", !js("openFromApp") && js("onIncomingEnd") && Toast.shown.toString().contains("no es un PDF")); limpia();
        a.onNewIntent(ver("content://nube/A")); corre(200); puente("cancelIncoming"); corre(300); ok("cancelar a mitad no abre nada ni muestra error", !js("openFromApp") && Toast.shown.isEmpty()); limpia();
        a.onActivityResult(41, -1, new Intent("", Uri.parse("content://tel/B"))); corre(300); ok("  y «Abrir PDF» sigue funcionando", js("openFromApp")); limpia();
        ContentResolver.queryDelay.put("content://nube/A", 500L);
        a.onNewIntent(ver("content://nube/A")); corre(150); puente("cancelIncoming"); corre(50); a.onNewIntent(ver("content://tel/C")); corre(1200); ok("cancelar uno y abrir otro: solo se abre el segundo", cuantos("openFromApp&&") == 1); limpia();
        ContentResolver.queryDelay.clear();
        MainActivity frio = new MainActivity(); frio.setIntent(ver("content://tel/C")); frio.onCreate(null); corre(300); WebView.client.onPageFinished(new WebView(frio), ""); corre(50);
        ok("arranque en frío: espera y documento llegan en orden", String.join(";", WebView.js).indexOf("onIncoming&&") >= 0 && String.join(";", WebView.js).indexOf("onIncoming&&") < String.join(";", WebView.js).indexOf("openFromApp&&")); limpia();
        ok("sin restos temporales", Arrays.stream(docs().list()).noneMatch(n -> n.endsWith(".tmp")));

        // Varias fotos y accesos directos
        Bundle b = new Bundle(); b.put(Intent.EXTRA_STREAM, new ArrayList<>(List.of(Uri.parse("content://tel/foto"), Uri.parse("content://tel/foto"))));
        a.onNewIntent(new Intent(Intent.ACTION_SEND_MULTIPLE).setType("image/*").con(b)); corre(250); ok("compartir varias fotos hacia la app", js("onShared('img'") && cuantos("\"f\"") == 2); limpia();
        a.onNewIntent(new Intent("co.hernan.lectorpdf.SEGUIR")); corre(50); ok("acceso «Seguir leyendo»", js("onShortcut('read')")); limpia();

        // Copia de todo
        File marca = new File("/tmp/dobles/nb/respaldo.enmarcha"); marca.createNewFile(); nueva(new Bundle(), true); corre(200); ok("una copia cortada se avisa al volver desde Recientes", Toast.shown.toString().contains("no terminó")); limpia();
        DocStore d = new DocStore(new Context()); String idB = d.register(Uri.parse("content://tel/B"), "B.pdf", false, new android.os.CancellationSignal());
        puente("exportAll", "{\"v\":1}", "[\"" + idB + "\"]", "x.zip"); corre(50); limpia();
        MainActivity r = nueva(new Bundle(), false); r.onActivityResult(45, -1, new Intent("", Uri.parse("content://salida.zip"))); corre(300); WebView.client.onPageFinished(new WebView(r), ""); corre(50);
        ok("la copia sobrevive a que Android cierre la pantalla", js("onBackup(true") && js("Copia guardada\"")); limpia();
        ContentResolver.files.put("content://nube/D", () -> { throw new IOException("sin red"); }); String idD = d.register(Uri.parse("content://nube/D"), "D.pdf", true, new android.os.CancellationSignal());
        puente("exportAll", "{\"v\":1}", "[\"" + idB + "\",\"" + idD + "\"]", "x.zip"); corre(50); r.onActivityResult(45, -1, new Intent("", Uri.parse("content://salida2.zip"))); corre(300); ok("un documento en la nube sin conexión se cuenta aparte", js("en la nube")); limpia();

        // Restaurar
        new FileOutputStream(new File(docs(), idB + ".bin")).close(); Backup.read(d, new ByteArrayInputStream(zip("{}", Map.of(idB, pdf(2000))))); ok("restaurar repara una copia propia vacía", d.readable(idB));
        byte[] z = zip("{}", new TreeMap<>(Map.of("c1", pdf(200000), "c2", pdf(200001)))); boolean falla = false;
        try { Backup.read(d, new ByteArrayInputStream(z, 0, z.length - 60000)); } catch (IOException e) { falla = true; } ok("una copia cortada no deja documentos a medias", falla && !d.known("c1") && !d.known("c2"));
        ContentResolver.files.put("content://tel/mala.zip", () -> new ByteArrayInputStream(zip("{roto", Map.of("c3", pdf(5000))))); r.onActivityResult(46, -1, new Intent("", Uri.parse("content://tel/mala.zip"))); corre(300); ok("una copia con datos dañados tampoco", js("onRestore(null") && !d.known("c3")); limpia();
        String idC = d.register(Uri.parse("content://tel/C"), "C.pdf", true, new android.os.CancellationSignal()); ContentResolver.files.put("content://tel/C", () -> new ByteArrayInputStream(pdf(3000))); d.keep(idC); ContentResolver.files.remove("content://tel/C"); ok("«Conservar una copia» abre aunque falte el original", d.readable(idC) && !d.external(idC));

        // Voz
        TextToSpeech.noEngine = true; puente("speak", "u1", "hola", "es-CO", 1f); corre(200); ok("sin motor de voz, avisa", js("\"voz\"")); limpia(); puente("speak", "u2", "hola", "es-CO", 1f); corre(200); ok("  y vuelve a intentarlo la próxima vez", js("u2"));
    }
}
