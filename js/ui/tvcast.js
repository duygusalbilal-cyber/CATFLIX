// "TV'ye Bağlan": CATFLIX'i LG webOS TV'de oynatma ve telefonu kumanda olarak kullanma.
//
// İki bağlantı yolu:
//  1) Android uygulaması (CATFLIX APK): aynı Wi-Fi'deki LG TV'ler SSDP ile bulunur, LG'nin ikinci ekran
//     protokolüyle (SSAP) eşleşilir (TV'de "İzin ver"), TV'de CATFLIX alıcısı (tv.html ya da yüklüyse
//     CATFLIX webOS uygulaması) açılır. Ses, yön tuşları ve TV'yi kapatma SSAP ile yapılır.
//  2) Kod ile (iPhone, bilgisayar, tüm tarayıcılar): TV'de CATFLIX alıcısı açılır, ekrandaki 6 haneli kod girilir.
//     Tarayıcılar yerel ağı tarayamadığı için bu yol gerekir (YouTube'un "TV kodu ile bağla" yöntemi gibi).
// Oynatma komutları ve TV'nin durumu js/tv/relay.js köprüsüyle taşınır.
import '../tv/relay.js';
import { esc, icon, toast } from '../core/utils.js';
import { CAST_APP_ID, CAST_NS } from '../tv/cast-config.js';

const SITE = new URL('../../', import.meta.url).href;            // .../CATFLIX/
const TV_URL = new URL('tv.html', SITE).href;
const TV_APP_ID = 'io.github.duygusalbilal.catflix';
const SAVE = 'catflix.cast';
const native = () => window.CatflixTV || null;                      // Android uygulamasının yerel köprüsü
const gnative = () => (CAST_APP_ID && window.CatflixCast) || null;  // Android uygulamasının Google Cast köprüsü
const isChrome = /chrome|crios/i.test(navigator.userAgent) && !/edg\/|opr\/|samsungbrowser|catflixapp/i.test(navigator.userAgent);
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const devName = () => (/android/i.test(navigator.userAgent) ? 'Android telefon' : isIOS ? (/ipad/i.test(navigator.userAgent) ? 'iPad' : 'iPhone') : 'Bilgisayar');

const C = { mode: '', gc: { devices: [], scanning: false, state: '', web: false }, code: '', tvName: '', ip: '', relay: null, st: null, rx: 0, online: false, waiting: null, lastProg: 0, progressCb: null, nativeState: '', devices: [], scanning: false };
let sheet = null, mini = null, topbarEl = null;

// ---------------- Bağlantı ----------------
function save() { try { localStorage.setItem(SAVE, JSON.stringify({ code: C.code, tvName: C.tvName, ip: C.ip, at: Date.now() })); } catch {} }
function forget() { try { localStorage.removeItem(SAVE); } catch {} }

function connectCode(code, { tvName = '', ip = '', silent = false, wait = 15000 } = {}) {
  disconnect(true);
  C.code = code; C.tvName = tvName; C.ip = ip; C.st = null; C.online = false; C.mode = 'relay';
  C.relay = window.CFRelay.connect({
    code, role: 'phone',
    onMessage: (kind, obj) => { if (kind === 'st') onStatus(obj); },
    onState: (on) => { if (on && C.relay) C.relay.send('cmd', { c: 'hello', name: devName() }); },
  });
  return new Promise((resolve) => {
    clearTimeout(C.waiting);
    C.waiting = setTimeout(() => {
      if (!C.online) {
        if (!silent) toast('TV bulunamadı. Kodu ve TV\'de CATFLIX\'in açık olduğunu kontrol et.', 'err');
        disconnect(true);
        resolve(false);
      }
    }, wait);
    C._resolve = resolve;
  });
}

