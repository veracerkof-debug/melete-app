package app.practice.beta;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.UriPermission;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.ParcelFileDescriptor;
import android.provider.DocumentsContract;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;

// Папка Melete (src/core/folder.js): человек сам выбирает папку (системный выбор, например «Документы/Melete»),
// приложение получает к ней постоянный доступ и раскладывает там данные: Data (копия данных), Media, Tabs, PDF, Lyrics.
// Файлы, положенные в папку из файлового менеджера, приложение подхватывает. Пути — относительные, через «/».
// Большие файлы читаются и пишутся частями (base64), без лишних разрешений на всё хранилище.
@CapacitorPlugin(name = "Folder")
public class FolderPlugin extends Plugin {

    private static final String PREFS = "melete_folder", KEY = "tree";
    private static final String[] COLS = {
        DocumentsContract.Document.COLUMN_DOCUMENT_ID,
        DocumentsContract.Document.COLUMN_DISPLAY_NAME,
        DocumentsContract.Document.COLUMN_MIME_TYPE,
        DocumentsContract.Document.COLUMN_SIZE,
        DocumentsContract.Document.COLUMN_LAST_MODIFIED,
    };

    private SharedPreferences prefs() { return getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE); }
    private ContentResolver cr() { return getContext().getContentResolver(); }

    // Вторая и следующие папки (только чтение, «источник песен»): параметр slot в вызове; без него — папка Melete
    private static String keyOf(PluginCall call) {
        String sl = call == null ? null : call.getString("slot");
        return sl == null || sl.isEmpty() ? KEY : KEY + "." + sl.replaceAll("[^A-Za-z0-9_-]", "");
    }
    private String pickKey = KEY;

    private Uri tree(String key) {
        String s = prefs().getString(key, null);
        if (s == null) return null;
        Uri u = Uri.parse(s);
        for (UriPermission p : cr().getPersistedUriPermissions()) {
            if (p.getUri().equals(u) && p.isReadPermission() && p.isWritePermission()) return u;
        }
        return null;
    }

    private String nameOf(Uri treeUri) {
        try (Cursor c = cr().query(DocumentsContract.buildDocumentUriUsingTree(treeUri, DocumentsContract.getTreeDocumentId(treeUri)), COLS, null, null, null)) {
            if (c != null && c.moveToFirst()) return c.getString(1);
        } catch (Exception e) { /* без имени */ }
        return "";
    }

    @PluginMethod
    public void status(PluginCall call) {
        Uri t = tree(keyOf(call));
        JSObject r = new JSObject();
        r.put("ok", t != null);
        if (t != null) r.put("name", nameOf(t));
        call.resolve(r);
    }

    @PluginMethod
    public void pick(PluginCall call) {
        pickKey = keyOf(call);
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
            | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION);
        // начать с «Документов»
        if (Build.VERSION.SDK_INT >= 26) {
            try { i.putExtra(DocumentsContract.EXTRA_INITIAL_URI, Uri.parse("content://com.android.externalstorage.documents/document/primary%3ADocuments")); }
            catch (Exception e) { /* как есть */ }
        }
        startActivityForResult(call, i, "picked");
    }

    @ActivityCallback
    private void picked(PluginCall call, ActivityResult res) {
        if (call == null) return;
        if (res.getResultCode() != Activity.RESULT_OK || res.getData() == null || res.getData().getData() == null) { call.reject("cancel"); return; }
        Uri u = res.getData().getData();
        try {
            cr().takePersistableUriPermission(u, Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        } catch (Exception e) { call.reject("permission"); return; }
        // прежняя папка больше не нужна
        String old = prefs().getString(pickKey, null);
        if (old != null && !old.equals(u.toString())) {
            try { cr().releasePersistableUriPermission(Uri.parse(old), Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION); } catch (Exception e) { /* уже нет */ }
        }
        prefs().edit().putString(pickKey, u.toString()).apply();
        JSObject r = new JSObject();
        r.put("ok", true);
        r.put("name", nameOf(u));
        call.resolve(r);
    }

    @PluginMethod
    public void forget(PluginCall call) {
        String old = prefs().getString(keyOf(call), null);
        if (old != null) {
            try { cr().releasePersistableUriPermission(Uri.parse(old), Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION); } catch (Exception e) { /* уже нет */ }
        }
        prefs().edit().remove(keyOf(call)).apply();
        call.resolve();
    }

    /* ---------- пути внутри папки ---------- */

    // Имя совпадает с точностью до регистра и формы Юникода: провайдер папки мог сохранить «Файл.MP3» как «файл.mp3» или разложить «й» —
    // иначе поиск не находит уже лежащий файл, мы создаём его заново, система делает «файл (1)» … «(32)» и падает «Failed to create unique file»
    private static boolean sameName(String a, String b) {
        if (a == null || b == null) return false;
        if (a.equals(b)) return true;
        return java.text.Normalizer.normalize(a, java.text.Normalizer.Form.NFC).equalsIgnoreCase(java.text.Normalizer.normalize(b, java.text.Normalizer.Form.NFC));
    }

    // [docId, mime, size, mtime] дочернего элемента с именем name или null
    private String[] child(Uri t, String parentId, String name) {
        try (Cursor c = cr().query(DocumentsContract.buildChildDocumentsUriUsingTree(t, parentId), COLS, null, null, null)) {
            if (c == null) return null;
            while (c.moveToNext()) {
                if (sameName(name, c.getString(1))) return new String[] { c.getString(0), c.getString(2), String.valueOf(c.getLong(3)), String.valueOf(c.getLong(4)) };
            }
        }
        return null;
    }

    // docId по пути; create — создать недостающие папки (и файл, если fileMime != null)
    private String resolve(Uri t, String path, boolean create, String fileMime) throws Exception {
        String id = DocumentsContract.getTreeDocumentId(t);
        if (path == null || path.isEmpty()) return id;
        String[] parts = path.split("/");
        for (int k = 0; k < parts.length; k++) {
            String p = parts[k];
            if (p.isEmpty()) continue;
            boolean last = k == parts.length - 1;
            String[] c = child(t, id, p);
            if (c == null && last && fileMime != null) {
                // файл прошлых сборок с дописанным «.txt» — вернуть ему имя и дальше работать с ним (а не плодить копии)
                String[] old = child(t, id, p + ".txt");
                if (old != null) {
                    try { Uri ren = DocumentsContract.renameDocument(cr(), DocumentsContract.buildDocumentUriUsingTree(t, old[0]), p); if (ren != null) { old[0] = DocumentsContract.getDocumentId(ren); } c = old; } catch (Exception ignore) { c = old; }
                }
            }
            if (c == null) {
                if (!create) return null;
                String mime = last && fileMime != null ? fileMime : DocumentsContract.Document.MIME_TYPE_DIR;
                Uri made;
                try { made = DocumentsContract.createDocument(cr(), DocumentsContract.buildDocumentUriUsingTree(t, id), mime, p); }
                catch (Exception e) { throw new Exception("create '" + p + "' в «" + path + "»: " + e.getMessage()); } // в журнале видно, какой файл
                if (made == null) throw new Exception("create '" + p + "' в «" + path + "»");
                id = DocumentsContract.getDocumentId(made);
                // Провайдер папки сам дописывает расширение по типу («Test.cho» + text/plain → «Test.cho.txt»): наш поиск по имени такого файла
                // не находит и создаёт заново при каждой синхронизации — до «Failed to create unique file». Возвращаем имя, как просили
                if (last && fileMime != null) {
                    try { Uri ren = DocumentsContract.renameDocument(cr(), made, p); if (ren != null) id = DocumentsContract.getDocumentId(ren); } catch (Exception ignore) { /* провайдер не умеет — останется как есть */ }
                }
            } else id = c[0];
        }
        return id;
    }

    private Uri docUri(Uri t, String id) { return DocumentsContract.buildDocumentUriUsingTree(t, id); }

    @PluginMethod
    public void list(PluginCall call) {
        Uri t = tree(keyOf(call));
        if (t == null) { call.reject("nofolder"); return; }
        try {
            String id = resolve(t, call.getString("dir", ""), false, null);
            JSArray arr = new JSArray();
            if (id != null) {
                try (Cursor c = cr().query(DocumentsContract.buildChildDocumentsUriUsingTree(t, id), COLS, null, null, null)) {
                    while (c != null && c.moveToNext()) {
                        JSObject o = new JSObject();
                        o.put("name", c.getString(1));
                        o.put("dir", DocumentsContract.Document.MIME_TYPE_DIR.equals(c.getString(2)));
                        o.put("size", c.getLong(3));
                        o.put("mtime", c.getLong(4));
                        o.put("type", c.getString(2));
                        arr.put(o);
                    }
                }
            }
            JSObject r = new JSObject();
            r.put("items", arr);
            call.resolve(r);
        } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
    }

    @PluginMethod
    public void mkdirs(PluginCall call) {
        Uri t = tree(keyOf(call));
        if (t == null) { call.reject("nofolder"); return; }
        try { resolve(t, call.getString("dir", ""), true, null); call.resolve(); }
        catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
    }

    // Часть файла: { path, offset, length } → { data (base64), size }
    @PluginMethod
    public void read(PluginCall call) {
        Uri t = tree(keyOf(call));
        if (t == null) { call.reject("nofolder"); return; }
        try {
            String id = resolve(t, call.getString("path", ""), false, null);
            if (id == null) { call.reject("nofile"); return; }
            Object ov = call.getData().opt("offset"); // из JS — Integer: getLong вернул бы 0, и каждый кусок читался бы с начала
            long off = ov instanceof Number ? ((Number) ov).longValue() : 0L;
            int len = call.getInt("length", 1 << 20);
            try (ParcelFileDescriptor pfd = cr().openFileDescriptor(docUri(t, id), "r");
                 FileInputStream in = new FileInputStream(pfd.getFileDescriptor())) {
                FileChannel ch = in.getChannel();
                long size = ch.size();
                ch.position(Math.min(off, size));
                ByteBuffer buf = ByteBuffer.allocate((int) Math.max(0, Math.min(len, size - Math.min(off, size))));
                while (buf.hasRemaining() && ch.read(buf) > 0) { /* читаем до конца куска */ }
                JSObject r = new JSObject();
                r.put("data", Base64.encodeToString(buf.array(), 0, buf.position(), Base64.NO_WRAP));
                r.put("size", size);
                call.resolve(r);
            }
        } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
    }

    // Записать часть файла: { path, data (base64), append, mime }; append=false — файл с начала
    @PluginMethod
    public void write(PluginCall call) {
        Uri t = tree(keyOf(call));
        if (t == null) { call.reject("nofolder"); return; }
        try {
            String path = call.getString("path", "");
            String id = resolve(t, path, true, call.getString("mime", "application/octet-stream"));
            boolean append = Boolean.TRUE.equals(call.getBoolean("append", false));
            Long offArg = call.getLong("offset");
            byte[] bytes = Base64.decode(call.getString("data", ""), Base64.DEFAULT);
            long size;
            // Дописывание — «rw» и явное место (offset): режим «wa» некоторые провайдеры (Downloads, SD) не соблюдают, и каждая следующая
            // часть ложилась в начало файла — большой файл выходил обрезанным до одной части (768 КБ). Первая часть — «wt» (с начала, файл обрезается)
            try { size = writeAt(t, id, append ? "rw" : "wt", append ? (offArg != null ? offArg : -1L) : 0L, bytes); }
            catch (Exception first) {
                if (!append) throw first;
                size = writeAt(t, id, "wa", -2L, bytes); // провайдер не открывает «rw» — как раньше; размер проверит страница
            }
            JSObject r = new JSObject();
            r.put("size", size);
            call.resolve(r);
        } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
    }

    // Записать bytes в файл id: at >= 0 — с этого места, -1 — в конец, -2 — как открыт (режим «wa»); → размер файла после записи
    private long writeAt(Uri t, String id, String mode, long at, byte[] bytes) throws Exception {
        try (ParcelFileDescriptor pfd = cr().openFileDescriptor(docUri(t, id), mode);
             FileOutputStream out = new FileOutputStream(pfd.getFileDescriptor())) {
            FileChannel ch = out.getChannel();
            if (at >= 0) ch.position(at); else if (at == -1) ch.position(ch.size());
            ByteBuffer bb = ByteBuffer.wrap(bytes);
            while (bb.hasRemaining()) ch.write(bb);
            return ch.size();
        }
    }

    /* ---------- запись целого файла за один открытый дескриптор (02.12.2026) ----------
       Прежняя запись частями («wt» для первой, «rw»/«wa» для следующих) на части провайдеров (Honor, Android 17) обрезала файл:
       следующая часть ложилась в начало, и файл оставался размером в последнюю часть (217 132 из 1 003 564 байт). Теперь файл
       пишется один раз, последовательно, через ОДИН дескриптор «wt» во временный файл «имя.melete-part», размер проверяется,
       и только потом временный файл заменяет целевой. Прежняя целая копия не теряется, пока новая не записана и не проверена. */
    private static final String PART = ".melete-part";
    private static final class Put {
        Uri t; String path, tmpPath, mime, tmpId; ParcelFileDescriptor pfd; FileOutputStream out; FileChannel ch; long expected, written, t0;
        void close() { try { if (out != null) out.close(); } catch (Exception e) { /* уже */ } try { if (pfd != null) pfd.close(); } catch (Exception e) { /* уже */ } out = null; pfd = null; ch = null; }
    }
    private final java.util.Map<String, Put> puts = new java.util.HashMap<>();
    private long seq = 0;

    private static long num(PluginCall call, String name, long def) {
        Object v = call.getData().opt(name); // из JS — Integer: getLong вернул бы null
        return v instanceof Number ? ((Number) v).longValue() : def;
    }
    private void dropTmp(Uri t, String tmpPath) {
        try { String id = resolve(t, tmpPath, false, null); if (id != null) DocumentsContract.deleteDocument(cr(), docUri(t, id)); } catch (Exception e) { /* уже нет */ }
    }
    private synchronized void abortPut(String token) {
        Put p = puts.remove(token);
        if (p == null) return;
        p.close();
        dropTmp(p.t, p.tmpPath);
    }

    // Начать запись: { path, mime, size } → { token }. Вторая запись того же пути отменяет первую (два писателя в один файл — это и был сбой)
    @PluginMethod
    public synchronized void putBegin(PluginCall call) {
        Uri t = tree(keyOf(call));
        if (t == null) { call.reject("nofolder"); return; }
        try {
            String path = call.getString("path", "");
            for (String k : new java.util.ArrayList<>(puts.keySet())) { Put o = puts.get(k); if (o != null && path.equals(o.path)) abortPut(k); }
            if (puts.size() > 8) { for (String k : new java.util.ArrayList<>(puts.keySet())) abortPut(k); } // забытые сессии (страница перезагружена посреди записи)
            Put p = new Put();
            p.t = t; p.path = path; p.tmpPath = path + PART; p.mime = call.getString("mime", "application/octet-stream"); p.expected = num(call, "size", -1L); p.t0 = System.currentTimeMillis();
            p.tmpId = resolve(t, p.tmpPath, true, "application/octet-stream");
            p.pfd = cr().openFileDescriptor(docUri(t, p.tmpId), "wt");
            p.out = new FileOutputStream(p.pfd.getFileDescriptor());
            p.ch = p.out.getChannel();
            String token = "p" + (++seq);
            puts.put(token, p);
            JSObject r = new JSObject();
            r.put("token", token);
            call.resolve(r);
        } catch (Exception e) { call.reject("begin: " + e.getMessage()); }
    }

    // Следующая часть: { token, data (base64), offset } — строго по порядку; offset обязан совпасть с уже записанным
    @PluginMethod
    public synchronized void putChunk(PluginCall call) {
        String token = call.getString("token", "");
        Put p = puts.get(token);
        if (p == null) { call.reject("aborted"); return; }
        try {
            long off = num(call, "offset", -1L);
            if (off != p.written) { abortPut(token); call.reject("offset: ждали " + p.written + ", пришло " + off); return; }
            byte[] bytes = Base64.decode(call.getString("data", ""), Base64.DEFAULT);
            ByteBuffer bb = ByteBuffer.wrap(bytes);
            while (bb.hasRemaining()) { if (p.ch.write(bb) < 0) break; }
            if (bb.hasRemaining()) { abortPut(token); call.reject("short: записано " + bb.position() + " из " + bytes.length); return; }
            p.written += bytes.length;
            JSObject r = new JSObject();
            r.put("written", p.written);
            call.resolve(r);
        } catch (Exception e) { abortPut(token); call.reject("chunk: " + e.getMessage()); }
    }

    // Размер документа по его пути (запрос к провайдеру, а не к дескриптору) или -1
    private long sizeOf(Uri t, String path) {
        try {
            int i = path.lastIndexOf('/');
            String pid = resolve(t, i < 0 ? "" : path.substring(0, i), false, null);
            if (pid == null) return -1;
            String[] c = child(t, pid, i < 0 ? path : path.substring(i + 1));
            return c == null ? -1 : Long.parseLong(c[2]);
        } catch (Exception e) { return -1; }
    }

    // Закончить: { token } → { size, mode }. Проверяет размер временного файла, затем заменяет им целевой
    @PluginMethod
    public synchronized void putEnd(PluginCall call) {
        String token = call.getString("token", "");
        Put p = puts.get(token);
        if (p == null) { call.reject("aborted"); return; }
        puts.remove(token);
        try {
            long fd = p.ch.size();
            try { p.ch.force(true); } catch (Exception e) { /* провайдер не умеет — не страшно */ }
            p.close();
            long want = p.expected >= 0 ? p.expected : p.written;
            long real = sizeOf(p.t, p.tmpPath);
            if (fd != p.written || p.written != want || (real >= 0 && real != want)) {
                dropTmp(p.t, p.tmpPath);
                call.reject("size: ожидалось " + want + ", принято " + p.written + ", в дескрипторе " + fd + ", у провайдера " + real);
                return;
            }
            // целая новая копия лежит рядом: убрать прежнюю и переименовать; не умеет переименовывать — переписать начисто из временной
            int i = p.path.lastIndexOf('/');
            String name = i < 0 ? p.path : p.path.substring(i + 1);
            String old = resolve(p.t, p.path, false, null);
            String mode = "rename";
            if (old != null) DocumentsContract.deleteDocument(cr(), docUri(p.t, old));
            boolean ok = false;
            try {
                Uri ren = DocumentsContract.renameDocument(cr(), docUri(p.t, p.tmpId), name);
                ok = ren != null && sizeOf(p.t, p.path) == want;
            } catch (Exception e) { ok = false; }
            if (!ok) {
                mode = "copy";
                String dest = resolve(p.t, p.path, true, p.mime);
                try (ParcelFileDescriptor in = cr().openFileDescriptor(docUri(p.t, p.tmpId), "r");
                     ParcelFileDescriptor outp = cr().openFileDescriptor(docUri(p.t, dest), "wt");
                     FileInputStream fi = new FileInputStream(in.getFileDescriptor());
                     FileOutputStream fo = new FileOutputStream(outp.getFileDescriptor())) {
                    ByteBuffer buf = ByteBuffer.allocate(1 << 20);
                    FileChannel src = fi.getChannel(), dst = fo.getChannel();
                    while (src.read(buf) > 0) { buf.flip(); while (buf.hasRemaining()) dst.write(buf); buf.clear(); }
                }
                long got = sizeOf(p.t, p.path);
                if (got != want) { call.reject("copy: ожидалось " + want + ", в файле " + got + " (временная копия " + p.tmpPath + " цела)"); return; }
                dropTmp(p.t, p.tmpPath);
            }
            JSObject r = new JSObject();
            r.put("size", want);
            r.put("mode", mode);
            r.put("ms", System.currentTimeMillis() - p.t0);
            call.resolve(r);
        } catch (Exception e) { call.reject("end: " + e.getMessage()); }
    }

    @PluginMethod
    public synchronized void putAbort(PluginCall call) {
        abortPut(call.getString("token", ""));
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        synchronized (this) { for (String k : new java.util.ArrayList<>(puts.keySet())) abortPut(k); }
        super.handleOnDestroy();
    }

    @PluginMethod
    public void remove(PluginCall call) {
        Uri t = tree(keyOf(call));
        if (t == null) { call.reject("nofolder"); return; }
        try {
            String id = resolve(t, call.getString("path", ""), false, null);
            if (id != null) DocumentsContract.deleteDocument(cr(), docUri(t, id));
            call.resolve();
        } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
    }
}
