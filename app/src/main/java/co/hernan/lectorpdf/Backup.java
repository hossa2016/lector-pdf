package co.hernan.lectorpdf;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.zip.Deflater;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;

import org.json.JSONException;
import org.json.JSONObject;

/** Copia completa en un ZIP: datos.json y docs/<id>. Sirve para cambiar de teléfono o reinstalar. */
final class Backup {
    private static final int MAX_JSON = 64 << 20;
    private static final long SPARE = 50L << 20;

    static final class NoSpace extends IOException { }

    /** Devuelve cuántos documentos ya no se pudieron leer. */
    static int write(DocStore docs, String json, List<String> ids, OutputStream to) throws IOException {
        int missing = 0;
        try (ZipOutputStream z = new ZipOutputStream(to)) {
            z.putNextEntry(new ZipEntry("datos.json"));
            z.write(json.getBytes("UTF-8"));
            z.closeEntry();
            z.setLevel(Deflater.NO_COMPRESSION); // los PDF ya vienen comprimidos
            for (String id : ids) {
                if (!DocStore.validId(id)) { missing++; continue; }
                File t = null;
                InputStream in;
                try {
                    // Lo que vive fuera de la app se trae entero antes: si falla a la mitad, se salta solo ese documento
                    if (docs.external(id)) {
                        t = docs.temp();
                        try (InputStream i = docs.open(id); OutputStream o = new FileOutputStream(t)) { copy(i, o); }
                        in = new FileInputStream(t);
                    } else in = docs.open(id);
                } catch (Exception e) { if (t != null) t.delete(); missing++; continue; }
                try (InputStream i = in) {
                    z.putNextEntry(new ZipEntry("docs/" + id));
                    copy(i, z);
                    z.closeEntry();
                } finally { if (t != null) t.delete(); }
            }
        }
        return missing;
    }

    /** Devuelve datos.json, o null si el archivo no es una copia de esta app. Lo que ya existe y se puede leer no se pisa.
     *  Si algo falla a la mitad, se quita lo que se había añadido. */
    static String read(DocStore docs, InputStream from) throws IOException {
        String json = null;
        List<String> added = new ArrayList<>();
        try (ZipInputStream z = new ZipInputStream(from)) {
            ZipEntry e;
            while ((e = z.getNextEntry()) != null) {
                String n = e.getName();
                if (n.equals("datos.json")) {
                    ByteArrayOutputStream o = new ByteArrayOutputStream();
                    byte[] b = new byte[65536];
                    int k;
                    while ((k = z.read(b)) > 0) {
                        if (o.size() + k > MAX_JSON) throw new IOException("datos demasiado grandes");
                        o.write(b, 0, k);
                    }
                    json = o.toString("UTF-8");
                    // Si los datos están dañados no se copia ningún documento
                    try { new JSONObject(json); } catch (JSONException x) { throw new IOException("datos dañados"); }
                } else if (json != null && n.startsWith("docs/") && DocStore.validId(n.substring(5))) {
                    String id = n.substring(5);
                    if (docs.readable(id)) continue;
                    boolean known = docs.known(id);
                    File t = docs.temp();
                    boolean pdf;
                    try (OutputStream o = new FileOutputStream(t)) { pdf = copyPdf(z, o, docs); }
                    catch (IOException x) { t.delete(); throw x; }
                    if (!pdf) { t.delete(); continue; }
                    docs.adopt(t, id, "documento.pdf");
                    if (!known) added.add(id);
                } else if (json == null) return null;
            }
        } catch (IOException | RuntimeException x) {
            for (String id : added) docs.forget(id);
            throw x;
        }
        return json;
    }

    /** Copia solo si empieza como un PDF, y se detiene antes de llenar el teléfono. */
    private static boolean copyPdf(InputStream in, OutputStream out, DocStore docs) throws IOException {
        byte[] b = new byte[65536];
        int n = 0, k;
        while (n < 1024 && (k = in.read(b, n, b.length - n)) > 0) n += k;
        if (!new String(b, 0, Math.min(n, 1024), "ISO-8859-1").contains("%PDF-")) return false;
        long since = SPARE;
        do {
            if ((since += n) >= SPARE / 4) { if (docs.free() < SPARE) throw new NoSpace(); since = 0; }
            out.write(b, 0, n);
        } while ((n = in.read(b)) > 0);
        return true;
    }

    static void copy(InputStream in, OutputStream out) throws IOException {
        byte[] b = new byte[65536];
        int n;
        while ((n = in.read(b)) > 0) out.write(b, 0, n);
    }
}