function onStatus(s) {
  if (!s) return;
  if (s.online === false) {
    if (C.online) { toast('TV bağlantısı kapandı', 'err'); }
    C.online = false; C.st = null; refresh();
    return;
  }
  const first = !C.online;
  C.online = true; C.st = s; C.rx = Date.now();
  clearTimeout(C.waiting);
  if (first) { save(); toast(`${C.tvName || 'TV'} bağlandı`, 'ok'); C._resolve?.(true); C._resolve = null; }
  // TV'de izlenen YouTube içeriğinin ilerlemesini telefonda da sakla (kaldığın yerden devam)
  if (C.progressCb && s.kind === 'yt' && s.id && s.d > 0 && Date.now() - C.lastProg > 9000) { C.lastProg = Date.now(); try { C.progressCb(s.t, s.d, s.id); } catch {} }
  refresh();
}

function disconnect(quiet) {
  clearTimeout(C.waiting);
  try { C.relay?.close(); } catch {}
  C.relay = null; C.online = false; C.st = null; C.progressCb = null;
  if (!quiet) { forget(); if (C.mode !== 'cast') { try { native()?.disconnect(); } catch {} } C.ip = ''; C.tvName = ''; toast('TV bağlantısı kesildi', 'ok'); }
  C.mode = '';
  refresh();
}

const send = (cmd) => { if (C.relay) C.relay.send('cmd', cmd); };
// ---------------- Google Cast ----------------
// Cihazda CATFLIX alıcısı (tv.html?cast=1) açılır; komutlar ve durum özel mesaj kanalıyla taşınır.
function castTransport(name, sendFn, endFn) {
  if (C.mode === 'cast') C.relay = null; // aynı oturum yeniden bağlandı: oturumu kapatmadan aktarımı yenile
  disconnect(true);
  C.mode = 'cast'; C.tvName = name || 'TV'; C.code = ''; C.ip = ''; C.st = null; C.online = false; C.gc.state = 'waiting';
  C.relay = { send: (kind, obj) => { if (kind === 'cmd') sendFn(obj); }, close: endFn };
  sendFn({ c: 'hello', name: devName() });
  clearTimeout(C.waiting);
  C.waiting = setTimeout(() => { if (!C.online && C.mode === 'cast') sendFn({ c: 'ping' }); }, 2500);
  refresh();
}
function castEnded() {
  C.gc.state = '';
  if (C.mode === 'cast') { const was = C.online; C.relay = null; C.online = false; C.st = null; C.mode = ''; if (was) toast('Google Cast bağlantısı kapandı', 'err'); refresh(); }
  else drawSheet();
}
window.__cfCastNative = (ev) => {
  if (!ev) return;
  if (ev.ev === 'devices') { C.gc.devices = ev.list || []; C.gc.scanning = !!ev.scanning; }
  else if (ev.ev === 'connecting') C.gc.state = 'connecting';
  else if (ev.ev === 'connected') castTransport(ev.name, (o) => { try { window.CatflixCast.send(JSON.stringify(o)); } catch {} }, () => { try { window.CatflixCast.disconnect(); } catch {} });
  else if (ev.ev === 'msg') { if (C.mode === 'cast') { C.gc.state = ''; onStatus(ev.data); } return; }
  else if (ev.ev === 'ended') return castEnded();
  else if (ev.ev === 'error') { C.gc.state = ''; toast(ev.msg || 'Google Cast bağlantısı kurulamadı', 'err'); }
  drawSheet();
};
function gcScan() {
  const g = gnative();
  if (g) { try { g.setAppId(CAST_APP_ID); C.gc.scanning = true; g.discover(); } catch {} drawSheet(); return; }
  loadWebCast();
}
// Chrome (Android/bilgisayar): Google'ın Cast gönderici kütüphanesi
let webCastLoading = false;
function loadWebCast() {
  if (!CAST_APP_ID || !isChrome || isIOS || native() || webCastLoading || C.gc.web) return;
  webCastLoading = true;
  window.__onGCastApiAvailable = (ok) => {
    if (!ok || !window.cast?.framework) return;
    const ctx = cast.framework.CastContext.getInstance();
    ctx.setOptions({ receiverApplicationId: CAST_APP_ID, autoJoinPolicy: chrome.cast.AutoJoinPolicy.ORIGIN_SCOPED });
    ctx.addEventListener(cast.framework.CastContextEventType.SESSION_STATE_CHANGED, (e) => {
      const S = cast.framework.SessionState;
      if (e.sessionState === S.SESSION_STARTED || e.sessionState === S.SESSION_RESUMED) webAttach(ctx.getCurrentSession());
      if (e.sessionState === S.SESSION_ENDED) castEnded();
      if (e.sessionState === S.SESSION_START_FAILED) { C.gc.state = ''; drawSheet(); }
    });
    C.gc.web = true; drawSheet();
  };
  const sc = document.createElement('script');
  sc.src = 'https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1';
  document.head.appendChild(sc);
}
function webAttach(session) {
  if (!session) return;
  session.addMessageListener(CAST_NS, (ns, m) => { if (C.mode !== 'cast') return; try { C.gc.state = ''; onStatus(typeof m === 'string' ? JSON.parse(m) : m); } catch {} });
  const name = session.getCastDevice()?.friendlyName || 'TV';
  castTransport(name, (o) => session.sendMessage(CAST_NS, o).catch(() => {}), () => { try { cast.framework.CastContext.getInstance().endCurrentSession(true); } catch {} });
}
function gcWebPick() {
  C.gc.state = 'connecting'; drawSheet();
  cast.framework.CastContext.getInstance().requestSession().catch(() => { C.gc.state = ''; drawSheet(); });
}

