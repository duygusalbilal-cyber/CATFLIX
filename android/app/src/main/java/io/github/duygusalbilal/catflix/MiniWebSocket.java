package io.github.duygusalbilal.catflix;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.security.cert.X509Certificate;

import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509TrustManager;

import android.util.Base64;

/**
 * Harici kütüphane gerektirmeyen küçük WebSocket istemcisi (RFC 6455, yalnızca metin çerçeveleri).
 * LG webOS TV'nin yerel ağdaki ikinci ekran sunucusuna (ws://IP:3000, wss://IP:3001) bağlanmak için kullanılır.
 * TV, wss bağlantısında kendinden imzalı LG sertifikası sunar; bağlantı yalnızca kullanıcının seçtiği
 * yerel IP adresine yapıldığı için bu bağlantıda sertifika zinciri doğrulanmaz.
 */
final class MiniWebSocket {
    interface Listener {
        void onOpen();
        void onText(String text);
        void onClose(String reason);
    }

    private final URI uri;
    private final Listener listener;
    private Socket socket;
    private OutputStream out;
    private volatile boolean open;
    private final SecureRandom rnd = new SecureRandom();

    MiniWebSocket(String url, Listener listener) {
        this.uri = URI.create(url);
        this.listener = listener;
    }

    /** Bağlanır ve okuma iş parçacığını başlatır. Engelleyicidir: arka plan iş parçacığında çağrılmalı. */
    void connect(int timeoutMs) throws IOException {
        boolean secure = "wss".equalsIgnoreCase(uri.getScheme());
        int port = uri.getPort() > 0 ? uri.getPort() : (secure ? 443 : 80);
        Socket raw = new Socket();
        raw.connect(new InetSocketAddress(uri.getHost(), port), timeoutMs);
        if (secure) {
            try {
                SSLContext ctx = SSLContext.getInstance("TLS");
                ctx.init(null, new TrustManager[]{new X509TrustManager() {
                    public void checkClientTrusted(X509Certificate[] c, String a) {}
                    public void checkServerTrusted(X509Certificate[] c, String a) {}
                    public X509Certificate[] getAcceptedIssuers() { return new X509Certificate[0]; }
                }}, rnd);
                SSLSocket ssl = (SSLSocket) ctx.getSocketFactory().createSocket(raw, uri.getHost(), port, true);
                ssl.startHandshake();
                socket = ssl;
            } catch (Exception e) {
                try { raw.close(); } catch (IOException ignored) {}
                throw new IOException("TLS: " + e.getMessage(), e);
            }
        } else {
            socket = raw;
        }
        socket.setSoTimeout(timeoutMs);
        out = socket.getOutputStream();
        InputStream in = socket.getInputStream();

        byte[] keyBytes = new byte[16];
        rnd.nextBytes(keyBytes);
        String key = Base64.encodeToString(keyBytes, Base64.NO_WRAP);
        String path = uri.getRawPath() == null || uri.getRawPath().isEmpty() ? "/" : uri.getRawPath();
        String req = "GET " + path + " HTTP/1.1\r\n"
            + "Host: " + uri.getHost() + ":" + port + "\r\n"
            + "Upgrade: websocket\r\nConnection: Upgrade\r\n"
            + "Sec-WebSocket-Key: " + key + "\r\nSec-WebSocket-Version: 13\r\n\r\n";
        out.write(req.getBytes(StandardCharsets.US_ASCII));
        out.flush();

        // Yanıt başlıkları
        ByteArrayOutputStream hdr = new ByteArrayOutputStream();
        int b, state = 0;
        while ((b = in.read()) != -1) {
            hdr.write(b);
            state = (b == '\r' || b == '\n') ? state + 1 : 0;
            if (state == 4) break;
            if (hdr.size() > 16384) throw new IOException("Başlık çok uzun");
        }
        String head = hdr.toString("ISO-8859-1");
        if (!head.startsWith("HTTP/1.1 101")) {
            close();
            throw new IOException("WebSocket reddedildi: " + head.split("\r\n")[0]);
        }
        socket.setSoTimeout(0);
        open = true;
        listener.onOpen();
        Thread t = new Thread(() -> readLoop(in), "catflix-ws");
        t.setDaemon(true);
        t.start();
    }

    private void readLoop(InputStream in) {
        String reason = "kapandı";
        ByteArrayOutputStream msg = new ByteArrayOutputStream();
        try {
            while (open) {
                int b0 = in.read();
                if (b0 < 0) break;
                int b1 = readByte(in);
                boolean fin = (b0 & 0x80) != 0;
                int op = b0 & 0x0F;
                long len = b1 & 0x7F;
                if (len == 126) len = (readByte(in) << 8) | readByte(in);
                else if (len == 127) { len = 0; for (int i = 0; i < 8; i++) len = (len << 8) | readByte(in); }
                byte[] mask = null;
                if ((b1 & 0x80) != 0) { mask = new byte[4]; readFully(in, mask); }
                if (len > 8_000_000) throw new IOException("Çerçeve çok büyük");
                byte[] data = new byte[(int) len];
                readFully(in, data);
                if (mask != null) for (int i = 0; i < data.length; i++) data[i] ^= mask[i % 4];
                if (op == 0x8) { reason = "sunucu kapattı"; break; }
                if (op == 0x9) { sendFrame(0xA, data); continue; }
                if (op == 0xA) continue;
                if (op == 0x1 || op == 0x0) {
                    msg.write(data);
                    if (fin) { listener.onText(msg.toString("UTF-8")); msg.reset(); }
                }
            }
        } catch (IOException e) {
            reason = e.getMessage() == null ? "bağlantı koptu" : e.getMessage();
        }
        boolean was = open;
        open = false;
        try { socket.close(); } catch (IOException ignored) {}
        if (was) listener.onClose(reason);
    }

    private static int readByte(InputStream in) throws IOException {
        int b = in.read();
        if (b < 0) throw new IOException("bağlantı koptu");
        return b;
    }

    private static void readFully(InputStream in, byte[] buf) throws IOException {
        int off = 0;
        while (off < buf.length) {
            int n = in.read(buf, off, buf.length - off);
            if (n < 0) throw new IOException("bağlantı koptu");
            off += n;
        }
    }

    boolean isOpen() { return open; }

    void send(String text) {
        try { sendFrame(0x1, text.getBytes(StandardCharsets.UTF_8)); } catch (IOException e) { close(); }
    }

    private synchronized void sendFrame(int op, byte[] payload) throws IOException {
        if (out == null) throw new IOException("bağlı değil");
        ByteArrayOutputStream f = new ByteArrayOutputStream(payload.length + 14);
        f.write(0x80 | op);
        int n = payload.length;
        if (n < 126) f.write(0x80 | n);
        else if (n < 65536) { f.write(0x80 | 126); f.write(n >> 8); f.write(n & 0xFF); }
        else { f.write(0x80 | 127); for (int i = 7; i >= 0; i--) f.write((int) (((long) n >> (8 * i)) & 0xFF)); }
        byte[] mask = new byte[4];
        rnd.nextBytes(mask);
        f.write(mask);
        for (int i = 0; i < n; i++) f.write(payload[i] ^ mask[i % 4]);
        out.write(f.toByteArray());
        out.flush();
    }

    void close() {
        boolean was = open;
        open = false;
        try { if (was) sendFrame(0x8, new byte[0]); } catch (IOException ignored) {}
        try { if (socket != null) socket.close(); } catch (IOException ignored) {}
    }
}
