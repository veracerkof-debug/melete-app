package app.practice.beta;

import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.Build;
import android.os.PowerManager;
import android.view.Display;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// Частота обновления окна (слово автора 02.12.2026: экран 120 Гц, приложение шло на 60).
// setRefresh({mode: 'auto' | '60', lite: bool}):
//   'auto' — режим экрана с тем же разрешением и наибольшей частотой (preferredDisplayModeId; на API < 23 — preferredRefreshRate),
//            на Android 15+ ещё и категория частоты кадров HIGH у окна;
//   '60'   — режим экрана ближе всего к 60 Гц, категория по умолчанию.
// Откат на 60 сам: режим экономии заряда (PowerManager.isPowerSaveMode), слабый телефон (lite из страницы — как html.lite), выбор человека.
// Режим экономии отслеживается здесь же (широковещание): при его смене частота пересчитывается и страница получает событие «refresh».
// Только подсказка системе: звук и данные не затрагиваются; любая ошибка — тихий возврат прежнего состояния и причина в ответе.
@CapacitorPlugin(name = "Display")
public class DisplayPlugin extends Plugin {
    private String mode = "auto";
    private boolean lite = false;
    private BroadcastReceiver psr;

    @Override
    public void load() {
        try {
            psr = new BroadcastReceiver() {
                @Override public void onReceive(Context c, Intent i) { apply(null, true); }
            };
            getContext().registerReceiver(psr, new IntentFilter(PowerManager.ACTION_POWER_SAVE_MODE_CHANGED));
        } catch (Throwable e) { psr = null; }
    }

    @Override
    protected void handleOnDestroy() {
        try { if (psr != null) getContext().unregisterReceiver(psr); } catch (Throwable ignored) { }
        psr = null;
        super.handleOnDestroy();
    }

    @PluginMethod
    public void setRefresh(PluginCall call) {
        mode = "60".equals(call.getString("mode", "auto")) ? "60" : "auto";
        lite = Boolean.TRUE.equals(call.getBoolean("lite", false));
        apply(call, false);
    }

    @PluginMethod
    public void info(PluginCall call) {
        final Activity a = getActivity();
        if (a == null) { call.reject("no activity"); return; }
        a.runOnUiThread(() -> {
            try { call.resolve(report(a, "info", null)); } catch (Throwable e) { call.reject(String.valueOf(e)); }
        });
    }

    private boolean powerSave() {
        try {
            PowerManager pm = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
            return pm != null && pm.isPowerSaveMode();
        } catch (Throwable e) { return false; }
    }

    private void apply(final PluginCall call, final boolean fromSystem) {
        final Activity a = getActivity();
        if (a == null) { if (call != null) call.reject("no activity"); return; }
        a.runOnUiThread(() -> {
            try {
                String reason = "auto";
                String eff = mode;
                if ("60".equals(mode)) reason = "user";
                else if (powerSave()) { eff = "60"; reason = "powersave"; }
                else if (lite) { eff = "60"; reason = "lite"; }
                JSObject r = set(a, eff, reason);
                if (call != null) call.resolve(r);
                else if (fromSystem) notifyListeners("refresh", r);
            } catch (Throwable e) {
                if (call != null) call.reject(String.valueOf(e));
            }
        });
    }

    @SuppressWarnings("deprecation")
    private Display display(Activity a) {
        WindowManager wm = a.getWindowManager();
        return wm != null ? wm.getDefaultDisplay() : null;
    }

    // Лучший режим: то же разрешение, что сейчас; max — самая высокая частота, иначе ближайшая к 60 Гц
    private Display.Mode pick(Display d, boolean max) {
        Display.Mode cur = d.getMode(), best = null;
        for (Display.Mode m : d.getSupportedModes()) {
            if (m.getPhysicalWidth() != cur.getPhysicalWidth() || m.getPhysicalHeight() != cur.getPhysicalHeight()) continue;
            if (best == null) { best = m; continue; }
            float a = m.getRefreshRate(), b = best.getRefreshRate();
            if (max ? a > b : Math.abs(a - 60f) < Math.abs(b - 60f)) best = m;
        }
        return best != null ? best : cur;
    }

    private JSObject set(Activity a, String eff, String reason) {
        Window w = a.getWindow();
        Display d = display(a);
        boolean high = "auto".equals(eff);
        JSObject r = new JSObject();
        r.put("mode", eff);
        r.put("reason", reason);
        r.put("api", Build.VERSION.SDK_INT);
        if (d == null) { r.put("note", "no display"); return r; }
        WindowManager.LayoutParams lp = w.getAttributes();
        Display.Mode m = null;
        if (Build.VERSION.SDK_INT >= 23) {
            m = pick(d, high);
            if (lp.preferredDisplayModeId != m.getModeId()) { lp.preferredDisplayModeId = m.getModeId(); w.setAttributes(lp); }
            r.put("id", m.getModeId());
            r.put("hz", Math.round(m.getRefreshRate() * 10f) / 10f);
        } else {
            // запасной путь: частота без выбора режима
            float best = 60f;
            for (float f : d.getSupportedRefreshRates()) if (high ? f > best : false) best = f;
            float want = high ? best : 60f;
            if (lp.preferredRefreshRate != want) { lp.preferredRefreshRate = want; w.setAttributes(lp); }
            r.put("hz", want);
        }
        // Android 15+: подсказка о частоте кадров самого окна (compileSdk 36 знает символы; проверка версии — для старых устройств)
        if (Build.VERSION.SDK_INT >= 35) {
            try {
                View dv = w.getDecorView();
                dv.setRequestedFrameRate(high ? View.REQUESTED_FRAME_RATE_CATEGORY_HIGH : View.REQUESTED_FRAME_RATE_CATEGORY_DEFAULT);
                r.put("category", high ? "high" : "default");
            } catch (Throwable ignored) { }
        }
        r.put("now", Math.round(d.getRefreshRate() * 10f) / 10f);
        r.put("modes", list(d));
        return r;
    }

    private String list(Display d) {
        StringBuilder sb = new StringBuilder();
        try {
            Display.Mode cur = d.getMode();
            for (Display.Mode m : d.getSupportedModes()) {
                if (m.getPhysicalWidth() != cur.getPhysicalWidth() || m.getPhysicalHeight() != cur.getPhysicalHeight()) continue;
                if (sb.length() > 0) sb.append(' ');
                sb.append(m.getModeId()).append(':').append(Math.round(m.getRefreshRate()));
            }
        } catch (Throwable ignored) { }
        return sb.toString();
    }

    private JSObject report(Activity a, String reason, String x) {
        JSObject r = new JSObject();
        Display d = display(a);
        r.put("reason", reason);
        r.put("api", Build.VERSION.SDK_INT);
        r.put("powerSave", powerSave());
        if (d != null) {
            r.put("now", Math.round(d.getRefreshRate() * 10f) / 10f);
            r.put("id", d.getMode().getModeId());
            r.put("modes", list(d));
        }
        return r;
    }
}