const curT = () => { const s = C.st; if (!s) return 0; return s.state === 'playing' && !s.live ? Math.min(s.d || 1e9, s.t + (Date.now() - C.rx) / 1000) : s.t; };

// ---------------- Oynatmayı TV'ye yönlendirme ----------------
// ytplayer.js ve player.js, bağlıyken oynatmayı buraya devreder.
window.__catflixCast = {
  active: () => !!(C.relay && C.online),
  youtube(opts) {
    const item = { kind: 'yt', id: opts.id, title: opts.title || '', channel: opts.channel || '', start: Math.floor(opts.startAt || 0), series: !!opts.series,
      queue: (opts.queue || []).slice(0, 400).map((q) => ({ id: q.id, title: q.title || '' })) };
    C.progressCb = opts.onProgress || null;
    send({ c: 'play', item });
    toast(`TV'de oynatılıyor: ${item.title || 'video'}`, 'ok');
    setTimeout(() => opts.onClose?.(), 30); setTimeout(openSheet, 450);
    return { close() {} };
  },
  hls(opts) {
    const urls = [opts.src, ...(opts.alternates || [])].map((s) => s?.url).filter((u) => /^https?:/i.test(u || ''));
    if (!urls.length) return null; // yerel dosya vb. TV'ye gönderilemez → telefonda oynar
    send({ c: 'play', item: { kind: 'hls', url: urls[0], alts: urls.slice(1, 6), title: opts.title || '', channel: opts.subtitle || '', live: opts.live !== false } });
    toast(`TV'de açılıyor: ${opts.title || 'yayın'}`, 'ok');
    setTimeout(() => opts.onClose?.(), 30); setTimeout(openSheet, 450);
    return { close() {} };
  },
};

// ---------------- Android yerel köprü olayları ----------------
window.__cfTvNative = (ev) => {
  if (!ev) return;
  if (ev.ev === 'devices') { C.devices = ev.list || []; C.scanning = !!ev.scanning; }
  if (ev.ev === 'state') {
    C.nativeState = ev.state;
    C.nativeMsg = ev.msg || '';
    if (ev.state === 'paired') launchOnTv(ev.name || C.tvName, ev.ip || C.ip);
    if (ev.state === 'error') toast(ev.msg || 'TV ile bağlantı kurulamadı', 'err');
  }
  if (ev.ev === 'launched' && !ev.ok && ev.fallback === false) toast('TV\'de CATFLIX açılamadı', 'err');
  drawSheet();
};

