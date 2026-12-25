/*
 * CATFLIX TV köprüsü: telefon (kumanda) ile TV (oynatıcı) arasında komut/durum taşır.
 * MQTT 3.1.1 / WebSocket üzerinden çalışan küçük bir istemcidir (harici kütüphane yok, ES5).
 * Aynı anda iki halka açık sunucuya bağlanır, mesajları ikisine de gönderir ve tekrarları ayıklar;
 * biri kapalıysa diğeri üzerinden çalışmaya devam eder.
 * Taşınan veriler yalnızca video kimliği, başlık ve oynatma komutlarıdır (kişisel veri yoktur).
 * Konular: <ön ek>/<kod>/cmd (telefon → TV), <ön ek>/<kod>/st (TV → telefon, son durum saklanır).
 */
(function (root) {
  'use strict';
  var DEFAULT_BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
  var PREFIX = 'catflix-cfx7/tv/';

  function brokers() {
    try { var o = root.localStorage && localStorage.getItem('catflix.relay'); if (o) return o.split(','); } catch (e) {}
    return DEFAULT_BROKERS;
  }
  function utf8(s) { var b = unescape(encodeURIComponent(s)), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  function fromUtf8(a) { var s = ''; for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); try { return decodeURIComponent(escape(s)); } catch (e) { return s; } }
  function str(s) { var b = utf8(s), o = new Uint8Array(b.length + 2); o[0] = b.length >> 8; o[1] = b.length & 255; o.set(b, 2); return o; }
  function cat(list) { var n = 0, i; for (i = 0; i < list.length; i++) n += list[i].length; var o = new Uint8Array(n), p = 0; for (i = 0; i < list.length; i++) { o.set(list[i], p); p += list[i].length; } return o; }
  function packet(type, body) {
    var len = body.length, lb = [];
    do { var d = len % 128; len = Math.floor(len / 128); if (len > 0) d |= 128; lb.push(d); } while (len > 0);
    return cat([new Uint8Array([type]), new Uint8Array(lb), body]);
  }
  function rid() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); }

  /** Tek sunucu bağlantısı */
  function Conn(url, opts) {
    this.url = url; this.o = opts; this.ws = null; this.buf = new Uint8Array(0); this.ok = false; this.pid = 1;
    this.closed = false; this.retry = 1000; this.timer = null; this.ping = null; this.open();
  }
  Conn.prototype.open = function () {
    var self = this;
    if (self.closed) return;
    var ws;
    try { ws = new WebSocket(self.url, 'mqtt'); } catch (e) { return self.later(); }
    self.ws = ws; ws.binaryType = 'arraybuffer';
    ws.onopen = function () {
      var o = self.o, flags = 0x02, parts = [str('MQTT'), new Uint8Array([4]), null, new Uint8Array([0, 45]), str(o.clientId)];
      if (o.will) { flags |= 0x04 | 0x20; parts.push(str(o.will.topic), str(o.will.payload)); }
      parts[2] = new Uint8Array([flags]);
      self.raw(packet(0x10, cat(parts)));
    };
    ws.onmessage = function (e) { self.data(new Uint8Array(e.data)); };
    ws.onclose = function () { self.down(); self.later(); };
    ws.onerror = function () { try { ws.close(); } catch (e) {} };
  };
  Conn.prototype.later = function () {
    var self = this;
    if (self.closed) return;
    clearTimeout(self.timer);
    self.timer = setTimeout(function () { self.open(); }, self.retry);
    self.retry = Math.min(self.retry * 2, 20000);
  };
  Conn.prototype.down = function () { var was = this.ok; this.ok = false; clearInterval(this.ping); if (was) this.o.onState(); };
  Conn.prototype.raw = function (b) { try { if (this.ws && this.ws.readyState === 1) this.ws.send(b); } catch (e) {} };
  Conn.prototype.data = function (chunk) {
    var b = cat([this.buf, chunk]), p = 0;
    while (b.length - p >= 2) {
      var mul = 1, len = 0, i = p + 1, d;
      do { if (i >= b.length) { this.buf = b.slice(p); return; } d = b[i++]; len += (d & 127) * mul; mul *= 128; } while (d & 128);
      if (i + len > b.length) break;
      this.handle(b[p], b.subarray(i, i + len));
      p = i + len;
    }
    this.buf = b.slice(p);
  };
  Conn.prototype.handle = function (h, body) {
    var self = this, type = h >> 4;
    if (type === 2) { // CONNACK
      if (body[1] !== 0) { try { self.ws.close(); } catch (e) {} return; }
      self.ok = true; self.retry = 1000;
      var subs = self.o.subs, parts = [new Uint8Array([0, self.pid++ & 255 || 1])];
      for (var i = 0; i < subs.length; i++) parts.push(str(subs[i]), new Uint8Array([0]));
      self.raw(packet(0x82, cat(parts)));
      clearInterval(self.ping);
      self.ping = setInterval(function () { self.raw(new Uint8Array([0xC0, 0])); }, 30000);
      self.o.onState();
    } else if (type === 3) { // PUBLISH
      var tl = (body[0] << 8) | body[1], topic = fromUtf8(body.subarray(2, 2 + tl)), q = (h >> 1) & 3, off = 2 + tl + (q ? 2 : 0);
      self.o.onPublish(topic, fromUtf8(body.subarray(off)));
    }
  };
  Conn.prototype.publish = function (topic, payload, retain) { if (this.ok) this.raw(packet(0x30 | (retain ? 1 : 0), cat([str(topic), utf8(payload)]))); };
  Conn.prototype.close = function () {
    this.closed = true; clearTimeout(this.timer); clearInterval(this.ping);
    if (this.ok) this.raw(new Uint8Array([0xE0, 0]));
    try { this.ws && this.ws.close(); } catch (e) {}
  };

  /**
   * CFRelay.connect({ code, role: 'tv'|'phone', onMessage(kind, obj), onState(online) })
   * → { send(kind, obj, retain), close(), online() }
   */
  function connect(opts) {
    var base = PREFIX + opts.code + '/', seen = {}, seenList = [];
    var mine = opts.role === 'tv' ? 'cmd' : opts.role === 'party' ? 'oda' : 'st';
    var will = opts.role === 'tv' ? { topic: base + 'st', payload: JSON.stringify({ online: false, mid: 'will' }) } : null;
    var conns = [], list = brokers();
    var cfg = {
      clientId: 'cfx-' + opts.role + '-' + rid(), subs: [base + mine], will: will,
      onState: function () { opts.onState && opts.onState(api.online()); },
      onPublish: function (topic, text) {
        var obj; try { obj = JSON.parse(text); } catch (e) { return; }
        if (obj && obj.mid && obj.mid !== 'will') { if (seen[obj.mid]) return; seen[obj.mid] = 1; seenList.push(obj.mid); if (seenList.length > 300) delete seen[seenList.shift()]; }
        opts.onMessage && opts.onMessage(topic.slice(base.length), obj);
      },
    };
    for (var i = 0; i < list.length; i++) conns.push(new Conn(list[i], cfg));
    var api = {
      send: function (kind, obj, retain) {
        obj = obj || {}; obj.mid = rid(); obj.at = Date.now(); seen[obj.mid] = 1; seenList.push(obj.mid); if (seenList.length > 300) delete seen[seenList.shift()];
        var text = JSON.stringify(obj);
        for (var i = 0; i < conns.length; i++) conns[i].publish(base + kind, text, retain);
      },
      online: function () { for (var i = 0; i < conns.length; i++) if (conns[i].ok) return true; return false; },
      close: function () { for (var i = 0; i < conns.length; i++) conns[i].close(); },
    };
    return api;
  }

  root.CFRelay = { connect: connect, newCode: function () { var c = ''; for (var i = 0; i < 6; i++) c += Math.floor(Math.random() * 10); return c.charAt(0) === '0' ? '7' + c.slice(1) : c; } };
})(typeof window !== 'undefined' ? window : globalThis);
