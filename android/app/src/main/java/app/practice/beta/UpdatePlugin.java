package app.practice.beta;

import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.app.PendingIntent;
import android.content.pm.PackageInstaller;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import java.io.File;
import java.io.FileOutputStream;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.TimeUnit;

// Обновление из GitHub (src/core/update.js): по Wi-Fi APK скачивает системный загрузчик (ход — в уведомлении,
// переживает сворачивание); по мобильной сети — само приложение (системный держит большие файлы до Wi-Fi), ставит системный установщик — одно касание «Установить» (молча ставить себя вне Play
// Android не даёт). Тот же пакет и тот же ключ подписи — данные приложения остаются
@CapacitorPlugin(name = "Update")
public class UpdatePlugin extends Plugin {
    private static final String NAME = "melete-update.apk";

    // Своё скачивание идёт (мобильная сеть): фоновой проверке не мешать
    static boolean ownBusy() { return ownState == 1; }

    @Override
    protected void handleOnResume() { super.handleOnResume(); UpdateBg.foreground = true; UpdateBg.hideNotice(getContext()); }
    @Override
    protected void handleOnPause() { super.handleOnPause(); UpdateBg.foreground = false; }

    // Настройки для фона (приложение закрыто — страницы нет): { channel, build, apkName, auto, texts{…} } → ставит проверку раз в 30 минут
    @PluginMethod
    public void configure(PluginCall call) {
        try {
            android.content.SharedPreferences.Editor e = UpdateBg.prefs(getContext()).edit();
            e.putString("channel", call.getString("channel", "")).putString("apkName", call.getString("apkName", ""))
             .putInt("build", call.getInt("build", 0)).putBoolean("auto", !Boolean.FALSE.equals(call.getBoolean("auto", true)));
            JSObject t = call.getObject("texts");
            if (t != null) {
                String[] keys = { "txtReadyT", "txtReadyB", "txtAvailT", "txtAvailB", "chName" };
                for (String k : keys) { String v = t.getString(k); if (v != null) e.putString(k, v); }
            }
            e.apply();
            PeriodicWorkRequest w = new PeriodicWorkRequest.Builder(UpdateWorker.class, 30, TimeUnit.MINUTES)
                .setConstraints(new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()).build();
            WorkManager.getInstance(getContext()).enqueueUniquePeriodicWork("melete-update", ExistingPeriodicWorkPolicy.KEEP, w);
            call.resolve();
        } catch (Exception ex) { call.reject(String.valueOf(ex.getMessage())); }
    }

    // → { state: ready | down | none, build, id }: скачано фоном (или идёт) — страница подхватывает, не качая заново
    @PluginMethod
    public void pending(PluginCall call) {
        String[] s = UpdateBg.pending(getContext());
        JSObject o = new JSObject();
        o.put("state", s[0]); o.put("build", Long.parseLong(s[1])); o.put("id", Long.parseLong(s[2]));
        call.resolve(o);
    }

    @PluginMethod
    public void hideNotice(PluginCall call) { UpdateBg.hideNotice(getContext()); call.resolve(); }