async function launchOnTv(name, ip) {
  const code = (C.code && C.ip === ip) ? C.code : window.CFRelay.newCode();
  C.tvName = name || 'LG TV'; C.ip = ip;
  // Önce TV'de yüklü CATFLIX uygulaması denenir, yoksa TV'nin web tarayıcısında alıcı açılır
  try { native().launch(TV_APP_ID, JSON.stringify({ kod: code }), `${TV_URL}#kod=${code}`); } catch { return; }
  C.nativeState = 'launching'; drawSheet();
  const ok = await connectCode(code, { tvName: C.tvName, ip, wait: 45000 });
  C.nativeState = ok ? 'ready' : 'paired';
  drawSheet();
}

// ---------------- Arayüz ----------------
export function initCast(topbar) {
  topbarEl = topbar;
  topbar.addEventListener('click', (e) => { if (e.target.closest('[data-cast]')) { e.preventDefault(); openSheet(); } });
  window.addEventListener('hashchange', () => { closeSheet(); setTimeout(updateMini, 100); });
  // Önceki bağlantıyı sessizce sürdür (12 saat)
  try {
    const s = JSON.parse(localStorage.getItem(SAVE) || 'null');
    if (s?.code && Date.now() - s.at < 12 * 3600e3) connectCode(s.code, { tvName: s.tvName, ip: s.ip, silent: true });
  } catch {}
  setInterval(() => { if (C.online && C.st?.state === 'playing') { updateProgress(); updateMini(); } }, 1000);
  refresh();
}

function refresh() {
  document.body.classList.toggle('tv-connected', !!(C.relay && C.online));
  updateMini();
  drawSheet();
}

function updateMini() {
  const show = C.online && C.st && C.st.state !== 'idle' && !sheet && !document.querySelector('.player');
  if (!show) { mini?.remove(); mini = null; return; }
  if (!mini) {
    mini = document.createElement('div');
    mini.className = 'tvc-mini';
    mini.addEventListener('click', (e) => {
      if (e.target.closest('[data-pp]')) { send({ c: 'toggle' }); return; }
      openSheet();
    });
    document.body.appendChild(mini);
  }
  const s = C.st;
  const pct = !s.live && s.d ? Math.min(100, curT() / s.d * 100) : 0;
  mini.innerHTML = `<span class="tvc-mini-ic">${icon('cast')}</span>
    <div class="tvc-mini-t"><b>${esc(s.title || 'TV')}</b><small>${esc(C.tvName || 'TV')} · ${stateLabel(s)}</small></div>
    <button class="tvc-mini-pp" data-pp aria-label="Oynat/Duraklat">${icon(s.state === 'playing' ? 'pause' : 'play')}</button>
    <i style="width:${pct}%"></i>`;
}

const stateLabel = (s) => ({ playing: s.live ? 'Canlı oynatılıyor' : 'Oynatılıyor', paused: 'Duraklatıldı', loading: 'Yükleniyor…', ended: 'Bitti', error: 'Hata', idle: 'Hazır' }[s.state] || '');
const fmt = (x) => { x = Math.max(0, Math.floor(x || 0)); const h = Math.floor(x / 3600), m = Math.floor((x % 3600) / 60), s = x % 60; return (h ? `${h}:${String(m).padStart(2, '0')}` : m) + ':' + String(s).padStart(2, '0'); };

function openSheet() {
  if (sheet) return;
  sheet = document.createElement('div');
  sheet.className = 'tvc-back';
  sheet.innerHTML = '<div class="tvc-sheet" role="dialog" aria-label="TV\'ye Bağlan"></div>';
  document.body.appendChild(sheet);
  sheet.addEventListener('click', onSheetClick);
  sheet.addEventListener('input', onSheetInput);
  sheet.addEventListener('change', onSheetChange);
  document.addEventListener('keydown', escClose);
  updateMini();
  drawSheet();
  if (native() && !C.online && !C.devices.length) scan();
  if (!C.online && CAST_APP_ID) gcScan();
}
function closeSheet() { try { if (gnative() && C.gc.scanning) window.CatflixCast.stopDiscovery(); } catch {} sheet?.remove(); sheet = null; document.removeEventListener('keydown', escClose); updateMini(); }
const escClose = (e) => { if (e.key === 'Escape') closeSheet(); };

