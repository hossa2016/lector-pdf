package co.hernan.lectorpdf;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.List;
import java.util.zip.Deflater;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;

/** Copia completa en un ZIP: datos.json y docs/<id>. Sirve para cambiar de teléfono o reinstalar. */
final class Backup {
    private static final int MAX_JSON = 64 << 20;

    /** Devuelve cuántos documentos ya no se pudieron leer. */
    static int write(DocStore docs, String json, List<String> ids, OutputStream to) throws IOException {
        int missing = 0;
        try (ZipOutputStream z = new ZipOutputStream(to)) {
            z.putNextEntry(new ZipEntry("datos.json"));
            z.write(json.getBytes("UTF-8"));
            z.closeEntry();
            z.setLevel(Deflater.NO_COMPRESSION); // los PDF ya vienen comprimidos
            for (String id : ids) {
                if (!DocStore.validId(id) || !docs.has(id)) { missing++; continue; }
                InputStream in;
                try { in = docs.open(id); } catch (Exception e) { missing++; continue; }
                try (InputStream i = in) {
                    z.putNextEntry(new ZipEntry("docs/" + id));
                    copy(i, z);
                    z.closeEntry();
                }
            }
        }
        return missing;
    }

    /** Devuelve datos.json, o null si el archivo no es una copia de esta app. Lo que ya existe no se pisa. */
    static String read(DocStore docs, InputStream from) throws IOException {
        String json = null;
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
                } else if (json != null && n.startsWith("docs/") && DocStore.validId(n.substring(5))) {
                    String id = n.substring(5);
                    if (docs.has(id)) continue;
                    File t = docs.temp();
                    try (OutputStream o = new FileOutputStream(t)) { copy(z, o); }
                    catch (IOException x) { t.delete(); throw x; }
                    docs.adopt(t, id, "documento.pdf");
                } else if (json == null) return null;
            }
        }
        return json;
    }

    static void copy(InputStream in, OutputStream out) throws IOException {
        byte[] b = new byte[65536];
        int n;
        while ((n = in.read(b)) > 0) out.write(b, 0, n);
    }
}
