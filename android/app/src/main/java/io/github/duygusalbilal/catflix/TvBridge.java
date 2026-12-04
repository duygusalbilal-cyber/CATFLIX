package io.github.duygusalbilal.catflix;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.wifi.WifiManager;
import android.os.Handler;
import android.os.Looper;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * "TV'ye Bağlan" için yerel köprü (JavaScript'te window.CatflixTV).
 *  - discover(): aynı Wi-Fi'deki LG webOS TV'leri SSDP ile bulur (urn:lge-com:service:webos-second-screen:1).
 *  - connect(ip, ad): LG ikinci ekran protokolü (SSAP) ile eşleşir; ilk seferde TV'de izin sorusu çıkar,
 *    TV'nin verdiği anahtar saklanır ve sonraki bağlantılarda soru çıkmaz.
 *  - launch(uygulamaKimliği, parametreler, adres): TV'de CATFLIX uygulamasını, yüklü değilse web tarayıcısında alıcıyı açar.
 *  - command(): ses artır/azalt, sessiz, TV'yi kapat.   button(): yön tuşları, OK, Geri, Ana ekran.
 * Olaylar sayfaya window.__cfTvNative({...}) ile iletilir. Köprü yalnızca CATFLIX sayfası açıkken çalışır.
 */
final class TvBridge {
    private static final String ST_WEBOS = "urn:lge-com:service:webos-second-screen:1";
    private static final String ST_DIAL = "urn:dial-multiscreen-org:service:dial:1";

    private final Context ctx;
    private final WebView web;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final ExecutorService io = Executors.newCachedThreadPool();
    private final SharedPreferences prefs;
    private final AtomicInteger seq = new AtomicInteger(1);
    private final Map<String, Callback> pending = new ConcurrentHashMap<>();
    volatile boolean allowed = true; // MainActivity, CATFLIX dışındaki sayfalarda kapatır

    private MiniWebSocket ssap, pointer;
    private String tvIp = "", tvName = "";
    private volatile boolean scanning;

    interface Callback { void done(JSONObject msg); }

    TvBridge(Context ctx, WebView web) {
        this.ctx = ctx.getApplicationContext();
        this.web = web;
        this.prefs = ctx.getSharedPreferences("catflix_tv", Context.MODE_PRIVATE);
    }

    // ---------------- Sayfaya olay gönderme ----------------
    private void emit(JSONObject ev) {
        final String js = "window.__cfTvNative && window.__cfTvNative(" + ev.toString() + ")";
        ui.post(() -> web.evaluateJavascript(js, null));
    }
    private void state(String st, String msg) {
        try { emit(new JSONObject().put("ev", "state").put("state", st).put("msg", msg == null ? "" : msg).put("ip", tvIp).put("name", tvName)); } catch (Exception ignored) {}
    }

    // ---------------- Keşif (SSDP) ----------------
    @JavascriptInterface
    public void discover() {
        if (!allowed || scanning) return;
        scanning = true;
        io.execute(() -> {
            WifiManager wifi = (WifiManager) ctx.getSystemService(Context.WIFI_SERVICE);
            WifiManager.MulticastLock lock = wifi != null ? wifi.createMulticastLock("catflix-ssdp") : null;
            Map<String, JSONObject> found = new LinkedHashMap<>();
            try {
                if (lock != null) { lock.setReferenceCounted(false); lock.acquire(); }
                DatagramSocket sock = new DatagramSocket();
                sock.setSoTimeout(600);
                InetAddress group = InetAddress.getByName("239.255.255.250");
                String[] targets = {ST_WEBOS, ST_DIAL};
                long end = System.currentTimeMillis() + 5000;
                int round = 0;
                byte[] buf = new byte[4096];
                while (System.currentTimeMillis() < end) {
                    if (round < 3) {
                        for (String st : targets) {
                            byte[] q = ("M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: \"ssdp:discover\"\r\nMX: 2\r\nST: " + st + "\r\n\r\n").getBytes(StandardCharsets.US_ASCII);
                            sock.send(new DatagramPacket(q, q.length, group, 1900));
                        }
                        round++;
                    }
                    try {
                        DatagramPacket p = new DatagramPacket(buf, buf.length);
                        sock.receive(p);
                        String r = new String(p.getData(), 0, p.getLength(), StandardCharsets.UTF_8);
                        String ip = p.getAddress().getHostAddress();
                        boolean webos = r.contains(ST_WEBOS) || r.toLowerCase().contains("webos");
                        if (!webos || found.containsKey(ip)) continue;
                        JSONObject d = new JSONObject().put("ip", ip).put("name", "LG TV").put("model", "");
                        String loc = header(r, "LOCATION");
                        if (loc != null) describe(loc, d);
                        found.put(ip, d);
                        emitDevices(found, true);
                    } catch (SocketTimeoutException ignored) {
                    }
                }
                sock.close();
            } catch (Exception e) {
                state("error", "Ağ taraması yapılamadı: " + e.getMessage());
            } finally {
                if (lock != null && lock.isHeld()) lock.release();
                scanning = false;
                emitDevices(found, false);
            }
        });
    }

    private void emitDevices(Map<String, JSONObject> found, boolean still) {
        try {
            JSONArray a = new JSONArray();
            for (JSONObject d : found.values()) a.put(d);
            emit(new JSONObject().put("ev", "devices").put("list", a).put("scanning", still));
        } catch (Exception ignored) {}
    }

    private static String header(String resp, String name) {
        for (String line : resp.split("\r\n")) {
            int i = line.indexOf(':');
            if (i > 0 && line.substring(0, i).trim().equalsIgnoreCase(name)) return line.substring(i + 1).trim();
        }
        return null;
    }

    /** Cihaz tanımından (UPnP XML) TV adını ve modelini okur. */
    private static void describe(String location, JSONObject d) {
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(location).openConnection();
            c.setConnectTimeout(1500);
            c.setReadTimeout(1500);
            InputStream in = c.getInputStream();
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] b = new byte[4096];
            int n;
            while ((n = in.read(b)) > 0 && o.size() < 65536) o.write(b, 0, n);
            in.close();
            String xml = o.toString("UTF-8");
            String fn = tag(xml, "friendlyName"), model = tag(xml, "modelName"), maker = tag(xml, "manufacturer");
            if (fn != null) d.put("name", fn);
            if (model != null) d.put("model", model);
            if (maker != null) d.put("maker", maker);
        } catch (Exception ignored) {}
    }

    private static String tag(String xml, String t) {
        Matcher m = Pattern.compile("<" + t + ">([^<]*)</" + t + ">").matcher(xml);
        return m.find() ? m.group(1).trim() : null;
    }

    // ---------------- Eşleşme (SSAP) ----------------
    @JavascriptInterface
    public void connect(final String ip, final String name) {
        if (!allowed || ip == null || !ip.matches("\\d{1,3}(\\.\\d{1,3}){3}")) return;
        io.execute(() -> {
            closeAll();
            tvIp = ip;
            tvName = name == null || name.isEmpty() ? "LG TV" : name;
            state("connecting", null);
            String[] urls = {"wss://" + ip + ":3001", "ws://" + ip + ":3000"};
            String lastErr = "";
            for (String url : urls) {
                try {
                    MiniWebSocket ws = new MiniWebSocket(url, new MiniWebSocket.Listener() {
                        public void onOpen() {}
                        public void onText(String text) { onSsap(text); }
                        public void onClose(String reason) { state("closed", reason); }
                    });
                    ws.connect(4000);
                    ssap = ws;
                    register(true);
                    return;
                } catch (Exception e) {
                    lastErr = e.getMessage();
                }
            }
            state("error", "TV'ye bağlanılamadı (" + lastErr + "). TV açık mı, aynı Wi-Fi'de mi, \"LG Connect Apps\" açık mı?");
        });
    }

    private JSONObject pairing(boolean signed) throws Exception {
        InputStream in = ctx.getAssets().open("lg_pairing.json");
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        byte[] b = new byte[4096];
        int n;
        while ((n = in.read(b)) > 0) o.write(b, 0, n);
        in.close();
        JSONObject p = new JSONObject(o.toString("UTF-8"));
        if (!signed) {
            JSONObject m = p.getJSONObject("manifest");
            m.remove("signed");
            m.put("appVersion", "1.0");
            m.getJSONArray("permissions").put("CONTROL_INPUT_TEXT").put("CONTROL_MOUSE_AND_KEYBOARD");
        }
        String key = prefs.getString("key_" + tvIp, null);
        if (key != null) p.put("client-key", key);
        return p;
    }

    private void register(final boolean signed) {
        try {
            JSONObject msg = new JSONObject().put("type", "register").put("id", "register_0").put("payload", pairing(signed));
            pending.put("register_0", r -> {
                String type = r.optString("type");
                JSONObject pl = r.optJSONObject("payload");
                if ("error".equals(type)) {
                    String err = r.optString("error");
                    if (signed && err.toLowerCase().contains("blacklisted")) { register(false); return; }
                    state("error", err.contains("cancel") || err.contains("reject") ? "TV'de izin verilmedi." : "Eşleşme hatası: " + err);
                    return;
                }
                if (pl != null && pl.has("client-key")) {
                    prefs.edit().putString("key_" + tvIp, pl.optString("client-key")).apply();
                    pending.remove("register_0");
                    state("paired", null);
                    toast("CATFLIX bağlandı");
                } else if (pl != null && "PROMPT".equalsIgnoreCase(pl.optString("pairingType"))) {
                    state("prompt", null);
                }
            });
            ssap.send(msg.toString());
        } catch (Exception e) {
            state("error", "Eşleşme hatası: " + e.getMessage());
        }
    }

    private void onSsap(String text) {
        try {
            JSONObject m = new JSONObject(text);
            String id = m.optString("id");
            Callback cb = pending.get(id);
            if (cb != null) {
                if (!"register_0".equals(id)) pending.remove(id);
                cb.done(m);
            }
        } catch (Exception ignored) {}
    }

    private void request(String uri, JSONObject payload, Callback cb) {
        if (ssap == null || !ssap.isOpen()) { state("error", "TV bağlantısı yok. Yeniden bağlan."); return; }
        try {
            String id = "req_" + seq.getAndIncrement();
            JSONObject m = new JSONObject().put("type", "request").put("id", id).put("uri", uri);
            if (payload != null) m.put("payload", payload);
            if (cb != null) pending.put(id, cb);
            ssap.send(m.toString());
        } catch (Exception ignored) {}
    }

    private void toast(String text) {
        try { request("ssap://system.notifications/createToast", new JSONObject().put("message", text), null); } catch (Exception ignored) {}
    }

    // ---------------- TV'de CATFLIX'i açma ----------------
    @JavascriptInterface
    public void launch(final String appId, final String paramsJson, final String url) {
        if (!allowed) return;
        io.execute(() -> {
            try {
                JSONObject params = paramsJson == null ? new JSONObject() : new JSONObject(paramsJson);
                request("ssap://system.launcher/launch", new JSONObject().put("id", appId).put("params", params), r -> {
                    boolean ok = !"error".equals(r.optString("type")) && (r.optJSONObject("payload") == null || r.optJSONObject("payload").optBoolean("returnValue", true));
                    if (ok) { launched(true, "app"); return; }
                    // Uygulama yüklü değil: TV'nin web tarayıcısında alıcıyı aç
                    try {
                        request("ssap://system.launcher/open", new JSONObject().put("target", url), r2 -> launched(!"error".equals(r2.optString("type")), "browser"));
                    } catch (Exception e) { launched(false, "browser"); }
                });
            } catch (Exception e) {
                launched(false, "");
            }
        });
    }

    private void launched(boolean ok, String how) {
        try { emit(new JSONObject().put("ev", "launched").put("ok", ok).put("how", how).put("fallback", false)); } catch (Exception ignored) {}
    }

    // ---------------- Kumanda ----------------
    @JavascriptInterface
    public void command(final String name) {
        if (!allowed) return;
        io.execute(() -> {
            switch (String.valueOf(name)) {
                case "volumeUp": request("ssap://audio/volumeUp", null, null); break;
                case "volumeDown": request("ssap://audio/volumeDown", null, null); break;
                case "mute": try { request("ssap://audio/setMute", new JSONObject().put("mute", true), null); } catch (Exception ignored) {} break;
                case "unmute": try { request("ssap://audio/setMute", new JSONObject().put("mute", false), null); } catch (Exception ignored) {} break;
                case "turnOff": request("ssap://system/turnOff", null, null); break;
                default: break;
            }
        });
    }

    @JavascriptInterface
    public void button(final String name) {
        if (!allowed || name == null || !name.matches("[A-Z_]{2,12}")) return;
        io.execute(() -> {
            if (pointer != null && pointer.isOpen()) { pointer.send("type:button\nname:" + name + "\n\n"); return; }
            request("ssap://com.webos.service.networkinput/getPointerInputSocket", null, r -> {
                JSONObject pl = r.optJSONObject("payload");
                String path = pl != null ? pl.optString("socketPath", "") : "";
                if (path.isEmpty()) return;
                io.execute(() -> {
                    try {
                        MiniWebSocket p = new MiniWebSocket(path, new MiniWebSocket.Listener() {
                            public void onOpen() {}
                            public void onText(String t) {}
                            public void onClose(String reason) {}
                        });
                        p.connect(4000);
                        pointer = p;
                        p.send("type:button\nname:" + name + "\n\n");
                    } catch (Exception ignored) {}
                });
            });
        });
    }

    @JavascriptInterface
    public void disconnect() { io.execute(this::closeAll); }

    private void closeAll() {
        pending.clear();
        if (pointer != null) { pointer.close(); pointer = null; }
        if (ssap != null) { ssap.close(); ssap = null; }
    }
}