function scan() { try { C.scanning = true; native().discover(); drawSheet(); } catch { C.scanning = false; } }

function drawSheet() {
  if (!sheet) return;
  const box = sheet.querySelector('.tvc-sheet');
  if (box.querySelector('[data-seek]')?._drag || box.querySelector('[data-vol]:active')) return; // kullanıcı sürüklerken bozma
  const keep = { code: box.querySelector('[data-code]')?.value || '', ip: box.querySelector('[data-ip]')?.value || '', focus: document.activeElement?.dataset && (document.activeElement.hasAttribute('data-code') ? 'code' : document.activeElement.hasAttribute('data-ip') ? 'ip' : '') };
  const head = `<div class="tvc-head"><span class="tvc-ic">${icon('cast')}</span><b>${C.online ? esc(C.tvName || 'TV') + ' bağlı' : 'TV\'ye Bağlan'}</b><button class="tvc-x" data-close aria-label="Kapat">${icon('close')}</button></div>`;
  box.innerHTML = head + (C.online ? remoteHTML() : connectHTML());
  const ci = box.querySelector('[data-code]'), ii = box.querySelector('[data-ip]');
  if (ci) ci.value = keep.code;
  if (ii) ii.value = keep.ip;
  if (keep.focus === 'code') ci?.focus(); else if (keep.focus === 'ip') ii?.focus();
}