    private File apk() { return new File(getContext().getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), NAME); }
    private DownloadManager dm() { return (DownloadManager) getContext().getSystemService(Context.DOWNLOAD_SERVICE); }

    // Своё скачивание — для мобильной сети: системный загрузчик держит большой файл (~330 МБ) в очереди «до Wi-Fi»
    // (предел размера по мобильной сети), и ход стоит на 0 %. id = -1. Живёт, пока жив процесс приложения
    private static volatile long ownGot = 0, ownTotal = -1;
    private static volatile int ownState = 0; // 0 — нет, 1 — идёт, 2 — готово, 3 — сбой
    private static volatile boolean ownStop = false;
    private static volatile String ownReason = ""; // причина сбоя словами для журнала (правило 15): «HTTP 503», «timeout: …», «space», «stopped»
    private static Thread ownThread = null;

    // Исключение → короткая причина (JS по ней же выбирает строку для человека: net / timeout / space / stopped / cut / HTTP n)
    static String why(Exception e) {
        String m = String.valueOf(e.getMessage());
        if (m.startsWith("HTTP ") || m.equals("stopped") || m.startsWith("cut ") || m.equals("redirects") || m.equals("rename")) return m;
        if (e instanceof java.net.UnknownHostException) return "net: UnknownHostException " + m;
        if (e instanceof java.net.SocketTimeoutException) return "timeout: " + m;
        if (e instanceof java.net.ConnectException || e instanceof java.net.NoRouteToHostException) return "net: " + e.getClass().getSimpleName() + " " + m;
        if (m.contains("ENOSPC") || m.toLowerCase().contains("no space")) return "space: " + m;
        return e.getClass().getSimpleName() + ": " + m;
    }

    // Докачка: недокачанный .part той же сборки (prefs ownBuild) продолжается заголовком Range; сервер не умеет (ответ 200) — заново
    private void ownDownload(String url, long build) {
        ownStop = true;
        if (ownThread != null) { try { ownThread.join(2000); } catch (InterruptedException ignored) { } }
        ownStop = false; ownGot = 0; ownTotal = -1; ownState = 1; ownReason = "";
        final File f = apk(), part = new File(f.getPath() + ".part");
        final android.content.SharedPreferences pr = UpdateBg.prefs(getContext());
        ownThread = new Thread(() -> {
            HttpURLConnection h = null;
            try {
                if (f.exists()) f.delete();
                long start = part.exists() && build > 0 && pr.getLong("ownBuild", 0) == build ? part.length() : 0;
                if (start == 0 && part.exists()) part.delete();
                pr.edit().putLong("ownBuild", build).apply();
                String u = url;
                int code = 0;
                for (int i = 0; i < 6; i++) { // GitHub отдаёт файл переадресацией на другой адрес
                    h = (HttpURLConnection) new URL(u).openConnection();
                    h.setInstanceFollowRedirects(false);
                    h.setConnectTimeout(20000); h.setReadTimeout(30000);
                    if (start > 0) h.setRequestProperty("Range", "bytes=" + start + "-");
                    code = h.getResponseCode();
                    if (code >= 300 && code < 400 && h.getHeaderField("Location") != null) { u = h.getHeaderField("Location"); h.disconnect(); h = null; continue; }
                    if (code == 416) { part.delete(); throw new Exception("HTTP 416"); }
                    if (code != 200 && code != 206) throw new Exception("HTTP " + code);
                    break;
                }
                if (h == null) throw new Exception("redirects");
                boolean resume = code == 206 && start > 0;
                if (!resume) start = 0;
                ownGot = start;
                ownTotal = h.getContentLengthLong() > 0 ? start + h.getContentLengthLong() : -1;
                byte[] buf = new byte[1 << 16];
                try (InputStream in = h.getInputStream(); FileOutputStream out = new FileOutputStream(part, resume)) {
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        if (ownStop) throw new Exception("stopped");
                        out.write(buf, 0, n); ownGot += n;
                    }
                }
                if (ownTotal > 0 && ownGot != ownTotal) throw new Exception("cut " + ownGot + "/" + ownTotal);
                if (!part.renameTo(f)) throw new Exception("rename");
                pr.edit().remove("ownBuild").apply();
                ownState = 2;
            } catch (Exception e) {
                ownReason = why(e); // .part остаётся — следующая попытка продолжит; битый (rename, 416) стирается выше или перезаписывается
                if (ownReason.equals("rename")) part.delete();
                ownState = 3;
            } finally { if (h != null) h.disconnect(); }
        });
        ownThread.start();
    }

    // Код отказа системного загрузчика → причина словами
    static String dmWhy(int r) {
        if (r >= 100 && r < 600) return "HTTP " + r;
        switch (r) {
            case 1001: return "file: ошибка файла";
            case 1002: return "HTTP unhandled";
            case 1004: return "net: ошибка данных HTTP";
            case 1005: return "net: слишком много переадресаций";
            case 1006: return "space: мало места";
            case 1007: return "file: нет носителя";
            case 1008: return "cut: нельзя докачать";
            case 1009: return "file: файл уже есть";
            default: return "unknown " + r;
        }
    }

    // Убрать из системного загрузчика прежние скачивания обновления (например, «только Wi-Fi» со вчера)
    private void dropQueued() {
        try (Cursor c = dm().query(new DownloadManager.Query())) {
            if (c == null) return;
            while (c.moveToNext()) {
                String uri = c.getString(c.getColumnIndexOrThrow(DownloadManager.COLUMN_LOCAL_URI));
                int st = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
                if (uri != null && uri.endsWith(NAME) && st != DownloadManager.STATUS_SUCCESSFUL) dm().remove(c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_ID)));
            }
        } catch (Exception ignored) { }
    }

    // { url, wifi } → { id }: только Wi-Fi — системный загрузчик (ждёт Wi-Fi сам, ход в уведомлении); любая сеть — своё
    @PluginMethod
    public void download(PluginCall call) {
        String url = call.getString("url", "");
        if (!url.startsWith("https://github.com/veracerkof-debug/")) { call.reject("url"); return; }
        boolean wifi = !Boolean.FALSE.equals(call.getBoolean("wifi", true));
        try {
            dropQueued();
            if (!wifi) {
                Integer bd = call.getInt("build");
                if (!(ownState == 1 && !ownStop && ownThread != null && ownThread.isAlive())) ownDownload(url, bd == null ? 0 : bd); // уже идёт — второй не начинать
                JSObject o = new JSObject();
                o.put("id", -1);
                call.resolve(o);
                return;
            }
            ownStop = true;
            File f = apk();
            if (f.exists()) f.delete();
            DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url));
            r.setTitle("Melete");
            r.setMimeType("application/vnd.android.package-archive");
            r.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE);
            r.setDestinationInExternalFilesDir(getContext(), Environment.DIRECTORY_DOWNLOADS, NAME);
            r.setAllowedNetworkTypes(DownloadManager.Request.NETWORK_WIFI);
            long id = dm().enqueue(r);
            Integer b = call.getInt("build");
            if (b != null && b > 0) UpdateBg.prefs(getContext()).edit().putLong("dlId", id).putLong("dlBuild", b).apply(); // приёмник покажет «скачано», даже если приложение свернули
            JSObject o = new JSObject();
            o.put("id", id);
            call.resolve(o);
        } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
    }

    // { id } → { status: run | wait | done | fail, got, total, reason }
    @PluginMethod
    public void status(PluginCall call) {
        Object v = call.getData().opt("id"); // номер приходит из JS как Integer или Long — getLong принял бы только Long
        long id = v instanceof Number ? ((Number) v).longValue() : -1L;
        JSObject o = new JSObject();
        if (id < 0) { // своё скачивание
            o.put("got", ownGot); o.put("total", ownTotal); o.put("via", "own");
            o.put("status", ownState == 2 ? (apk().exists() ? "done" : "fail") : ownState == 3 || ownState == 0 ? "fail" : "run");
            o.put("reason", ownState == 3 ? ownReason : ownState == 0 ? "lost: процесс перезапущен" : ownState == 2 && !apk().exists() ? "file: файла нет" : "");
            call.resolve(o);
            return;
        }
        try (Cursor c = dm().query(new DownloadManager.Query().setFilterById(id))) {
            if (c == null || !c.moveToFirst()) { o.put("status", "fail"); o.put("via", "dm"); o.put("reason", "stopped: загрузка убрана системой"); call.resolve(o); return; }
            int st = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
            int reason = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON));
            o.put("got", c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR)));
            o.put("total", c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES)));
            o.put("via", "dm");
            o.put("reason", st == DownloadManager.STATUS_FAILED ? dmWhy(reason) : st == DownloadManager.STATUS_SUCCESSFUL && !apk().exists() ? "file: файла нет" : "");
            if (st == DownloadManager.STATUS_SUCCESSFUL) o.put("status", apk().exists() ? "done" : "fail");
            else if (st == DownloadManager.STATUS_FAILED) o.put("status", "fail");
            else if (st == DownloadManager.STATUS_PAUSED) o.put("status", "wait"); // ждёт Wi-Fi или сеть
            else o.put("status", "run");
            call.resolve(o);
        } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
    }

    // { id } — отменить скачивание (потом — заново, по другой сети)
    @PluginMethod
    public void cancel(PluginCall call) {
        Object v = call.getData().opt("id");
        if (v instanceof Number && ((Number) v).longValue() < 0) ownStop = true;
        else if (v instanceof Number) { try { dm().remove(((Number) v).longValue()); } catch (Exception e) { /* уже нет */ } }
        call.resolve();
    }

    // Можно ли этому приложению ставить пакеты (Android 8+: разрешение «Установка неизвестных приложений»)
    @PluginMethod
    public void canInstall(PluginCall call) {
        JSObject o = new JSObject();
        o.put("ok", Build.VERSION.SDK_INT < 26 || getContext().getPackageManager().canRequestPackageInstalls());
        call.resolve(o);
    }

    // Открыть настройку разрешения для Melete — один раз
    @PluginMethod
    public void allowInstall(PluginCall call) {
        try {
            Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getContext().getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            call.resolve();
        } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
    }

    // Поставит ли Android обновление молча: Android 12+ и прошлую версию поставило само Melete через PackageInstaller
    // (установщик записи — наш пакет). Первая установка этим способом спросит один раз, дальше — без вопросов
    private boolean quietNow() {
        if (Build.VERSION.SDK_INT < 31) return false;
        try {
            String who = getContext().getPackageManager().getInstallSourceInfo(getContext().getPackageName()).getInstallingPackageName();
            return getContext().getPackageName().equals(who);
        } catch (Exception e) { return false; }
    }

    // → { silent } — страница решает, можно ли ставить, пока приложение свёрнуто
    @PluginMethod
    public void quiet(PluginCall call) {
        JSObject o = new JSObject();
        o.put("silent", quietNow());
        o.put("result", UpdateBg.prefs(getContext()).getString("instResult", ""));
        call.resolve(o);
    }

    // Установка через PackageInstaller (USER_ACTION_NOT_REQUIRED на Android 12+): после неё установщиком записи становится Melete,
    // и следующие обновления идут без вопросов. Итог приходит в InstallResultReceiver; успех — процесс заменяют и закрывают
    @PluginMethod
    public void installQuiet(PluginCall call) {
        File f = apk();
        if (!f.exists()) { call.reject("no file"); return; }
        PackageInstaller.Session s = null;
        try {
            Context c = getContext();
            UpdateBg.prefs(c).edit().remove("instResult").apply();
            PackageInstaller pi = c.getPackageManager().getPackageInstaller();
            PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
            p.setAppPackageName(c.getPackageName());
            if (Build.VERSION.SDK_INT >= 31) p.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
            int id = pi.createSession(p);
            s = pi.openSession(id);
            try (InputStream in = new FileInputStream(f); OutputStream out = s.openWrite("melete", 0, f.length())) {
                byte[] buf = new byte[1 << 16];
                int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                s.fsync(out);
            }
            Intent it = new Intent(c, InstallResultReceiver.class).setPackage(c.getPackageName());
            int fl = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            s.commit(PendingIntent.getBroadcast(c, id, it, fl).getIntentSender());
            s.close();
            s = null;
            call.resolve();
        } catch (Exception e) {
            if (s != null) { try { s.abandon(); s.close(); } catch (Exception ignored) { } }
            call.reject(String.valueOf(e.getMessage()));
        }
    }

    // Системный установщик со скачанным APK
    @PluginMethod
    public void install(PluginCall call) {
        File f = apk();
        if (!f.exists()) { call.reject("no file"); return; }
        try {
            Uri u = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(u, "application/vnd.android.package-archive");
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            call.resolve();
        } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
    }
}
