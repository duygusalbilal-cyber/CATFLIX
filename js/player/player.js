import { catBrand } from './catdeck.js';
// CATFLIX Oynatıcı — HLS (hls.js / Safari yerel HLS), MP4/WebM; film ve canlı TV için ayrı arayüz.
// Kalite menüsü yalnızca kaynakta GERÇEKTEN bulunan çözünürlükleri gösterir.
import { esc, icon, html, fmtTime, langName, toast, isMobile } from '../core/utils.js';
import { Enhancer, SVG_OK, GL_OK, IS_SAFARI } from './enhance.js';
import { logError } from '../core/library.js';

const HLS_URL = new URL('../vendor/hls.min.js', import.meta.url).href; // yerel kopya (CDN'e bağımlı değil)
let hlsLoading;
export function loadHls() {
  if (window.Hls) return Promise.resolve(window.Hls);
  hlsLoading ||= new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = HLS_URL; s.async = true;
    s.onload = () => res(window.Hls); s.onerror = () => { hlsLoading = null; rej(new Error('HLS kütüphanesi yüklenemedi')); };
    document.head.appendChild(s);
  });
  return hlsLoading;
}
const isHlsUrl = (url, fmt) => fmt === 'hls' || /\.m3u8?($|\?)/i.test(url) || /\/(hls|live|playlist)\b/i.test(url) && !/\.(mp4|webm|mkv|ogv|mov)($|\?)/i.test(url);

export function srtToVtt(text) {
  return 'WEBVTT\n\n' + text.replace(/\r/g, '').replace(/^\d+\n(?=\d\d:\d\d)/gm, '').replace(/(\d\d:\d\d:\d\d),(\d\d\d)/g, '$1.$2').trim() + '\n';
}
async function subtitleUrl(sub) {
  if (sub.blob) return sub.blob;
  const t = await fetch(sub.url).then((r) => r.text());
  return URL.createObjectURL(new Blob([/^WEBVTT/.test(t) ? t : srtToVtt(t)], { type: 'text/vtt' }));
}

export const qualityLabel = (h) => {
  if (!h) return 'Kaynak';
  if (h >= 4320) return '4320p · 8K Ultra HD';
  if (h >= 2160) return '2160p · 4K Ultra HD';
  if (h >= 1440) return '1440p · 2K';
  if (h >= 1080) return '1080p · Full HD';
  if (h >= 720) return '720p · HD';
  return `${h}p`;
};
const shortQ = (h) => (h >= 4320 ? '8K' : h >= 2160 ? '4K' : h >= 1440 ? '2K' : h >= 1080 ? '1080p' : h ? `${h}p` : '');
const PREF_Q = 'catflix.quality';
const SUB_STYLE = 'catflix.subStyle';

/**
 * openPlayer({
 *   src: {url, format, subtitles:[{lang,label,url}], audio:[]}, alternates:[{url,label,format}],
 *   title, subtitle, live: true|false|'auto', prefs, startAt,
 *   episodes:[{season,episode,title,available}], current, onEpisode(s,e), onNext(), nextLabel, onPrev(),
 *   onProgress(t,d), onClose(), onBadSource(reason), epg: () => ({now, next})
 * })
 */
