package app.practice.beta;

import android.app.PictureInPictureParams;
import android.content.res.Configuration;
import android.os.Build;
import android.os.Bundle;
import android.util.Rational;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        CrashLog.install(this); // причина падения — в «Отчёт о проблеме»
        // Свои плагины регистрируются до запуска моста
        registerPlugin(VolumePlugin.class);
        registerPlugin(PulsePlugin.class);
        registerPlugin(ClockPlugin.class);
        registerPlugin(ReportPlugin.class);
        registerPlugin(KeepAlivePlugin.class);
        registerPlugin(GuardPlugin.class);
        registerPlugin(SharePlugin.class);
        registerPlugin(FolderPlugin.class);
        registerPlugin(AudioRoutePlugin.class);
        registerPlugin(VoicePlugin.class);
        registerPlugin(IconPlugin.class);
        registerPlugin(MidiPlugin.class);
        registerPlugin(PlayerPlugin.class);
        registerPlugin(StemsPlugin.class);
        registerPlugin(UpdatePlugin.class);
        registerPlugin(BridgePlugin.class);
        registerPlugin(PacksPlugin.class);
        registerPlugin(SyncHttpPlugin.class);
        registerPlugin(MeshPlugin.class);
        registerPlugin(NetInfoPlugin.class);
        registerPlugin(NetDiscoveryPlugin.class);
        registerPlugin(LinkPlugin.class);
        registerPlugin(GAuthPlugin.class);
        registerPlugin(DisplayPlugin.class);
        super.onCreate(savedInstanceState);
        // Масштаб интерфейса (Оформление → Размер): ширина области просмотра из meta viewport
        // и подгонка по ширине экрана (иначе раскладка шире экрана вылезает за край)
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().getSettings().setUseWideViewPort(true);
            getBridge().getWebView().getSettings().setLoadWithOverviewMode(true);
            // долгое касание без вибрации: на инструментах держат клавиши и пэды. Выделение и меню «копировать»
            // не отключаются целиком: в полях ввода (текст и аккорды песни, заметки) их дают выделить, вырезать,
            // вставить; в остальных местах их убирают стили (user-select: none) и guard.js (contextmenu)
            getBridge().getWebView().setHapticFeedbackEnabled(false);
            // Только свои жесты (слово автора 14.11.2026): на Honor всплывало системное «AI-воспоминания» над текстом.
            // Окно не отдаётся службам захвата содержимого и автозаполнения (Android 10+/8+) — системные помощники
            // производителей (воспоминания, «умные» подсказки по тексту на экране) не читают то, что в приложении
            if (Build.VERSION.SDK_INT >= 30) getBridge().getWebView().setImportantForContentCapture(android.view.View.IMPORTANT_FOR_CONTENT_CAPTURE_NO_EXCLUDE_DESCENDANTS);
            if (Build.VERSION.SDK_INT >= 26) getBridge().getWebView().setImportantForAutofill(android.view.View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
            // Звук в фоне без заиканий: когда приложение свёрнуто, Android по умолчанию снимает с отрисовщика WebView
            // приоритет (waivedWhenNotVisible) — звуковой поток в нём начинает голодать. Приоритет остаётся важным всегда
            if (Build.VERSION.SDK_INT >= 26) getBridge().getWebView().setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
            // Скруглённые углы экрана (21.11.2026): страница читает радиус и отодвигает от углов кнопки (src/core/corner.js)
            getBridge().getWebView().addJavascriptInterface(new CornerJs(), "MeleteCorner");
        }
    }

    // Радиус скругления углов экрана в CSS-пикселях (0 — углы прямые или система не сообщает; Android 12+)
    static volatile float cornerCss = 0f;

    static final class CornerJs {
        @android.webkit.JavascriptInterface
        public float radius() { return cornerCss; }
    }

    @android.annotation.TargetApi(31)
    private void readCorner() {
        try {
            android.view.WindowInsets wi = getWindow().getDecorView().getRootWindowInsets();
            if (wi == null) return;
            float best = 0f;
            int[] pos = { android.view.RoundedCorner.POSITION_TOP_LEFT, android.view.RoundedCorner.POSITION_TOP_RIGHT,
                android.view.RoundedCorner.POSITION_BOTTOM_LEFT, android.view.RoundedCorner.POSITION_BOTTOM_RIGHT };
            for (int p : pos) {
                android.view.RoundedCorner c = wi.getRoundedCorner(p);
                if (c != null) best = Math.max(best, c.getRadius());
            }
            cornerCss = best / getResources().getDisplayMetrics().density;
        } catch (Throwable ignored) { }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus && Build.VERSION.SDK_INT >= 31) readCorner();
    }

    // Видно ли приложение (в том числе всплывающим окном): плавающая кнопка нужна, только когда оно скрыто
    static volatile boolean visible = false;

    @Override
    public void onStart() { super.onStart(); visible = true; }

    @Override
    public void onStop() { super.onStop(); visible = false; }

    // Приложение закрыли («Назад» до конца, система закрыла окно насовсем): страница больше не снимет уведомление
    // «Идёт занятие» сама — служба фона останавливается здесь
    @Override
    public void onDestroy() {
        if (isFinishing()) { try { stopService(new android.content.Intent(this, KeepAliveService.class)); } catch (Exception ignored) { } }
        super.onDestroy();
    }

    // Всплывающее окно («картинка в картинке»): ушли на рабочий стол, пока открыт инструмент и что-то звучит
    @Override
    public void onUserLeaveHint() {
        super.onUserLeaveHint();
        if (Build.VERSION.SDK_INT < 26 || !PlayerPlugin.pipAllowed) return;
        try {
            double a = Math.max(0.45, Math.min(2.3, PlayerPlugin.aspect));
            enterPictureInPictureMode(new PictureInPictureParams.Builder().setAspectRatio(new Rational((int) Math.round(a * 1000), 1000)).build());
        } catch (Exception ignored) { }
    }

    @Override
    public void onPictureInPictureModeChanged(boolean in, Configuration cfg) {
        super.onPictureInPictureModeChanged(in, cfg);
        PlayerPlugin.pipChanged(in);
    }
}