function connectHTML() {
  const n = native();
  const waiting = C.relay && !C.online;
  const nst = C.nativeState;
  const nMsg = { connecting: 'TV\'ye bağlanılıyor…', prompt: 'TV ekranında çıkan soruda <b>İzin ver / Kabul et</b>\'i seç.', paired: 'Eşleşildi. TV\'de CATFLIX açılıyor…', launching: 'TV\'de CATFLIX açılıyor, birkaç saniye sürebilir…' }[nst] || '';
  return `
    ${gcastHTML()}
    ${n ? `<section class="tvc-sec"><h4>Aynı Wi-Fi'deki LG TV'ler</h4>
      ${nMsg ? `<p class="tvc-status">${nMsg}</p>` : ''}
      <div class="tvc-devs">${C.devices.length ? C.devices.map((d) => `<button class="tvc-dev" data-dev="${esc(d.ip)}" data-name="${esc(d.name || 'LG TV')}">${icon('tv')}<span><b>${esc(d.name || 'LG TV')}</b><small>${esc(d.model || '')} ${esc(d.ip)}</small></span></button>`).join('')
        : `<p class="tvc-note">${C.scanning ? 'Aranıyor… TV açık ve telefonla aynı Wi-Fi ağında olmalı.' : 'TV bulunamadı. TV\'nin açık ve aynı Wi-Fi ağında olduğundan emin ol.'}</p>`}</div>
      <div class="tvc-row"><button class="btn btn-ghost btn-sm" data-scan>${icon('refresh')} ${C.scanning ? 'Aranıyor…' : 'Yeniden ara'}</button>
        <input class="input tvc-ip" data-ip inputmode="decimal" placeholder="TV IP (192.168.1.20)"><button class="btn btn-ghost btn-sm" data-ipgo>Bağlan</button></div>
      <p class="tvc-note">LG TV'de <b>Ayarlar → Genel → Cihazlar → Harici cihazlar → TV'yi mobil cihazla açma / LG Connect Apps</b> açık olmalı. İlk bağlantıda TV'de izin sorusu çıkar.</p>
    </section>` : ''}
    <section class="tvc-sec"><h4>${n ? 'ya da TV kodu ile bağlan' : 'TV kodu ile bağlan'}</h4>
      <ol class="tvc-steps">
        <li><b>Android TV kutusu</b> (Tivibu, Mi Box, Google TV): kutuda <b>CATFLIX</b> uygulamasını aç.<br><b>LG TV</b>: <b>Web Tarayıcı</b>'da şu adrese git:<br><code class="tvc-url">${esc(TV_URL.replace(/^https:\/\//, ''))}</code>${!n ? '<br><small>CATFLIX TV uygulaması yüklüyse onu aç.</small>' : ''}</li>
        <li>TV ekranında çıkan <b>6 haneli kodu</b> buraya gir:</li>
      </ol>
      <div class="tvc-row"><input class="input tvc-code" data-code inputmode="numeric" maxlength="6" placeholder="••••••" autocomplete="off">
        <button class="btn btn-red" data-codego ${waiting ? 'disabled' : ''}>${waiting ? 'Bağlanıyor…' : 'Bağlan'}</button></div>
    </section>
    ${isIOS ? `<section class="tvc-sec"><h4>iPhone'da tarama neden yok?</h4><p class="tvc-note">iPhone'daki tarayıcılar güvenlik gereği yerel ağdaki cihazları tarayamaz; bu yüzden kod kullanılır. TV'n AirPlay 2 destekliyorsa (LG 2019 ve sonrası) Denetim Merkezi → <b>Ekran Yansıtma</b> ile de görüntüyü aktarabilirsin.</p></section>` : ''}
    <details class="tvc-sec tvc-more"><summary>TV'ye CATFLIX kurulumu</summary>
      <p class="tvc-note"><b>Kurulumsuz (önerilen):</b> TV'nin Web Tarayıcısı'nda yukarıdaki adresi açıp yer imlerine ekle.${n ? ' Android uygulaması bağlanınca adresi TV\'de kendisi açar.' : ''}</p>
      <p class="tvc-note"><b>Android TV kutusu (Tivibu vb.):</b> Play Store'dan <b>Downloader</b> uygulamasını kur, bilinmeyen kaynaklara izin ver ve <code class="tvc-url">duygusalbilal-cyber.github.io/CATFLIX/apk</code> adresini yaz. CATFLIX kutunun ana ekranında görünür; açınca kod çıkar.</p>
      <p class="tvc-note"><b>LG uygulaması olarak:</b> CATFLIX webOS uygulama paketi (.ipk) LG'nin Geliştirici Modu ile kurulabilir. LG İçerik Mağazası'nda yayın LG'nin onayına bağlıdır, CATFLIX şu an mağazada değil.
      <a class="link" href="https://github.com/duygusalbilal-cyber/CATFLIX/blob/main/docs/LG-TV.md" target="_blank" rel="noopener">Kurulum adımları ve indirme</a></p>
    </details>`;
}

function gcastHTML() {
  const g = gnative(), st = C.gc.state;
  const head = '<h4>Google Cast · Tivibu, Chromecast, Google TV</h4>';
  if (!CAST_APP_ID) return `<section class="tvc-sec"><h4>Tivibu / Android TV kutusu</h4><p class="tvc-note">Kutuda <b>Downloader</b> uygulamasını aç → sol menüden <b>Browser</b> → <code class="tvc-url">duygusalbilal-cyber.github.io/CATFLIX/tv.html</code> adresine git → ekrandaki kodu aşağıya gir. Kurulum ve ücret gerekmez.</p></section>`;
  const status = st === 'connecting' ? '<p class="tvc-status">Cihaza bağlanılıyor…</p>' : st === 'waiting' ? '<p class="tvc-status">TV\'de CATFLIX açılıyor, birkaç saniye sürebilir…</p>' : '';
  if (g) {
    const list = C.gc.devices.length ? C.gc.devices.map((d) => `<button class="tvc-dev" data-gc="${esc(d.id)}">${icon('cast')}<span><b>${esc(d.name)}</b><small>${esc(d.desc || 'Google Cast')}</small></span></button>`).join('')
      : `<p class="tvc-note">${C.gc.scanning ? 'Aranıyor… Cihaz açık ve telefonla aynı Wi-Fi ağında olmalı.' : 'Google Cast cihazı bulunamadı. Cihazın açık ve aynı Wi-Fi ağında olduğundan emin ol.'}</p>`;
    return `<section class="tvc-sec">${head}${status}<div class="tvc-devs">${list}</div>
      <div class="tvc-row"><button class="btn btn-ghost btn-sm" data-gcscan>${icon('refresh')} ${C.gc.scanning ? 'Aranıyor…' : 'Yeniden ara'}</button></div></section>`;
  }
  if (C.gc.web) return `<section class="tvc-sec">${head}${status}<div class="tvc-row"><button class="btn btn-red" data-gcweb>${icon('cast')} Cihaz seç</button></div><p class="tvc-note">Chrome, aynı Wi-Fi'deki Google Cast cihazlarını listeler.</p></section>`;
  if (isIOS) return `<section class="tvc-sec">${head}<p class="tvc-note">iPhone'daki tarayıcılar Google Cast'e izin vermez. Android telefondaki CATFLIX uygulamasıyla ya da aşağıdaki <b>TV kodu</b> ile bağlanabilirsin.</p></section>`;
  if (!isChrome && !native()) return `<section class="tvc-sec">${head}<p class="tvc-note">Google Cast için CATFLIX Android uygulamasını ya da Chrome'u kullan.</p></section>`;
  return `<section class="tvc-sec">${head}<p class="tvc-note">Google Cast yükleniyor…</p></section>`;
}

