package app.practice.beta;

import android.os.Build;
import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.util.Collections;

// Телефон принимает подключения других устройств Melete (MeshServer: TLS, свой сертификат) — связь всех со всеми
// в Melete DEV. Запрос уходит странице событием "req" { rid, method, url, key, b64 }, ответ — reply({ rid, status,
// ctype, b64 }); решает страница (src/core/sync.js). Сервер включается переключателем (сеть — по воле человека)
// и живёт, пока живо приложение.
@CapacitorPlugin(name = "Mesh")
public class MeshPlugin extends Plugin {
    private MeshServer srv;
    private android.net.wifi.WifiManager.WifiLock wifi;
    // Пока приём включён, Wi-Fi не засыпает: телефон со спящим Wi-Fi отвечает на входящие с задержкой в десятки секунд
    // или совсем не отвечает (hello с задержкой, тайм-ауты /me и /back, «канал событий: retry»)
    private void wifiOn() {
        try {
            if (wifi != null && wifi.isHeld()) return;
            android.net.wifi.WifiManager wm = (android.net.wifi.WifiManager) getContext().getApplicationContext().getSystemService(android.content.Context.WIFI_SERVICE);
            if (wm == null) return;
            wifi = wm.createWifiLock(Build.VERSION.SDK_INT >= 29 ? android.net.wifi.WifiManager.WIFI_MODE_FULL_LOW_LATENCY : android.net.wifi.WifiManager.WIFI_MODE_FULL_HIGH_PERF, "melete:mesh");
            wifi.setReferenceCounted(false);
            wifi.acquire();
            android.util.Log.i("MeleteMesh", "WifiLock удержан");
        } catch (Exception e) { android.util.Log.w("MeleteMesh", "WifiLock: " + e); }
    }
    private void wifiOff() { try { if (wifi != null && wifi.isHeld()) wifi.release(); } catch (Exception e) { /* уже */ } wifi = null; }
    private int lastPort = 53329;

    private MeshServer srv() {
        if (srv == null) srv = new MeshServer(new File(getContext().getFilesDir(), "mesh"), new MeshServer.Handler() {
            @Override public void onRequest(long rid, String method, String url, String key, byte[] body) {
                JSObject e = new JSObject();
                e.put("rid", rid); e.put("method", method); e.put("url", url); e.put("key", key);
                e.put("b64", body.length > 0 ? Base64.encodeToString(body, Base64.NO_WRAP) : "");
                notifyListeners("req", e);
            }
            @Override public void onSeen(String key, boolean offer) { JSObject o = new JSObject(); o.put("key", key); o.put("offer", offer); notifyListeners("seen", o, false); }
            @Override public void onPaired() { notifyListeners("paired", new JSObject(), true); }
            @Override public void log(String text) { android.util.Log.i("MeleteMesh", text); try { JSObject o = new JSObject(); o.put("text", text); notifyListeners("mlog", o, true); } catch (Exception e) { /* журнал не обязателен */ } }
            @Override public String hello() {
                JSObject o = new JSObject();
                o.put("app", "melete"); o.put("v", 1); o.put("build", build()); o.put("npair", 1); o.put("name", name()); o.put("kind", "phone");
                return o.toString();
            }
        });
        return srv;
    }
    private int build() {
        try { android.content.pm.PackageInfo pi = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0); return (int) (Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode); }
        catch (Exception e) { return 0; }
    }
    private static String name() { String m = Build.MODEL; return m == null || m.isEmpty() ? "Android" : m; }

    private static JSArray ips() {
        JSArray a = new JSArray();
        try {
            for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!ni.isUp() || ni.isLoopback()) continue;
                for (InetAddress ad : Collections.list(ni.getInetAddresses())) {
                    if (ad instanceof Inet4Address && !ad.isLoopbackAddress() && !ad.isLinkLocalAddress()) a.put(ad.getHostAddress());
                }
            }
        } catch (Exception e) { /* сети нет */ }
        return a;
    }

    private JSObject status() {
        JSObject r = new JSObject();
        r.put("on", srv != null && srv.isOn());
        r.put("ips", ips());
        r.put("name", name());
        r.put("fp", srv != null ? srv.fp() : ""); r.put("wifiLock", wifi != null && wifi.isHeld());
        return r;
    }

    @PluginMethod
    public void start(PluginCall call) {
        int port = call.getInt("port", 53329);
        lastPort = port;
        new Thread(() -> {
            try { srv().start(port); wifiOn(); NetDiscovery.announce(getContext(), name(), port, srv.fp()); call.resolve(status()); }
            catch (Exception e) { call.reject(String.valueOf(e.getMessage()), "port"); }
        }, "mesh-start").start();
    }

    @PluginMethod
    public void stop(PluginCall call) { wifiOff(); NetDiscovery.unannounce(); if (srv != null) srv.stop(); call.resolve(status()); }

    @PluginMethod
    public void info(PluginCall call) { call.resolve(status()); }

    // Адрес изменился или Wi-Fi поднялся после запуска — объявление в сети заново (порт и отпечаток те же)
    @PluginMethod
    public void reannounce(PluginCall call) {
        if (srv != null && srv.isOn()) NetDiscovery.announce(getContext(), name(), lastPort, srv.fp());
        call.resolve(status());
    }

    // Код, роль и имя для приёма /pair самим Java (страница шлёт при каждом изменении)
    @PluginMethod
    public void setPair(PluginCall call) {
        srv().setPair(call.getString("code", ""), call.getString("role", "own"), call.getString("name", ""));
        JSObject me = call.getObject("me");
        if (me != null) {
            java.util.Map<String, String> m = new java.util.concurrent.ConcurrentHashMap<>();
            java.util.Iterator<String> it = me.keys();
            while (it.hasNext()) { String k = it.next(); String v = me.optString(k, ""); if (!v.isEmpty()) m.put(k, v); }
            srv().setMe(m);
        }
        call.resolve();
    }

    // Сопряжения, принятые Java и ещё не подтверждённые страницей
    @PluginMethod
    public void takePairs(PluginCall call) {
        JSObject r = new JSObject();
        try { r.put("list", new JSArray(srv().takePairs())); } catch (Exception e) { r.put("list", new JSArray()); }
        call.resolve(r);
    }

    @PluginMethod
    public void ackPairs(PluginCall call) {
        java.util.HashSet<String> ks = new java.util.HashSet<>();
        try { JSArray a = call.getArray("keys"); if (a != null) for (int i = 0; i < a.length(); i++) ks.add(a.getString(i)); } catch (Exception e) { /* пусто */ }
        srv().ackPairs(ks);
        call.resolve();
    }

    @PluginMethod
    public void reply(PluginCall call) {
        long rid = call.getLong("rid", 0L);
        int st = call.getInt("status", 500);
        String ct = call.getString("ctype", "application/json"), b = call.getString("b64", "");
        if (srv != null) srv.reply(rid, st, ct, b == null || b.isEmpty() ? new byte[0] : Base64.decode(b, Base64.NO_WRAP));
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() { wifiOff(); NetDiscovery.unannounce(); if (srv != null) srv.stop(); }
}
