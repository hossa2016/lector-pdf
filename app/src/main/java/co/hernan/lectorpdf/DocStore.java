package co.hernan.lectorpdf;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.AssetFileDescriptor;
import android.net.Uri;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;

import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.security.MessageDigest;

/** Registro de documentos: cada id apunta a un archivo propio de la app o a uno elegido en el teléfono. */
final class DocStore {
    static final class NotPdf extends IOException { }

    private final Context ctx;
    private final SharedPreferences prefs;
    private final File dir;

    DocStore(Context c) {
        ctx = c.getApplicationContext();
        prefs = ctx.getSharedPreferences("docs", Context.MODE_PRIVATE);
        dir = new File(ctx.getNoBackupFilesDir(), "docs");
        dir.mkdirs();
    }

    static boolean validId(String id) { return id != null && id.matches("[a-z0-9]{1,64}"); }

    private static String hex(byte[] b) {
        StringBuilder s = new StringBuilder();
        for (int i = 0; i < 12; i++) s.append(String.format("%02x", b[i]));
        return s.toString();
    }

    /** Archivo elegido con el selector: se recuerda el permiso si el teléfono lo deja; si no, se copia.
     *  Cada petición trae su propia señal: cancelar una no afecta a las demás. */
    String register(Uri uri, String name, boolean persistable, CancellationSignal stop) throws Exception {
        if (persistable) {
            try {
                ctx.getContentResolver().takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
                String id = "u" + hex(MessageDigest.getInstance("SHA-1").digest(uri.toString().getBytes("UTF-8")));
                put(id, name, uri.toString());
                file(id).delete(); // si antes era una copia restaurada, ya no hace falta
                return id;
            } catch (SecurityException ignored) { }
        }
        File tmp = temp();
        MessageDigest md = MessageDigest.getInstance("SHA-1");
        stop.throwIfCanceled();
        try (AssetFileDescriptor fd = ctx.getContentResolver().openAssetFileDescriptor(uri, "r", stop);
             InputStream in = fd == null ? null : fd.createInputStream(); OutputStream out = new FileOutputStream(tmp)) {
            if (in == null) throw new FileNotFoundException();
            stop.setOnCancelListener(() -> { try { fd.close(); } catch (IOException ignored) { } });
            byte[] b = new byte[65536];
            int n;
            boolean first = true;
            while ((n = in.read(b)) > 0) {
                stop.throwIfCanceled();
                // Otras apps pueden mandar cualquier cosa: solo se guarda si de verdad es un PDF
                if (first && !new String(b, 0, Math.min(n, 1024), "ISO-8859-1").contains("%PDF-")) throw new NotPdf();
                first = false;
                out.write(b, 0, n);
                md.update(b, 0, n);
            }
            if (first) throw new NotPdf();
        } catch (Exception e) {
            tmp.delete();
            throw e;
        }
        if (stop.isCanceled()) tmp.delete();
        stop.throwIfCanceled();
        return adopt(tmp, "c" + hex(md.digest()), name);
    }

    String adopt(File tmp, String id, String name) throws IOException {
        File f = file(id);
        // Mismo id es mismo contenido, salvo que la copia anterior haya quedado cortada o vacía
        if (f.exists() && f.length() == tmp.length()) tmp.delete();
        else if (!tmp.renameTo(f)) { tmp.delete(); throw new IOException("rename"); }
        // Si ya estaba, conserva el nombre que le puso el usuario
        JSONObject old = get(id);
        put(id, old == null ? name : old.optString("name", name), null);
        return id;
    }

    File temp() throws IOException { return File.createTempFile("new", ".tmp", dir); }

    void cleanTemps() {
        File[] l = dir.listFiles((d, n) -> n.endsWith(".tmp"));
        if (l != null) for (File f : l) f.delete();
    }

    private File file(String id) { return new File(dir, id + ".bin"); }

    private void put(String id, String name, String uri) {
        try {
            JSONObject o = new JSONObject().put("name", name).put("t", System.currentTimeMillis());
            if (uri != null) o.put("uri", uri);
            prefs.edit().putString(id, o.toString()).apply();
        } catch (Exception ignored) { }
    }

    private JSONObject get(String id) {
        try {
            String s = validId(id) ? prefs.getString(id, null) : null;
            return s == null ? null : new JSONObject(s);
        } catch (Exception e) { return null; }
    }

    String name(String id) {
        JSONObject o = get(id);
        return o == null ? "documento.pdf" : o.optString("name", "documento.pdf");
    }

    void rename(String id, String name) {
        JSONObject o = get(id);
        if (o != null) put(id, name, o.has("uri") ? o.optString("uri") : null);
    }

    ParcelFileDescriptor fd(String id) throws FileNotFoundException {
        JSONObject o = get(id);
        if (o == null) throw new FileNotFoundException();
        if (o.has("uri")) {
            try { return ctx.getContentResolver().openFileDescriptor(Uri.parse(o.optString("uri")), "r"); }
            catch (SecurityException e) { throw new FileNotFoundException(); }
        }
        return ParcelFileDescriptor.open(file(id), ParcelFileDescriptor.MODE_READ_ONLY);
    }

    InputStream open(String id) throws IOException {
        JSONObject o = get(id);
        if (o == null) throw new FileNotFoundException();
        if (o.has("uri")) {
            InputStream in = ctx.getContentResolver().openInputStream(Uri.parse(o.optString("uri")));
            if (in == null) throw new FileNotFoundException();
            return in;
        }
        return new FileInputStream(file(id));
    }

    /** Hay ficha y el archivo de verdad se puede leer: un enlace a algo movido o borrado no cuenta. */
    boolean readable(String id) {
        try (InputStream in = open(id)) { return in.read() >= 0; } catch (Exception e) { return false; }
    }

    /** Cambia el enlace a un archivo del teléfono por una copia propia, que no depende de que el original siga ahí. */
    void keep(String id) throws IOException {
        if (!external(id)) return;
        File t = temp();
        try (InputStream in = open(id); OutputStream o = new FileOutputStream(t)) { Backup.copy(in, o); }
        catch (IOException | RuntimeException e) { t.delete(); throw e instanceof IOException ? (IOException) e : new IOException(e); }
        if (t.length() == 0) { t.delete(); throw new IOException("vacío"); }
        adopt(t, id, name(id));
    }

    boolean known(String id) { return get(id) != null; }

    boolean external(String id) { JSONObject o = get(id); return o != null && o.has("uri"); }

    long free() { return dir.getUsableSpace(); }

    /** Quita copias y permisos que ya no están en el estante. Lo de las últimas 24 horas no se toca. */
    void prune(java.util.Set<String> keep) {
        long old = System.currentTimeMillis() - 86400000L;
        for (String id : new java.util.ArrayList<>(prefs.getAll().keySet())) {
            JSONObject o = get(id);
            if (!keep.contains(id) && (o == null || o.optLong("t", 0) < old)) forget(id);
        }
        File[] l = dir.listFiles((x, n) -> n.endsWith(".bin"));
        if (l != null) for (File f : l) {
            String id = f.getName().replace(".bin", "");
            if (!keep.contains(id) && get(id) == null && f.lastModified() < old) f.delete();
        }
    }

    void forget(String id) {
        JSONObject o = get(id);
        if (o == null) return;
        if (o.has("uri")) {
            try { ctx.getContentResolver().releasePersistableUriPermission(Uri.parse(o.optString("uri")), Intent.FLAG_GRANT_READ_URI_PERMISSION); }
            catch (Exception ignored) { }
        }
        file(id).delete();
        prefs.edit().remove(id).apply();
    }
}