function remoteHTML() {
  const s = C.st || {};
  const n = native();
  const idle = !s.state || s.state === 'idle';
  const t = curT();
  return `
    <div class="tvc-now">
      ${idle ? `<p class="tvc-note" style="margin:0">TV hazır. Telefonda bir film, dizi ya da canlı kanal seç; TV'de oynatılır.</p>`
        : `<b class="tvc-title">${esc(s.title || '')}</b><small>${esc(s.channel || '')}${s.channel ? ' · ' : ''}${stateLabel(s)}</small>
           ${s.err ? `<p class="tvc-err">${esc(s.err)}</p>` : ''}
           ${s.live ? '<div class="tvc-live"><span class="live-dot"></span> CANLI</div>'
             : `<div class="tvc-seek"><span data-ct>${fmt(t)}</span><input type="range" min="0" max="${Math.max(1, Math.floor(s.d || 0))}" value="${Math.floor(t)}" data-seek aria-label="İlerleme"><span>${fmt(s.d)}</span></div>`}`}
    </div>
    ${idle ? '' : `<div class="tvc-ctrl">
      <button data-cmd="prev" ${s.hasPrev ? '' : 'disabled'} aria-label="Önceki">${icon('chevL')}</button>
      <button data-cmd="back10" ${s.live ? 'disabled' : ''} aria-label="10 sn geri">${icon('rew')}</button>
      <button class="tvc-pp" data-cmd="toggle" aria-label="Oynat/Duraklat">${icon(s.state === 'playing' ? 'pause' : 'play')}</button>
      <button data-cmd="fwd10" ${s.live ? 'disabled' : ''} aria-label="10 sn ileri">${icon('fwd')}</button>
      <button data-cmd="next" ${s.hasNext ? '' : 'disabled'} aria-label="Sonraki">${icon('chevR')}</button>
    </div>`}
    <div class="tvc-vol">
      <button data-cmd="mute" aria-label="Sesi kapat/aç">${icon(s.muted ? 'mute' : 'volume')}</button>
      <input type="range" min="0" max="100" value="${s.vol ?? 100}" data-vol aria-label="Oynatıcı sesi">
      ${n && C.mode !== 'cast' ? `<button data-tv="volumeDown" aria-label="TV sesi azalt">TV −</button><button data-tv="volumeUp" aria-label="TV sesi artır">TV +</button>` : ''}
    </div>
    ${n && C.mode !== 'cast' ? `<div class="tvc-pad">
      <span></span><button data-key="UP" aria-label="Yukarı">${icon('up')}</button><span></span>
      <button data-key="LEFT" aria-label="Sol">${icon('chevL')}</button><button class="tvc-ok" data-key="ENTER">OK</button><button data-key="RIGHT" aria-label="Sağ">${icon('chevR')}</button>
      <button data-key="BACK" aria-label="Geri">${icon('back')}</button><button data-key="DOWN" aria-label="Aşağı">${icon('down')}</button><button data-key="HOME" aria-label="Ana ekran">${icon('home')}</button>
    </div>` : ''}
    <div class="tvc-foot">
      ${idle ? '' : `<button class="btn btn-ghost btn-sm" data-cmd="stop">${icon('close')} Oynatmayı durdur</button>`}
      ${n && C.mode !== 'cast' ? `<button class="btn btn-ghost btn-sm" data-tv="turnOff">${icon('logout')} TV'yi kapat</button>` : ''}
      <button class="btn btn-ghost btn-sm" data-disc>Bağlantıyı kes</button>
    </div>`;
}

function updateProgress() {
  if (!sheet || !C.st) return;
  const r = sheet.querySelector('[data-seek]'), ct = sheet.querySelector('[data-ct]');
  if (r && !r._drag) r.value = Math.floor(curT());
  if (ct && !(r && r._drag)) ct.textContent = fmt(curT());
}

function onSheetClick(e) {
  const t = e.target;
  if (t === sheet || t.closest('[data-close]')) return closeSheet();
  if (t.closest('[data-scan]')) return scan();
  if (t.closest('[data-gcscan]')) return gcScan();
  if (t.closest('[data-gcweb]')) return gcWebPick();
  const gcd = t.closest('[data-gc]');
  if (gcd) { C.gc.state = 'connecting'; drawSheet(); try { window.CatflixCast.connect(gcd.dataset.gc); } catch {} return; }
  const dev = t.closest('[data-dev]');
  if (dev) { C.tvName = dev.dataset.name; C.ip = dev.dataset.dev; C.nativeState = 'connecting'; drawSheet(); try { native().connect(dev.dataset.dev, dev.dataset.name); } catch {} return; }
  if (t.closest('[data-ipgo]')) {
    const ip = sheet.querySelector('[data-ip]').value.trim();
    if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) return toast('Geçerli bir IP adresi gir (örn. 192.168.1.20)', 'err');
    C.tvName = 'LG TV'; C.ip = ip; C.nativeState = 'connecting'; drawSheet();
    try { native().connect(ip, 'LG TV'); } catch {}
    return;
  }
  if (t.closest('[data-codego]')) {
    const code = (sheet.querySelector('[data-code]').value || '').replace(/\D/g, '');
    if (code.length !== 6) return toast('TV ekranındaki 6 haneli kodu gir', 'err');
    connectCode(code, { tvName: 'LG TV' }).then(drawSheet);
    drawSheet();
    return;
  }
  if (t.closest('[data-disc]')) return disconnect(false);
  const cmd = t.closest('[data-cmd]')?.dataset.cmd;
  if (cmd) {
    if (cmd === 'back10') send({ c: 'seekRel', d: -10 });
    else if (cmd === 'fwd10') send({ c: 'seekRel', d: 10 });
    else if (cmd === 'mute') send({ c: 'mute', m: !C.st?.muted });
    else send({ c: cmd });
    return;
  }
  const tv = t.closest('[data-tv]')?.dataset.tv;
  if (tv) { try { native().command(tv); } catch {} if (tv === 'turnOff') disconnect(false); return; }
  const key = t.closest('[data-key]')?.dataset.key;
  if (key) { try { native().button(key); } catch {} }
}
function onSheetInput(e) {
  if (e.target.matches('[data-seek]')) { e.target._drag = true; const ct = sheet.querySelector('[data-ct]'); if (ct) ct.textContent = fmt(+e.target.value); }
  if (e.target.matches('[data-code]')) { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6); if (e.target.value.length === 6) sheet.querySelector('[data-codego]')?.focus(); }
}
function onSheetChange(e) {
  if (e.target.matches('[data-seek]')) { e.target._drag = false; send({ c: 'seek', t: +e.target.value }); if (C.st) { C.st.t = +e.target.value; C.rx = Date.now(); } }
  if (e.target.matches('[data-vol]')) send({ c: 'vol', v: +e.target.value });
}
