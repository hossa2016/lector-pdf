package co.hernan.lectorpdf;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;
import java.util.List;

/** Entrega a otras apps solo el archivo que el usuario decidió compartir, y recibe la foto de la cámara. */
public class FilesProvider extends ContentProvider {
    static final String AUTH = "co.hernan.lectorpdf.files";

    static Uri doc(String id, String name) {
        return new Uri.Builder().scheme("content").authority(AUTH).appendPath("doc").appendPath(id).appendPath(name).build();
    }

    static Uri shot(String name) {
        return new Uri.Builder().scheme("content").authority(AUTH).appendPath("shot").appendPath(name).build();
    }

    static File shotFile(Context c, String name) throws FileNotFoundException {
        if (!name.matches("[0-9]+(-[0-9]+)?\\.(jpg|pdf)")) throw new FileNotFoundException();
        File d = new File(c.getCacheDir(), "shots");
        d.mkdirs();
        return new File(d, name);
    }

    static String mime(String name) { return name.toLowerCase().endsWith(".jpg") ? "image/jpeg" : "application/pdf"; }

    @Override public boolean onCreate() { return true; }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        List<String> p = uri.getPathSegments();
        if (p.size() == 3 && p.get(0).equals("doc") && mode.equals("r")) return new DocStore(getContext()).fd(p.get(1));
        if (p.size() == 2 && p.get(0).equals("shot"))
            return ParcelFileDescriptor.open(shotFile(getContext(), p.get(1)), ParcelFileDescriptor.parseMode(mode));
        throw new FileNotFoundException();
    }

    @Override
    public Cursor query(Uri uri, String[] proj, String s, String[] a, String o) {
        if (proj == null) proj = new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
        MatrixCursor c = new MatrixCursor(proj, 1);
        Object[] row = new Object[proj.length];
        for (int i = 0; i < proj.length; i++) {
            if (OpenableColumns.DISPLAY_NAME.equals(proj[i])) row[i] = uri.getLastPathSegment();
            else if (OpenableColumns.SIZE.equals(proj[i])) {
                try (ParcelFileDescriptor f = openFile(uri, "r")) { row[i] = f.getStatSize(); } catch (Exception ignored) { }
            }
        }
        c.addRow(row);
        return c;
    }

    @Override public String getType(Uri uri) { String n = uri.getLastPathSegment(); return mime(n == null ? "" : n); }
    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
