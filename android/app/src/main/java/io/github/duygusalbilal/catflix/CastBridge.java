package io.github.duygusalbilal.catflix;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import androidx.mediarouter.media.MediaRouteSelector;
import androidx.mediarouter.media.MediaRouter;

import com.google.android.gms.cast.CastDevice;
import com.google.android.gms.cast.CastMediaControlIntent;
import com.google.android.gms.cast.framework.CastContext;
import com.google.android.gms.cast.framework.CastSession;
import com.google.android.gms.cast.framework.SessionManager;
import com.google.android.gms.cast.framework.SessionManagerListener;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Google Cast köprüsü (JavaScript'te window.CatflixCast).
 * Aynı Wi-Fi'deki Google Cast cihazlarını (Chromecast, Google TV, Tivibu gibi Android TV kutuları) bulur,
 * CATFLIX alıcısını (tv.html?cast=1) cihazda açar ve oynatma komutlarını özel mesaj kanalıyla iletir.
 * Olaylar sayfaya window.__cfCastNative({...}) ile gönderilir.
 */
final class CastBridge {
    static final String NS = "urn:x-cast:io.github.catflix";

    private final Context ctx;
    private final WebView web;
    private final Handler ui = new Handler(Looper.getMainLooper());
    volatile boolean allowed = true;

    private CastContext cast;
    private MediaRouter router;
    private MediaRouteSelector selector;
    private String appId = "";
    private boolean scanning;

    CastBridge(Context ctx, WebView web) {
        this.ctx = ctx.getApplicationContext();
        this.web = web;
    }

    private void emit(JSONObject ev) {
        final String js = "window.__cfCastNative && window.__cfCastNative(" + ev.toString() + ")";
        ui.post(() -> { if (allowed) web.evaluateJavascript(js, null); });
    }
    private void emit(String ev, String k, String v) {
        try { JSONObject o = new JSONObject().put("ev", ev); if (k != null) o.put(k, v == null ? "" : v); emit(o); } catch (Exception ignored) {}
    }

    private final MediaRouter.Callback routes = new MediaRouter.Callback() {
        @Override public void onRouteAdded(MediaRouter r, MediaRouter.RouteInfo route) { sendDevices(); }
        @Override public void onRouteChanged(MediaRouter r, MediaRouter.RouteInfo route) { sendDevices(); }
        @Override public void onRouteRemoved(MediaRouter r, MediaRouter.RouteInfo route) { sendDevices(); }
    };

    private final SessionManagerListener<CastSession> sessions = new SessionManagerListener<CastSession>() {
        @Override public void onSessionStarting(CastSession s) { emit("connecting", null, null); }
        @Override public void onSessionStarted(CastSession s, String id) { attach(s); }
        @Override public void onSessionResumed(CastSession s, boolean wasSuspended) { attach(s); }
        @Override public void onSessionStartFailed(CastSession s, int err) { emit("error", "msg", "Cihazda CATFLIX açılamadı (kod " + err + ")."); }
        @Override public void onSessionEnded(CastSession s, int err) { emit("ended", null, null); }
        @Override public void onSessionResuming(CastSession s, String id) {}
        @Override public void onSessionResumeFailed(CastSession s, int err) {}
        @Override public void onSessionSuspended(CastSession s, int reason) {}
        @Override public void onSessionEnding(CastSession s) {}
    };

    private void attach(CastSession s) {
        try {
            s.setMessageReceivedCallbacks(NS, (CastDevice d, String ns, String msg) -> {
                try { emit(new JSONObject().put("ev", "msg").put("data", new JSONObject(msg))); } catch (Exception ignored) {}
            });
            CastDevice d = s.getCastDevice();
            emit("connected", "name", d != null ? d.getFriendlyName() : "TV");
        } catch (Exception e) {
            emit("error", "msg", "Bağlantı kurulamadı.");
        }
    }

    private boolean ready() {
        if (cast != null) return true;
        if (appId.isEmpty()) return false;
        try {
            ctx.getSharedPreferences(CastOptionsProvider.PREFS, Context.MODE_PRIVATE).edit().putString("app_id", appId).apply();
            cast = CastContext.getSharedInstance(ctx);
            cast.setReceiverApplicationId(appId);
            cast.getSessionManager().addSessionManagerListener(sessions, CastSession.class);
            router = MediaRouter.getInstance(ctx);
            selector = new MediaRouteSelector.Builder().addControlCategory(CastMediaControlIntent.categoryForCast(appId)).build();
            return true;
        } catch (Throwable t) {
            cast = null;
            emit("error", "msg", "Bu telefonda Google Cast kullanılamıyor (Google Play Hizmetleri gerekli).");
            return false;
        }
    }

    private void sendDevices() {
        if (router == null) return;
        try {
            JSONArray list = new JSONArray();
            for (MediaRouter.RouteInfo r : router.getRoutes()) {
                if (r.isDefault() || !r.isEnabled() || !r.matchesSelector(selector)) continue;
                list.put(new JSONObject().put("id", r.getId()).put("name", r.getName()).put("desc", r.getDescription() == null ? "" : r.getDescription().toString()));
            }
            emit(new JSONObject().put("ev", "devices").put("list", list).put("scanning", scanning));
        } catch (Exception ignored) {}
    }

    @JavascriptInterface
    public void setAppId(String id) {
        if (id == null || !id.matches("[A-Za-z0-9]{6,12}")) return;
        ui.post(() -> {
            if (cast != null && !id.equals(appId)) {
                try {
                    cast.setReceiverApplicationId(id);
                    selector = new MediaRouteSelector.Builder().addControlCategory(CastMediaControlIntent.categoryForCast(id)).build();
                } catch (Throwable ignored) {}
            }
            appId = id;
        });
    }

    /** Cihazları aramaya başlar; açık bir oturum varsa sayfaya bildirir. */
    @JavascriptInterface
    public void discover() {
        ui.post(() -> {
            if (!allowed || !ready()) return;
            router.removeCallback(routes);
            router.addCallback(selector, routes, MediaRouter.CALLBACK_FLAG_PERFORM_ACTIVE_SCAN);
            scanning = true;
            sendDevices();
            ui.postDelayed(() -> { scanning = false; sendDevices(); }, 8000);
            CastSession s = cast.getSessionManager().getCurrentCastSession();
            if (s != null && s.isConnected()) attach(s);
        });
    }

    @JavascriptInterface
    public void stopDiscovery() {
        ui.post(() -> { if (router != null) router.removeCallback(routes); scanning = false; });
    }

    @JavascriptInterface
    public void connect(String routeId) {
        ui.post(() -> {
            if (!allowed || !ready()) return;
            for (MediaRouter.RouteInfo r : router.getRoutes()) {
                if (r.getId().equals(routeId)) { emit("connecting", null, null); router.selectRoute(r); return; }
            }
            emit("error", "msg", "Cihaz bulunamadı, yeniden ara.");
        });
    }

    @JavascriptInterface
    public void send(String json) {
        ui.post(() -> {
            if (!allowed || cast == null) return;
            CastSession s = cast.getSessionManager().getCurrentCastSession();
            if (s == null || !s.isConnected()) { emit("ended", null, null); return; }
            try { s.sendMessage(NS, json); } catch (Exception ignored) {}
        });
    }

    /** TV (cihaz) sesi: 0-100 */
    @JavascriptInterface
    public void deviceVolume(int v) {
        ui.post(() -> {
            if (cast == null) return;
            CastSession s = cast.getSessionManager().getCurrentCastSession();
            try { if (s != null) s.setVolume(Math.max(0, Math.min(100, v)) / 100.0); } catch (Exception ignored) {}
        });
    }

    @JavascriptInterface
    public void disconnect() {
        ui.post(() -> {
            if (cast == null) return;
            try { cast.getSessionManager().endCurrentSession(true); } catch (Exception ignored) {}
            if (router != null) try { router.unselect(MediaRouter.UNSELECT_REASON_STOPPED); } catch (Exception ignored) {}
        });
    }

    void release() {
        try { if (router != null) router.removeCallback(routes); } catch (Exception ignored) {}
        try { if (cast != null) cast.getSessionManager().removeSessionManagerListener(sessions, CastSession.class); } catch (Exception ignored) {}
    }
}