import { attachExtras, sleepAtEnd } from './party.js';
export function openPlayer(opts) {
  // TV'ye bağlıysa internet yayınları TV'de açılır (yerel dosyalar telefonda oynar)
  if (!opts.noCast && window.__catflixCast?.active()) { const r = window.__catflixCast.hls(opts); if (r) return r; }
  const { title = '', prefs = {} } = opts;
  let live = opts.live === true;
  const sources = [opts.src, ...(opts.alternates || [])].filter((s) => s?.url);
  let srcIdx = 0;
  const root = html(`<div class="player ${live ? 'is-live' : 'is-vod'}" tabindex="-1">
    <div class="p-stage"><video playsinline webkit-playsinline preload="auto"></video></div>
    <div class="p-spinner"></div>
    <div class="ui">
      <div class="p-top">
        <button class="pc icon-btn" data-close aria-label="Geri">${icon('back')}</button>
        ${catBrand}
      <div class="p-title"><b>${esc(title)}</b><small><span class="live-badge live-only"><span class="live-dot"></span> CANLI</span> <span data-sub>${esc(opts.subtitle || '')}</span></small></div>
        <span class="p-qbadge hidden" data-qbadge title="Şu anki görüntü kalitesi"></span>
        <button class="pc icon-btn" data-gear2 aria-label="Ayarlar">${icon('gear')}</button>
      </div>
      <div class="p-epg hidden" data-epg></div>
      <div class="p-center">
        <button class="vod-only" data-rw aria-label="10 sn geri">${icon('back10')}</button>
        <button class="big" data-pp aria-label="Oynat/Duraklat">${icon('play')}</button>
        <button class="vod-only" data-ff aria-label="10 sn ileri">${icon('fwd10')}</button>
      </div>
      <div class="p-bottom">
        <div class="p-seek vod-only" data-seek><div class="rail"><div class="buf"></div><div class="cur"></div><div class="knob"></div></div><div class="tip">0:00</div></div>
        <div class="p-controls">
          <button class="pc" data-pp2 aria-label="Oynat/Duraklat">${icon('play')}</button>
          <button class="pc desk-only vod-only" data-rw2 aria-label="10 sn geri">${icon('back10')}</button><button class="pc desk-only vod-only" data-ff2 aria-label="10 sn ileri">${icon('fwd10')}</button>
          <div class="p-vol"><button class="pc" data-mute aria-label="Ses">${icon('volume')}</button><input type="range" min="0" max="1" step="0.05" value="1" aria-label="Ses seviyesi"></div>
          <span class="p-time" data-time><span class="live-only live-badge"><span class="live-dot"></span> CANLI</span><span class="vod-only" data-tt>0:00 / 0:00</span></span>
          <span class="p-spacer"></span>
          ${opts.onPrev ? `<button class="pc live-only" data-prev aria-label="Önceki kanal">${icon('chevL')}</button>` : ''}
          ${opts.onNext ? `<button class="pc" data-next aria-label="Sonraki" title="Sonraki (N)">${icon('next')}</button>` : ''}
          ${opts.episodes?.length ? `<button class="pc" data-eps aria-label="Liste" title="Liste">${icon('episodes')}</button>` : ''}
          <button class="pc" data-lang aria-label="Altyazı ve ses" title="Altyazı ve ses (C)">${icon('sub')}</button>
          <button class="pc" data-gear aria-label="Ayarlar" title="Ayarlar">${icon('gear')}</button>
          ${document.pictureInPictureEnabled ? `<button class="pc desk-only" data-pip aria-label="Resim içinde resim">${icon('pip')}</button>` : ''}
          <button class="pc" data-fs aria-label="Tam ekran" title="Tam ekran (F)">${icon('full')}</button>
        </div>
      </div>
    </div>
    <button class="p-compare hidden" data-compare>Basılı tut: orijinal görüntü</button>
  </div>`);
  document.body.appendChild(root);
  document.body.style.overflow = 'hidden';
  const v = root.querySelector('video');
  const $ = (s) => root.querySelector(s);
  let hls = null, menu = null, idleT, destroyed = false, nextBox = null, nextT, stallT, startT, blackT, retryCors = false;
  let subTracks = [], curSub = -1, manualLevel = null;
  const enh = new Enhancer(v, root.querySelector('.p-stage'), (m) => toast(m));
  enh.apply();
  applySubStyle();

  const setLive = (on) => { live = on; root.classList.toggle('is-live', on); root.classList.toggle('is-vod', !on); };

  // ---------- Hata ve uyarı ----------
  const clearMsg = () => root.querySelector('.p-msg')?.remove();
  const showMsg = (t, d, actions = []) => {
    clearMsg();
    const el = html(`<div class="p-msg"><h3>${esc(t)}</h3><p>${esc(d)}</p><div class="filters" style="justify-content:center"></div></div>`);
    const f = el.querySelector('.filters');
    [...actions, { label: 'Kapat', fn: close }].forEach((a) => { const b = html(`<button class="btn ${a.primary ? 'btn-red' : 'btn-outline'} btn-sm">${esc(a.label)}</button>`); b.onclick = a.fn; f.appendChild(b); });
    root.appendChild(el);
    $('.p-spinner').classList.add('hidden');
  };
  function fail(reason, detail) {
    clearTimers();
    logError('player', `${title}: ${reason}`, sources[srcIdx]?.url);
    if (srcIdx < sources.length - 1) {
      srcIdx++;
      toast(`Yayın açılamadı, yedek kaynağa geçiliyor (${srcIdx + 1}/${sources.length})`);
      load();
      return;
    }
    opts.onBadSource?.(reason);
    const acts = [];
    if (sources.length > 1) acts.push({ label: 'Tekrar dene', primary: true, fn: () => { srcIdx = 0; load(); } });
    else acts.push({ label: 'Tekrar dene', primary: true, fn: () => load() });
    if (opts.onNext) acts.push({ label: live ? 'Sonraki kanal' : 'Sonraki', fn: () => opts.onNext() });
    showMsg(reason, detail, acts);
  }
  const clearTimers = () => { clearTimeout(stallT); clearTimeout(startT); clearTimeout(blackT); };

  // ---------- Kaynak yükleme ----------
  async function load() {
    clearMsg(); clearTimers();
    $('.p-spinner').classList.remove('hidden');
    hls?.destroy(); hls = null; manualLevel = null;
    const src = sources[srcIdx];
    if (!src?.url) return fail('Yayın kaynağı yok', 'Bu içerik için oynatılabilir bir kaynak tanımlanmamış.');
    if (location.protocol === 'https:' && src.url.startsWith('http://')) {
      if (sources.slice(srcIdx + 1).some((s) => s.url.startsWith('https://'))) { srcIdx++; return load(); }
      return fail('Güvenli olmayan bağlantı', 'Bu yayın yalnızca şifrelenmemiş (http) bağlantıyla sunuluyor; tarayıcılar güvenli sayfalarda bunu engeller.');
    }
    // Başlangıç zaman aşımı: 25 sn içinde görüntü gelmezse hata/yedek kaynak
    startT = setTimeout(() => { if (v.readyState < 3) fail('Yayın yanıt vermiyor', 'Kaynak şu anda çevrimdışı olabilir ya da yayıncı bulunduğun bölgeden erişime izin vermiyor olabilir.'); }, 25000);
    const startAt = opts.startAt && !live ? opts.startAt : 0;
    if (isHlsUrl(src.url, src.format || 'auto')) {
      let H = null;
      try { H = await loadHls(); } catch {}
      if (H && H.isSupported() && !(IS_SAFARI && v.canPlayType('application/vnd.apple.mpegurl') && !window.ManagedMediaSource && !window.MediaSource)) {
        hls = new H({ enableWorker: true, lowLatencyMode: false, backBufferLength: 60, capLevelToPlayerSize: false, startPosition: startAt || -1, maxBufferLength: 30, fragLoadingMaxRetry: 4, manifestLoadingMaxRetry: 2 });
        hls.loadSource(src.url);
        hls.attachMedia(v);
        hls.on(H.Events.MANIFEST_PARSED, () => { if (live !== true && opts.live === 'auto') setLive(!!hls.levels[0]?.details?.live); pickPreferredLevel(); applyPrefs(); play(); });
        hls.on(H.Events.LEVEL_LOADED, (_, d) => { if (opts.live === 'auto') setLive(!!d.details.live); });
        hls.on(H.Events.LEVEL_SWITCHED, updateQBadge);
        hls.on(H.Events.SUBTITLE_TRACKS_UPDATED, buildSubs);
        let mediaRecover = 0;
        hls.on(H.Events.ERROR, (_, data) => {
          if (!data.fatal) return;
          if (data.type === H.ErrorTypes.MEDIA_ERROR && mediaRecover++ < 2) { hls.recoverMediaError(); return; }
          if (data.type === H.ErrorTypes.NETWORK_ERROR && !/manifest/i.test(data.details) && mediaRecover++ < 2) { hls.startLoad(); return; }
          const reason = /manifest/i.test(data.details) ? 'Yayına ulaşılamadı' : data.type === H.ErrorTypes.MEDIA_ERROR ? 'Video biçimi desteklenmiyor' : 'Yayın kesildi';
          const detail = /manifest/i.test(data.details) ? 'Kaynak çevrimdışı, bölgesel olarak kısıtlı ya da tarayıcı erişimine (CORS) kapalı olabilir.' : data.type === H.ErrorTypes.MEDIA_ERROR ? 'Bu yayının görüntü/ses kodeği bu cihazda çözülemiyor.' : 'Ağ bağlantısı koptu ya da kaynak yanıt vermiyor.';
          fail(reason, detail);
        });
        return;
      }
      if (!v.canPlayType('application/vnd.apple.mpegurl')) return fail('Desteklenmeyen biçim', 'Bu tarayıcı HLS yayınlarını oynatamıyor.');
    }
    // Yerel oynatma (MP4/WebM veya Safari'nin yerel HLS'i)
    if (src.cors && !retryCors) v.crossOrigin = 'anonymous'; else v.removeAttribute('crossorigin');
    v.src = src.url;
    v.addEventListener('loadedmetadata', () => {
      if (opts.live === 'auto') setLive(!isFinite(v.duration));
      if (!live && isFinite(v.duration) && v.duration > 0 && v.duration < 60 && !src.short) { fail('Hatalı kaynak', 'Bu video 1 dakikadan kısa görünüyor; kaynak bozuk ya da eksik olabilir.'); return; }
      applyPrefs(); if (startAt && startAt < v.duration - 10) v.currentTime = startAt; play();
    }, { once: true });
    v.load();
  }
  v.addEventListener('error', () => {
    if (hls || destroyed || !v.error) return;
    if (v.crossOrigin && !retryCors) { retryCors = true; const t = v.currentTime; opts.startAt = t || opts.startAt; load(); return; } // CORS yoksa izinsiz yeniden dene
    const c = v.error.code;
    fail(c === 4 ? 'Video oynatılamadı' : 'Bağlantı hatası', c === 4 ? 'Video biçimi desteklenmiyor ya da kaynağa erişilemiyor.' : 'Kaynak yüklenirken hata oluştu. Bağlantını kontrol et.');
  });

  // ---------- Kalite ----------
  const levels = () => {
    if (!hls?.levels?.length) return [];
    const by = new Map();
    hls.levels.forEach((l, i) => { const h = l.height || 0; const cur = by.get(h); if (!cur || l.bitrate > hls.levels[cur].bitrate) by.set(h, i); });
    return [...by.entries()].sort((a, b) => b[0] - a[0]).map(([h, i]) => ({ h, i, br: hls.levels[i].bitrate }));
  };
  function pickPreferredLevel() {
    const pref = localStorage.getItem(PREF_Q) || prefs.quality || 'auto';
    if (pref === 'auto' || !hls) return;
    const lv = levels(); const want = +pref;
    const best = lv.find((l) => l.h <= want) || lv[lv.length - 1];
    if (best) { manualLevel = best.i; hls.currentLevel = best.i; hls.loadLevel = best.i; }
  }
  function setQuality(i) {
    if (!hls) return;
    if (i < 0) { manualLevel = null; hls.currentLevel = -1; hls.nextLevel = -1; localStorage.setItem(PREF_Q, 'auto'); toast('Kalite: Otomatik (bağlantı hızına göre)'); }
    else {
      manualLevel = i;
      hls.nextLevel = i; // akıcı geçiş: oynatma konumu korunur, mevcut tampon bitince yeni kaliteye geçer
      localStorage.setItem(PREF_Q, String(hls.levels[i].height || 'auto'));
      toast(`Kalite: ${qualityLabel(hls.levels[i].height)}`);
    }
    updateQBadge();
  }
  function updateQBadge() {
    const h = v.videoHeight || (hls && hls.levels[hls.currentLevel]?.height) || 0;
    const b = $('[data-qbadge]');
    if (!h) { b.classList.add('hidden'); return; }
    b.textContent = shortQ(h) + (hls && manualLevel === null ? ' · Oto' : '');
    b.classList.remove('hidden');
  }
  v.addEventListener('resize', updateQBadge);

  // ---------- Altyazı / ses ----------
  async function addExternalSubs() {
    for (const s of sources[0]?.subtitles || []) {
      try {
        const t = document.createElement('track');
        t.kind = 'subtitles'; t.label = s.label || langName(s.lang); t.srclang = s.lang || 'und';
        t.src = await subtitleUrl(s); v.appendChild(t);
      } catch (e) { logError('subtitle', e.message, s.url); }
    }
  }
  function buildSubs() {
    subTracks = [];
    if (hls?.subtitleTracks?.length) hls.subtitleTracks.forEach((t, i) => subTracks.push({ lang: t.lang, label: t.name || langName(t.lang), hlsIdx: i }));
    [...v.textTracks].forEach((t, i) => { if (t.kind === 'subtitles' || t.kind === 'captions') subTracks.push({ lang: t.language, label: t.label || langName(t.language), nativeIdx: i }); });
    const seen = new Set();
    subTracks = subTracks.filter((t) => { const k = t.label + t.lang; if (seen.has(k)) return false; seen.add(k); return true; });
  }
  function setSub(i) {
    curSub = i;
    [...v.textTracks].forEach((t) => (t.mode = 'disabled'));
    if (hls) hls.subtitleTrack = -1;
    const t = subTracks[i]; if (!t) return;
    if (t.hlsIdx !== undefined) { hls.subtitleTrack = t.hlsIdx; hls.subtitleDisplay = true; }
    else if (t.nativeIdx !== undefined) v.textTracks[t.nativeIdx].mode = 'showing';
  }
  const audioTracks = () => {
    if (hls?.audioTracks?.length) return hls.audioTracks.map((t, i) => ({ lang: t.lang, label: t.name || langName(t.lang), idx: i, on: hls.audioTrack === i, br: t.bitrate || t.attrs?.BANDWIDTH }));
    if (v.audioTracks?.length) return [...v.audioTracks].map((t, i) => ({ lang: t.language, label: t.label || langName(t.language), idx: i, on: t.enabled }));
    return [];
  };
  function setAudio(i) {
    if (hls?.audioTracks?.length) hls.audioTrack = i;
    else if (v.audioTracks?.length) [...v.audioTracks].forEach((t, j) => (t.enabled = j === i));
  }
  function applyPrefs() {
    buildSubs();
    const at = audioTracks();
    const ai = at.findIndex((t) => t.lang?.startsWith(prefs.audio || 'tr'));
    if (ai >= 0 && at.length > 1) setAudio(at[ai].idx);
    const si = subTracks.findIndex((t) => t.lang?.startsWith(prefs.subtitle || 'tr'));
    if (prefs.subtitle !== 'off' && si >= 0) setSub(si);
    updateQBadge();
  }
  function applySubStyle() {
    const s = { size: 'normal', bg: 'semi', color: '#ffffff', ...JSON.parse(localStorage.getItem(SUB_STYLE) || '{}') };
    const size = { small: '0.8', normal: '1', large: '1.3', xl: '1.6' }[s.size];
    const bg = { none: 'transparent', semi: 'rgba(0,0,0,.55)', solid: '#000' }[s.bg];
    root.style.setProperty('--cue-scale', size); root.style.setProperty('--cue-bg', bg); root.style.setProperty('--cue-color', s.color);
    return s;
  }
  const play = () => v.play().catch(() => { root.classList.remove('idle'); setPP(); });

  // ---------- Kontroller ----------
  const setPP = () => { const ic = icon(v.paused ? 'play' : 'pause'); $('[data-pp]').innerHTML = ic; $('[data-pp2]').innerHTML = ic; };
  const toggle = () => (v.paused ? play() : v.pause());
  const seekBy = (s) => { if (live || !isFinite(v.duration)) return; v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + s)); flash(s); };
  const flash = (s) => { const f = html(`<div class="p-flash ${s < 0 ? 'l' : 'r'}">${s < 0 ? '−' : '+'}${Math.abs(s)} sn</div>`); root.appendChild(f); setTimeout(() => f.remove(), 650); };
  const setVol = (x) => { v.volume = Math.max(0, Math.min(1, x)); v.muted = v.volume === 0; volUI(); localStorage.setItem('catflix.vol', v.volume); };
  const volUI = () => { $('[data-mute]').innerHTML = icon(v.muted || v.volume === 0 ? 'mute' : 'volume'); $('.p-vol input').value = v.muted ? 0 : v.volume; };
  v.volume = +(localStorage.getItem('catflix.vol') ?? 1);
  const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
  const toggleFS = async () => {
    try {
      if (fsEl()) await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      else if (root.requestFullscreen) { await root.requestFullscreen({ navigationUI: 'hide' }); try { await screen.orientation?.lock?.('landscape'); } catch {} }
      else if (root.webkitRequestFullscreen) root.webkitRequestFullscreen();
      else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen(); // iPhone Safari: sistem oynatıcısı yatay tam ekran
    } catch {}
  };
  const fsUI = () => { $('[data-fs]').innerHTML = icon(fsEl() ? 'exitFull' : 'full'); };
  document.addEventListener('fullscreenchange', fsUI);
  document.addEventListener('webkitfullscreenchange', fsUI);

  $('[data-pp]').onclick = $('[data-pp2]').onclick = toggle;
  root.querySelectorAll('[data-rw],[data-rw2]').forEach((b) => (b.onclick = () => seekBy(-10)));
  root.querySelectorAll('[data-ff],[data-ff2]').forEach((b) => (b.onclick = () => seekBy(10)));
  $('[data-mute]').onclick = () => { v.muted = !v.muted; if (!v.muted && v.volume === 0) v.volume = 0.5; volUI(); };
  $('.p-vol input').oninput = (e) => setVol(+e.target.value);
  $('[data-fs]').onclick = toggleFS;
  $('[data-close]').onclick = close;
  $('[data-pip]')?.addEventListener('click', () => (document.pictureInPictureElement ? document.exitPictureInPicture() : v.requestPictureInPicture()).catch(() => {}));
  $('[data-next]')?.addEventListener('click', () => opts.onNext?.());
  $('[data-prev]')?.addEventListener('click', () => opts.onPrev?.());

  // Karşılaştırma: basılı tutunca orijinal görüntü
  const cmp = $('[data-compare]');
  const cmpOn = (e) => { e.preventDefault(); enh.setCompare(true); cmp.textContent = 'Orijinal görüntü'; };
  const cmpOff = () => { enh.setCompare(false); cmp.textContent = 'Basılı tut: orijinal görüntü'; };
  cmp.addEventListener('pointerdown', cmpOn); ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => cmp.addEventListener(ev, cmpOff));
  const cmpVis = () => cmp.classList.toggle('hidden', !enh.s.on);
  cmpVis();

  // Zaman çubuğu
  const seek = $('[data-seek]');
  const pct = (e) => { const r = seek.getBoundingClientRect(); return Math.max(0, Math.min(1, ((e.touches?.[0] || e).clientX - r.left) / r.width)); };
  let drag = false;
  const move = (e) => { const p = pct(e); $('.tip').style.left = p * 100 + '%'; $('.tip').textContent = fmtTime(p * (v.duration || 0)); if (drag && isFinite(v.duration)) { v.currentTime = p * v.duration; draw(); } };
  seek.addEventListener('pointerdown', (e) => { drag = true; seek.setPointerCapture(e.pointerId); move(e); });
  seek.addEventListener('pointermove', move);
  seek.addEventListener('pointerup', () => { drag = false; });
  function draw() {
    if (live) return;
    const d = isFinite(v.duration) ? v.duration : 0, t = v.currentTime;
    const p = d ? (t / d) * 100 : 0;
    $('.cur').style.width = p + '%'; $('.knob').style.left = p + '%';
    if (v.buffered.length && d) $('.buf').style.width = (v.buffered.end(v.buffered.length - 1) / d) * 100 + '%';
    $('[data-tt]').textContent = `${fmtTime(t)} / ${fmtTime(d)}`;
  }

  // ---------- Ayarlar menüsü (sayfalı) ----------
  function openMenu(page = 'main') {
    menu?.remove(); menu = null;
    root.classList.toggle('menu-open', page !== null);
    if (page === null) return;
    const items = [];
    const back = page !== 'main' && page !== 'lang' && page !== 'eps' ? `<button class="m-back" data-go="main">${icon('chevL')} Ayarlar</button>` : '';
    if (page === 'main') {
      const lv = levels();
      const curH = v.videoHeight;
      const qTxt = hls ? (manualLevel === null ? `Otomatik${curH ? ' · ' + shortQ(curH) : ''}` : qualityLabel(hls.levels[manualLevel]?.height)) : curH ? `${shortQ(curH)} (tek kalite)` : '—';
      const s = enh.s;
      items.push(row('quality', 'Görüntü kalitesi', qTxt), row('enhance', 'Görüntü iyileştirme', s.on ? (s.gpu && enh.gl ? 'Açık · GPU' : 'Açık') : 'Kapalı'),
        row('aspect', 'Görüntü oranı', { contain: 'Sığdır', cover: 'Doldur', fill: 'Uzat', zoom: 'Yakınlaştır' }[root.dataset.fit || 'contain']),
        row('subs', 'Altyazı ayarları', ''), row('audio', 'Ses', audioTracks().find((a) => a.on)?.label || 'Varsayılan'));
      if (!live) items.push(row('speed', 'Oynatma hızı', v.playbackRate === 1 ? 'Normal' : v.playbackRate + 'x'));
    } else if (page === 'quality') {
      const lv = levels();
      if (lv.length) {
        items.push(`<button data-q="-1" class="${manualLevel === null ? 'on' : ''}"><span>Otomatik <small class="mnote">bağlantı hızına göre</small></span></button>`);
        items.push(`<button data-q="${lv[0].i}"><span>MAX QUALITY</span><small class="mnote">${qualityLabel(lv[0].h)}</small></button>`);
        lv.forEach((l) => items.push(`<button data-q="${l.i}" class="${manualLevel === l.i ? 'on' : ''}"><span>${qualityLabel(l.h)} ${l.h >= 2160 ? '<span class="pill gold qp">UHD</span>' : l.h >= 720 ? '<span class="pill qp">HD</span>' : ''}</span><small class="mnote">${(l.br / 1e6).toFixed(1)} Mb/sn</small></button>`));
        items.push(`<p class="mnote" style="padding:6px 12px">Yalnızca bu yayında gerçekten bulunan çözünürlükler listelenir.${lv[0].h < 2160 ? ' Bu kaynakta 4K/8K akışı yok.' : ''}</p>`);
      } else {
        items.push(`<button class="on" disabled><span>${v.videoHeight ? qualityLabel(v.videoHeight) : 'Kaynak kalitesi'}</span></button><p class="mnote" style="padding:6px 12px">${IS_SAFARI && !hls && sources[srcIdx] && isHlsUrl(sources[srcIdx].url) ? 'Bu cihazda HLS kalitesi sistem tarafından otomatik yönetiliyor.' : 'Bu kaynak tek bir kalitede sunuluyor; başka çözünürlük seçeneği yok.'}</p>`);
      }
    } else if (page === 'enhance') {
      const s = enh.s;
      items.push(`<label class="m-switch"><span>Görüntü iyileştirme</span><input type="checkbox" data-e="on" ${s.on ? 'checked' : ''}></label>`,
        slider('sharp', 'Keskinlik', s.sharp, 0, 100, !SVG_OK && !s.gpu), slider('denoise', 'Gürültü azaltma', s.denoise, 0, 100, !SVG_OK || s.gpu),
        slider('bright', 'Parlaklık', s.bright, 60, 140), slider('contrast', 'Kontrast', s.contrast, 60, 150), slider('sat', 'Renk doygunluğu', s.sat, 0, 200),
        GL_OK ? `<label class="m-switch"><span>GPU 4K Ultra HD Upscale <small class="mnote">WebGL: Bicubic / 2160p hedefi</small></span><input type="checkbox" data-e="gpu" ${s.gpu ? 'checked' : ''}></label>` : '',
        `<button data-e-reset><span>Varsayılana döndür</span></button>`,
        `<p class="mnote" style="padding:6px 12px">Bu özellik yapay zekâ değildir ve gerçek çözünürlüğü artırmaz; görüntüyü filtrelerle iyileştirir. Karşılaştırmak için ekrandaki "Basılı tut" düğmesini kullan.${!SVG_OK ? ' Bu tarayıcıda keskinlik yalnızca GPU modunda çalışır.' : ''}</p>`);
    } else if (page === 'aspect') {
      [['contain', 'Sığdır (orijinal oran)'], ['cover', 'Doldur (kenarları kırp)'], ['fill', 'Uzat'], ['zoom', 'Yakınlaştır']].forEach(([k, l]) => items.push(`<button data-fit="${k}" class="${(root.dataset.fit || 'contain') === k ? 'on' : ''}"><span>${l}</span></button>`));
    } else if (page === 'speed') {
      [0.5, 0.75, 1, 1.25, 1.5, 2].forEach((r) => items.push(`<button data-r="${r}" class="${v.playbackRate === r ? 'on' : ''}"><span>${r === 1 ? 'Normal' : r + 'x'}</span></button>`));
    } else if (page === 'subs') {
      const s = applySubStyle();
      items.push('<h4>Boyut</h4>', ...[['small', 'Küçük'], ['normal', 'Normal'], ['large', 'Büyük'], ['xl', 'Çok büyük']].map(([k, l]) => `<button data-ss="size:${k}" class="${s.size === k ? 'on' : ''}"><span>${l}</span></button>`),
        '<h4>Arka plan</h4>', ...[['none', 'Yok'], ['semi', 'Yarı saydam'], ['solid', 'Siyah']].map(([k, l]) => `<button data-ss="bg:${k}" class="${s.bg === k ? 'on' : ''}"><span>${l}</span></button>`),
        '<h4>Renk</h4>', ...[['#ffffff', 'Beyaz'], ['#ffe14d', 'Sarı']].map(([k, l]) => `<button data-ss="color:${k}" class="${s.color === k ? 'on' : ''}"><span>${l}</span></button>`));
    } else if (page === 'audio' || page === 'lang') {
      buildSubs();
      const at = audioTracks();
      if (page === 'lang') {
        items.push('<h4>Altyazı</h4>', `<button data-s="-1" class="${curSub < 0 ? 'on' : ''}"><span>Kapalı</span></button>`, ...subTracks.map((t, i) => `<button data-s="${i}" class="${curSub === i ? 'on' : ''}"><span>${esc(t.label)}</span></button>`));
        if (!subTracks.length) items.push('<p class="mnote" style="padding:4px 12px">Bu yayında altyazı bulunmuyor.</p>');
        items.push(`<label class="m-file"><span>${icon('upload')} Altyazı dosyası ekle (.srt / .vtt)</span><input type="file" accept=".srt,.vtt,text/vtt" data-subfile hidden></label>`);
      }
      items.push('<h4>Ses parçası</h4>', ...(at.length ? at.map((t) => `<button data-a="${t.idx}" class="${t.on ? 'on' : ''}"><span>${esc(t.label || 'Parça ' + (t.idx + 1))}</span>${t.br ? `<small class="mnote">${Math.round(t.br / 1000)} kb/sn</small>` : ''}</button>`) : ['<button class="on" disabled><span>Kaynak sesi</span></button><p class="mnote" style="padding:4px 12px">Bu yayında tek ses parçası var.</p>']));
    } else if (page === 'eps') {
      items.push(`<h4>${live ? 'Kanallar' : 'Bölümler'}</h4>`, ...opts.episodes.map((e) => `<button class="ep ${e.season === opts.current?.season && e.episode === opts.current?.episode ? 'on' : ''}" data-ep="${e.season}:${e.episode}" ${e.available ? '' : 'disabled style="opacity:.4"'}><span class="epn">${live ? '' : e.episode}</span><span>${esc(e.title || 'Bölüm ' + e.episode)}</span></button>`));
    }
    menu = html(`<div class="p-menu" data-page="${page}">${back}${page === 'main' ? '<h4>Ayarlar</h4>' : ''}${items.join('')}</div>`);
    root.querySelector('.ui').appendChild(menu);
    menu.querySelector('.on')?.scrollIntoView?.({ block: 'nearest' });
    menu.onclick = (e) => {
      e.stopPropagation();
      const b = e.target.closest('button'); if (!b || b.disabled) return;
      const d = b.dataset;
      if (d.go) return openMenu(d.go);
      if (d.q !== undefined) { setQuality(+d.q); return openMenu('quality'); }
      if (d.fit) { root.dataset.fit = d.fit; localStorage.setItem('catflix.fit', d.fit); return openMenu('aspect'); }
      if (d.r) { v.playbackRate = +d.r; return openMenu('speed'); }
      if (d.ss) { const [k, val] = d.ss.split(':'); const s = { ...applySubStyle(), [k]: val }; localStorage.setItem(SUB_STYLE, JSON.stringify(s)); applySubStyle(); return openMenu('subs'); }
      if (d.a !== undefined) { setAudio(+d.a); return openMenu(page); }
      if (d.s !== undefined) { setSub(+d.s); return openMenu(page); }
      if (d.eReset !== undefined) { enh.set({ sharp: 35, bright: 100, contrast: 105, sat: 108, denoise: 0 }); return openMenu('enhance'); }
      if (d.ep) { const [s, ep] = d.ep.split(':').map(Number); opts.onEpisode?.(s, ep); }
    };
    menu.oninput = (e) => {
      const i = e.target;
      if (i.dataset.e === 'on') { enh.set({ on: i.checked }); cmpVis(); return openMenu('enhance'); }
      if (i.dataset.e === 'gpu') { enh.set({ gpu: i.checked, on: true }); cmpVis(); if (i.checked && !hls && !v.crossOrigin && sources[srcIdx]?.cors !== false) { sources[srcIdx].cors = true; retryCors = false; opts.startAt = v.currentTime; load(); } return setTimeout(() => openMenu('enhance'), 300); }
      if (i.dataset.k) { enh.set({ [i.dataset.k]: +i.value, on: true }); i.nextElementSibling.textContent = i.value; cmpVis(); }
    };
    menu.querySelector('[data-subfile]')?.addEventListener('change', async (e) => {
      const f = e.target.files[0]; if (!f) return;
      const t = await f.text();
      const tr = document.createElement('track'); tr.kind = 'subtitles'; tr.label = f.name.replace(/\.[^.]+$/, ''); tr.srclang = 'tr';
      tr.src = URL.createObjectURL(new Blob([/^WEBVTT/.test(t) ? t : srtToVtt(t)], { type: 'text/vtt' }));
      v.appendChild(tr);
      setTimeout(() => { buildSubs(); setSub(subTracks.length - 1); toast('Altyazı eklendi', 'ok'); openMenu('lang'); }, 100);
    });
  }
  const row = (go, label, val) => `<button data-go="${go}" class="m-row"><span>${label}</span><small class="mnote">${esc(val)} ›</small></button>`;
  const slider = (k, label, val, min, max, disabled) => `<label class="m-slider ${disabled ? 'dis' : ''}"><span>${label}</span><input type="range" min="${min}" max="${max}" value="${val}" data-k="${k}" ${disabled ? 'disabled' : ''}><b>${val}</b></label>`;
  root.dataset.fit = localStorage.getItem('catflix.fit') || 'contain';

  $('[data-lang]').onclick = (e) => { e.stopPropagation(); menu?.dataset.page === 'lang' ? openMenu(null) : openMenu('lang'); };
  const gear = (e) => { e.stopPropagation(); menu && menu.dataset.page !== 'lang' && menu.dataset.page !== 'eps' ? openMenu(null) : openMenu('main'); };
  $('[data-gear]').onclick = gear; $('[data-gear2]').onclick = gear;
  $('[data-eps]')?.addEventListener('click', (e) => { e.stopPropagation(); menu?.dataset.page === 'eps' ? openMenu(null) : openMenu('eps'); });

  // ---------- EPG ----------
  const drawEpg = () => {
    const e = opts.epg?.(); const box = $('[data-epg]');
    if (!e?.now) { box.classList.add('hidden'); return; }
    const t = (x) => new Date(x * 1000).toLocaleTimeString('tr', { hour: '2-digit', minute: '2-digit' });
    const p = Math.min(100, Math.max(0, ((Date.now() / 1000 - e.now[0]) / (e.now[1] - e.now[0])) * 100));
    box.innerHTML = `<div><span class="pill red">Şimdi</span> <b>${esc(e.now[2])}</b> <small>${t(e.now[0])}–${t(e.now[1])}</small><div class="epg-bar"><i style="width:${p}%"></i></div></div>${e.next ? `<div class="epg-next"><span class="pill">Sonra</span> ${esc(e.next[2])} <small>${t(e.next[0])}</small></div>` : ''}`;
    box.classList.remove('hidden');
  };
  drawEpg();
  const epgT = setInterval(drawEpg, 30000);

  // ---------- Boşta gizleme, dokunmatik ----------
  const wake = () => { root.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(() => { if (!v.paused && !menu) root.classList.add('idle'); }, 3200); };
  root.addEventListener('mousemove', wake);
  let lastTap = 0;
  root.querySelector('.ui').addEventListener('click', (e) => {
    if (e.target.closest('button, .p-seek, .p-menu, input, label')) return;
    if (menu) { openMenu(null); return; }
    const touch = matchMedia('(pointer: coarse)').matches;
    if (!touch) { toggle(); wake(); return; }
    const now = Date.now(); const x = e.clientX / root.clientWidth;
    if (now - lastTap < 300 && !live) { seekBy(x < 0.4 ? -10 : x > 0.6 ? 10 : 0); lastTap = 0; return; }
    lastTap = now;
    setTimeout(() => { if (lastTap === now) { root.classList.contains('idle') ? wake() : root.classList.add('idle'); } }, 310);
  });
  root.addEventListener('dblclick', (e) => { if (!matchMedia('(pointer: coarse)').matches && !e.target.closest('button,.p-menu')) toggleFS(); });

  // ---------- Klavye ----------
  const onKey = (e) => {
    if (e.target.matches('input, textarea')) return;
    const k = e.key.toLowerCase();
    const map = {
      ' ': toggle, k: toggle, f: toggleFS, m: () => $('[data-mute]').click(),
      arrowleft: () => seekBy(-10), j: () => seekBy(-10), arrowright: () => seekBy(10), l: () => seekBy(10),
      arrowup: () => setVol(v.volume + 0.1), arrowdown: () => setVol(v.volume - 0.1),
      n: () => opts.onNext?.(), p: () => opts.onPrev?.(), c: () => { buildSubs(); setSub(curSub >= 0 ? -1 : Math.max(0, subTracks.findIndex((t) => t.lang?.startsWith('tr')))); toast(curSub >= 0 ? `Altyazı: ${subTracks[curSub]?.label}` : 'Altyazı kapalı'); },
      escape: () => { if (menu) openMenu(null); else if (!fsEl()) close(); },
    };
    if (map[k]) { e.preventDefault(); map[k](); wake(); }
  };
  document.addEventListener('keydown', onKey);

  // ---------- Olaylar ----------
  v.addEventListener('play', () => { setPP(); wake(); });
  v.addEventListener('pause', () => { setPP(); root.classList.remove('idle'); report(); });
  v.addEventListener('waiting', () => {
    $('.p-spinner').classList.remove('hidden');
    clearTimeout(stallT);
    stallT = setTimeout(() => { if (v.readyState < 3 && !v.paused) fail('Yayın takıldı', 'Uzun süredir veri gelmiyor. Kaynak yavaş ya da çevrimdışı olabilir.'); }, 25000);
  });
  v.addEventListener('playing', () => {
    clearTimeout(stallT); clearTimeout(startT);
    $('.p-spinner').classList.add('hidden'); clearMsg(); updateQBadge();
    // Siyah ekran tespiti: ses akıyor ama görüntü boyutu 0
    clearTimeout(blackT);
    blackT = setTimeout(() => { if (!v.videoWidth && !v.paused) toast('Bu yayında görüntü yok (yalnızca ses ya da desteklenmeyen kodek).', 'err'); }, 8000);
  });
  v.addEventListener('canplay', () => $('.p-spinner').classList.add('hidden'));
  v.addEventListener('timeupdate', draw);
  v.addEventListener('volumechange', volUI);
  let lastReport = 0;
  const report = () => { if (!live && v.duration && isFinite(v.duration)) opts.onProgress?.(v.currentTime, v.duration); };
  v.addEventListener('timeupdate', () => {
    if (Date.now() - lastReport > 5000) { lastReport = Date.now(); report(); }
    if (opts.onNext && !live && !nextBox && v.duration && isFinite(v.duration) && v.duration - v.currentTime < 20 && v.duration > 120 && prefs.autoplayNext !== false) showNext();
  });
  v.addEventListener('ended', () => { report(); if (sleepAtEnd()) return; if (opts.onNext && prefs.autoplayNext !== false) opts.onNext(); });
  function showNext() {
    nextBox = html(`<div class="p-next"><small style="color:var(--text-3)">Sıradaki</small><b>${esc(opts.nextLabel || 'Sonraki bölüm')}</b><div class="bar"><i></i></div><div class="filters" style="margin:0"><button class="btn btn-primary btn-sm" data-go>${icon('play')} Şimdi oynat</button><button class="btn btn-outline btn-sm" data-cancel>İptal</button></div></div>`);
    root.querySelector('.ui').appendChild(nextBox);
    const bar = nextBox.querySelector('.bar i');
    const total = Math.max(5, Math.min(15, (v.duration - v.currentTime) | 0));
    let left = total;
    bar.style.transition = `width ${total}s linear`; requestAnimationFrame(() => (bar.style.width = '100%'));
    nextT = setInterval(() => { if (--left <= 0) { clearInterval(nextT); opts.onNext(); } }, 1000);
    nextBox.querySelector('[data-go]').onclick = () => { clearInterval(nextT); opts.onNext(); };
    nextBox.querySelector('[data-cancel]').onclick = () => { clearInterval(nextT); nextBox.remove(); };
  }

  function close() {
    if (destroyed) return;
    destroyed = true; offExtras();
    report(); clearTimers(); clearInterval(nextT); clearInterval(epgT); clearTimeout(idleT);
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('fullscreenchange', fsUI);
    document.removeEventListener('webkitfullscreenchange', fsUI);
    if (fsEl()) (document.exitFullscreen || document.webkitExitFullscreen)?.call(document);
    try { screen.orientation?.unlock?.(); } catch {}
    enh.destroy();
    hls?.destroy();
    v.removeAttribute('src'); v.load();
    root.remove();
    document.body.style.overflow = '';
    opts.onClose?.();
  }

  const offExtras = attachExtras({ root, before: $('[data-gear2]'), media: () => { const s = sources[srcIdx] || {}, local = !/^https:/.test(s.url || ''); return { title, sub: opts.subtitle || '', live, ...(local ? { local: true } : { url: s.url, format: s.format }) }; },
    time: () => v.currentTime, paused: () => v.paused, live: () => live, play: () => v.play().catch(() => {}), pause: () => v.pause(), seek: (t) => { v.currentTime = t; }, volume: (x) => { v.volume = x; }, close });
  volUI(); setPP();
  addExternalSubs().then(load);
  root.focus();
  if (isMobile() && matchMedia('(orientation: portrait)').matches && !live) toast('En iyi deneyim için telefonunu yan çevir ya da tam ekran düğmesine dokun');
  return { close, video: v, root };
}
