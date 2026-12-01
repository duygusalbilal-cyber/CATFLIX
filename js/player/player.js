// CATFLIX Premium Oynatıcı — HLS (m3u8), MP4/WebM, canlı yayın, altyazı/ses/kalite menüleri
import { esc, icon, html, fmtTime, langName, toast, isMobile } from '../core/utils.js';

const HLS_URL = 'https://cdn.jsdelivr.net/npm/hls.js@1.5.13/dist/hls.min.js';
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

const isHls = (url, fmt) => fmt === 'hls' || /\.m3u8($|\?)/i.test(url) || (fmt === 'auto' && /\/hls\/|m3u8/i.test(url));

// SRT → WebVTT dönüştürücü
export function srtToVtt(text) {
  return 'WEBVTT\n\n' + text.replace(/\r/g, '').replace(/^\d+\n(?=\d\d:\d\d)/gm, '').replace(/(\d\d:\d\d:\d\d),(\d\d\d)/g, '$1.$2').trim() + '\n';
}
async function subtitleUrl(sub) {
  if (sub.blob) return sub.blob;
  const t = await fetch(sub.url).then((r) => r.text());
  return URL.createObjectURL(new Blob([/^WEBVTT/.test(t) ? t : srtToVtt(t)], { type: 'text/vtt' }));
}

/**
 * openPlayer({ src: {url, format, subtitles:[{lang,label,url}], audio:[{lang,label}]}, title, subtitle,
 *   startAt, live, episodes:[{season,episode,title,available}], current:{season,episode},
 *   onEpisode(s,e), onNext(), nextLabel, onProgress(t,d), onClose(), prefs })
 */
export function openPlayer(opts) {
  const { src, title = '', subtitle = '', live = false, prefs = {} } = opts;
  const root = html(`<div class="player" tabindex="-1">
    <video playsinline webkit-playsinline preload="auto"></video>
    <div class="p-spinner"></div>
    <div class="ui">
      <div class="p-top">
        <button class="pc icon-btn" data-close aria-label="Geri">${icon('back')}</button>
        <div class="p-title"><b>${esc(title)}</b><small>${live ? '<span class="live-badge"><span class="live-dot"></span> CANLI</span> ' : ''}${esc(subtitle)}</small></div>
        <span class="brand-word desk-only" style="font-size:20px"><b>CAT</b><i>FLIX</i></span>
      </div>
      <div class="p-center">
        ${live ? '' : `<button data-rw aria-label="10 sn geri">${icon('back10')}</button>`}
        <button class="big" data-pp aria-label="Oynat/Duraklat">${icon('play')}</button>
        ${live ? '' : `<button data-ff aria-label="10 sn ileri">${icon('fwd10')}</button>`}
      </div>
      <div class="p-bottom">
        ${live ? '' : `<div class="p-seek" data-seek><div class="rail"><div class="buf"></div><div class="cur"></div><div class="knob"></div></div><div class="tip">0:00</div></div>`}
        <div class="p-controls">
          <button class="pc" data-pp2 aria-label="Oynat/Duraklat">${icon('play')}</button>
          ${live ? '' : `<button class="pc desk-only" data-rw2 aria-label="10 sn geri">${icon('back10')}</button><button class="pc desk-only" data-ff2 aria-label="10 sn ileri">${icon('fwd10')}</button>`}
          <div class="p-vol"><button class="pc" data-mute aria-label="Ses">${icon('volume')}</button><input type="range" min="0" max="1" step="0.05" value="1" aria-label="Ses seviyesi"></div>
          <span class="p-time" data-time>${live ? '<span class="live-badge"><span class="live-dot"></span> CANLI</span>' : '0:00 / 0:00'}</span>
          <span class="p-spacer"></span>
          ${opts.onNext ? `<button class="pc" data-next aria-label="Sonraki bölüm" title="Sonraki bölüm (N)">${icon('next')}</button>` : ''}
          ${opts.episodes?.length ? `<button class="pc" data-eps aria-label="Bölümler" title="Bölümler">${icon('episodes')}</button>` : ''}
          <button class="pc" data-lang aria-label="Ses ve altyazı" title="Ses ve altyazı (C)">${icon('sub')}</button>
          <button class="pc" data-q aria-label="Kalite" title="Kalite ve hız">${icon('gear')}</button>
          ${document.pictureInPictureEnabled ? `<button class="pc desk-only" data-pip aria-label="Resim içinde resim">${icon('pip')}</button>` : ''}
          <button class="pc" data-fs aria-label="Tam ekran" title="Tam ekran (F)">${icon('full')}</button>
        </div>
      </div>
    </div>
  </div>`);
  document.body.appendChild(root);
  document.body.style.overflow = 'hidden';
  const v = root.querySelector('video');
  const $ = (s) => root.querySelector(s);
  let hls = null, menu = null, idleT, destroyed = false, nextBox = null, nextT;
  let subTracks = []; // {lang,label,idx|track}
  let curSub = -1;

  // ---------- Kaynak yükleme ----------
  const showMsg = (t, d, actions = '') => {
    root.querySelector('.p-msg')?.remove();
    root.appendChild(html(`<div class="p-msg"><h3>${esc(t)}</h3><p>${esc(d)}</p><div class="filters" style="justify-content:center">${actions}<button class="btn btn-outline btn-sm" data-close2>Kapat</button></div></div>`));
    root.querySelector('[data-close2]').onclick = close;
    $('.p-spinner').classList.add('hidden');
  };
  async function load() {
    if (!src?.url) return showMsg('Yayın kaynağı yok', 'Bu içerik için lisanslı bir video kaynağı tanımlanmamış.');
    if (location.protocol === 'https:' && src.url.startsWith('http://')) {
      showMsg('Güvenli olmayan bağlantı', 'Bu yayın http:// ile sunuluyor. Tarayıcılar https sayfalarında güvenli olmayan videoları engeller. Yayının https sürümünü kullanın.');
      return;
    }
    if (isHls(src.url, src.format || 'auto')) {
      let H = null;
      try { H = await loadHls(); } catch {}
      if (H && H.isSupported()) {
        hls = new H({ enableWorker: true, lowLatencyMode: live, backBufferLength: live ? 30 : 90, capLevelToPlayerSize: true });
        hls.loadSource(src.url);
        hls.attachMedia(v);
        hls.on(H.Events.MANIFEST_PARSED, () => { applyPrefs(); play(); });
        hls.on(H.Events.SUBTITLE_TRACKS_UPDATED, buildSubs);
        hls.on(H.Events.ERROR, (_, data) => {
          if (!data.fatal) return;
          if (data.type === H.ErrorTypes.NETWORK_ERROR && data.details !== 'manifestLoadError') { hls.startLoad(); return; }
          if (data.type === H.ErrorTypes.MEDIA_ERROR) { hls.recoverMediaError(); return; }
          showMsg('Yayın açılamadı', data.details === 'manifestLoadError' ? 'Yayın adresine ulaşılamadı. Kaynak çevrimdışı olabilir veya tarayıcıdan erişime (CORS) izin vermiyor olabilir.' : `Oynatma hatası: ${data.details}`);
        });
        return;
      }
      if (!v.canPlayType('application/vnd.apple.mpegurl')) return showMsg('Desteklenmeyen biçim', 'Bu tarayıcı HLS yayınlarını oynatamıyor.');
    }
    v.src = src.url;
    v.addEventListener('loadedmetadata', () => { applyPrefs(); play(); }, { once: true });
  }
  v.addEventListener('error', () => {
    if (hls || destroyed) return;
    const c = v.error?.code;
    showMsg('Video oynatılamadı', c === 4 ? 'Video biçimi desteklenmiyor veya kaynağa erişilemiyor (CORS/erişim izni).' : 'Kaynak yüklenirken hata oluştu. Bağlantınızı kontrol edin.');
  });

  // Harici altyazılar (<track>)
  async function addExternalSubs() {
    for (const s of src.subtitles || []) {
      try {
        const t = document.createElement('track');
        t.kind = 'subtitles'; t.label = s.label || langName(s.lang); t.srclang = s.lang || 'und';
        t.src = await subtitleUrl(s);
        v.appendChild(t);
      } catch (e) { console.warn('Altyazı yüklenemedi', s, e); }
    }
    setTimeout(buildSubs, 50);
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
    const t = subTracks[i];
    if (!t) return;
    if (t.hlsIdx !== undefined) { hls.subtitleTrack = t.hlsIdx; hls.subtitleDisplay = true; }
    else if (t.nativeIdx !== undefined) v.textTracks[t.nativeIdx].mode = 'showing';
  }
  const audioTracks = () => {
    if (hls?.audioTracks?.length) return hls.audioTracks.map((t, i) => ({ lang: t.lang, label: t.name || langName(t.lang), idx: i, on: hls.audioTrack === i }));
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
    if (hls && prefs.quality && prefs.quality !== 'auto') {
      const li = hls.levels.findIndex((l) => String(l.height) === String(prefs.quality));
      if (li >= 0) hls.currentLevel = li;
    }
    if (opts.startAt && !live && v.duration && opts.startAt < v.duration - 5) v.currentTime = opts.startAt;
    else if (opts.startAt && !live) v.addEventListener('loadedmetadata', () => { if (opts.startAt < v.duration - 5) v.currentTime = opts.startAt; }, { once: true });
  }
  const play = () => v.play().catch(() => { root.classList.remove('idle'); setPP(); });

  // ---------- Kontroller ----------
  const setPP = () => { const ic = icon(v.paused ? 'play' : 'pause'); $('[data-pp]').innerHTML = ic; $('[data-pp2]').innerHTML = ic; };
  const toggle = () => (v.paused ? play() : v.pause());
  const seekBy = (s) => { if (live) return; v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + s)); flash(s); };
  const flash = (s) => { const f = html(`<div class="p-flash ${s < 0 ? 'l' : 'r'}">${s < 0 ? '−' : '+'}${Math.abs(s)} sn</div>`); root.appendChild(f); setTimeout(() => f.remove(), 650); };
  const setVol = (x) => { v.volume = Math.max(0, Math.min(1, x)); v.muted = v.volume === 0; volUI(); localStorage.setItem('catflix.vol', v.volume); };
  const volUI = () => { $('[data-mute]').innerHTML = icon(v.muted || v.volume === 0 ? 'mute' : 'volume'); $('.p-vol input').value = v.muted ? 0 : v.volume; };
  v.volume = +(localStorage.getItem('catflix.vol') ?? 1);
  const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
  const toggleFS = async () => {
    try {
      if (fsEl()) await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      else if (root.requestFullscreen) { await root.requestFullscreen({ navigationUI: 'hide' }); try { await screen.orientation?.lock?.('landscape'); } catch {} }
      else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen(); // iPhone Safari
    } catch {}
  };
  document.addEventListener('fullscreenchange', fsUI);
  function fsUI() { $('[data-fs]').innerHTML = icon(fsEl() ? 'exitFull' : 'full'); }

  $('[data-pp]').onclick = $('[data-pp2]').onclick = toggle;
  root.querySelectorAll('[data-rw],[data-rw2]').forEach((b) => (b.onclick = () => seekBy(-10)));
  root.querySelectorAll('[data-ff],[data-ff2]').forEach((b) => (b.onclick = () => seekBy(10)));
  $('[data-mute]').onclick = () => { v.muted = !v.muted; if (!v.muted && v.volume === 0) v.volume = 0.5; volUI(); };
  $('.p-vol input').oninput = (e) => setVol(+e.target.value);
  $('[data-fs]').onclick = toggleFS;
  $('[data-close]').onclick = close;
  $('[data-pip]')?.addEventListener('click', () => (document.pictureInPictureElement ? document.exitPictureInPicture() : v.requestPictureInPicture()).catch(() => {}));
  $('[data-next]')?.addEventListener('click', () => opts.onNext?.());

  // Zaman çubuğu
  const seek = $('[data-seek]');
  if (seek) {
    const pct = (e) => { const r = seek.getBoundingClientRect(); return Math.max(0, Math.min(1, ((e.touches?.[0] || e).clientX - r.left) / r.width)); };
    let drag = false;
    const move = (e) => { const p = pct(e); $('.tip').style.left = p * 100 + '%'; $('.tip').textContent = fmtTime(p * (v.duration || 0)); if (drag) { v.currentTime = p * v.duration; draw(); } };
    seek.addEventListener('pointerdown', (e) => { drag = true; seek.setPointerCapture(e.pointerId); move(e); });
    seek.addEventListener('pointermove', move);
    seek.addEventListener('pointerup', () => { drag = false; });
  }
  function draw() {
    if (live || !seek) return;
    const d = v.duration || 0, t = v.currentTime;
    const p = d ? (t / d) * 100 : 0;
    $('.cur').style.width = p + '%'; $('.knob').style.left = p + '%';
    if (v.buffered.length) $('.buf').style.width = (v.buffered.end(v.buffered.length - 1) / (d || 1)) * 100 + '%';
    $('[data-time]').textContent = `${fmtTime(t)} / ${fmtTime(d)}`;
  }

  // ---------- Menüler ----------
  function openMenu(kind) {
    if (menu) { const same = menu.dataset.k === kind; menu.remove(); menu = null; if (same) return; }
    let inner = '';
    if (kind === 'lang') {
      buildSubs();
      const at = audioTracks();
      inner = `<h4>Ses dili</h4>${at.length ? at.map((t) => `<button data-a="${t.idx}" class="${t.on ? 'on' : ''}">${esc(t.label || 'Parça ' + (t.idx + 1))}</button>`).join('') : `<button class="on" disabled>${esc((src.audio?.[0] && (src.audio[0].label || langName(src.audio[0].lang))) || 'Varsayılan ses')}</button>`}
        <div class="sep"></div><h4>Altyazı</h4><button data-s="-1" class="${curSub < 0 ? 'on' : ''}">Kapalı</button>
        ${subTracks.map((t, i) => `<button data-s="${i}" class="${curSub === i ? 'on' : ''}">${esc(t.label)}</button>`).join('')}
        ${!subTracks.length ? '<p class="note" style="margin:6px 12px">Bu yayında altyazı bulunmuyor.</p>' : ''}`;
    } else if (kind === 'q') {
      const lv = hls?.levels || [];
      inner = `<h4>Video kalitesi</h4>${lv.length ? `<button data-l="-1" class="${hls.autoLevelEnabled ? 'on' : ''}">Otomatik${hls.autoLevelEnabled && lv[hls.currentLevel] ? ` (${lv[hls.currentLevel].height}p)` : ''}</button>${lv.map((l, i) => ({ l, i })).sort((a, b) => b.l.height - a.l.height).map(({ l, i }) => `<button data-l="${i}" class="${!hls.autoLevelEnabled && hls.currentLevel === i ? 'on' : ''}">${l.height ? l.height + 'p' : Math.round(l.bitrate / 1000) + ' kbps'}${l.height >= 2160 ? ' 4K' : l.height >= 1080 ? ' HD' : ''}</button>`).join('')}` : `<button class="on" disabled>Kaynak kalitesi${v.videoHeight ? ` (${v.videoHeight}p)` : ''}</button><p class="note" style="margin:6px 12px">Bu kaynak tek kalite sunuyor.</p>`}
        ${live ? '' : `<div class="sep"></div><h4>Oynatma hızı</h4>${[0.5, 0.75, 1, 1.25, 1.5, 2].map((r) => `<button data-r="${r}" class="${v.playbackRate === r ? 'on' : ''}">${r === 1 ? 'Normal' : r + 'x'}</button>`).join('')}`}`;
    } else if (kind === 'eps') {
      inner = `<h4>Bölümler</h4>${opts.episodes.map((e) => `<button class="ep ${e.season === opts.current?.season && e.episode === opts.current?.episode ? 'on' : ''}" data-e="${e.season}:${e.episode}" ${e.available ? '' : 'disabled style="opacity:.4"'}><span>${e.episode}</span><span>${esc(e.title || 'Bölüm ' + e.episode)}</span></button>`).join('')}`;
    }
    menu = html(`<div class="p-menu" data-k="${kind}">${inner}</div>`);
    root.querySelector('.ui').appendChild(menu);
    menu.onclick = (e) => {
      e.stopPropagation();
      const b = e.target.closest('button'); if (!b || b.disabled) return;
      if (b.dataset.a !== undefined) setAudio(+b.dataset.a);
      if (b.dataset.s !== undefined) setSub(+b.dataset.s);
      if (b.dataset.l !== undefined) { hls.currentLevel = +b.dataset.l; }
      if (b.dataset.r !== undefined) v.playbackRate = +b.dataset.r;
      if (b.dataset.e) { const [s, ep] = b.dataset.e.split(':').map(Number); opts.onEpisode?.(s, ep); return; }
      openMenu(kind); openMenu(kind); // yenile
    };
  }
  $('[data-lang]').onclick = (e) => { e.stopPropagation(); openMenu('lang'); };
  $('[data-q]').onclick = (e) => { e.stopPropagation(); openMenu('q'); };
  $('[data-eps]')?.addEventListener('click', (e) => { e.stopPropagation(); openMenu('eps'); });

  // ---------- Boşta gizleme, dokunmatik ----------
  const wake = () => { root.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(() => { if (!v.paused && !menu) root.classList.add('idle'); }, 3000); };
  root.addEventListener('mousemove', wake);
  let lastTap = 0;
  root.querySelector('.ui').addEventListener('click', (e) => {
    if (e.target.closest('button, .p-seek, .p-menu, input')) return;
    if (menu) { menu.remove(); menu = null; return; }
    const touch = matchMedia('(pointer: coarse)').matches;
    if (!touch) { toggle(); wake(); return; }
    const now = Date.now();
    const x = e.clientX / root.clientWidth;
    if (now - lastTap < 300 && !live) { seekBy(x < 0.4 ? -10 : x > 0.6 ? 10 : 0); lastTap = 0; return; }
    lastTap = now;
    setTimeout(() => { if (lastTap === now) { root.classList.contains('idle') ? wake() : root.classList.add('idle'); } }, 310);
  });
  root.addEventListener('dblclick', (e) => { if (!matchMedia('(pointer: coarse)').matches && !e.target.closest('button,.p-menu')) toggleFS(); });

  // ---------- Klavye kısayolları ----------
  const onKey = (e) => {
    if (e.target.matches('input, textarea')) return;
    const k = e.key.toLowerCase();
    const map = {
      ' ': toggle, k: toggle, f: toggleFS, m: () => $('[data-mute]').click(),
      arrowleft: () => seekBy(-10), j: () => seekBy(-10), arrowright: () => seekBy(10), l: () => seekBy(10),
      arrowup: () => setVol(v.volume + 0.1), arrowdown: () => setVol(v.volume - 0.1),
      n: () => opts.onNext?.(), c: () => { buildSubs(); setSub(curSub >= 0 ? -1 : Math.max(0, subTracks.findIndex((t) => t.lang?.startsWith('tr')))); toast(curSub >= 0 ? `Altyazı: ${subTracks[curSub]?.label}` : 'Altyazı kapalı'); },
      escape: () => { if (!fsEl()) close(); },
    };
    if (map[k]) { e.preventDefault(); map[k](); wake(); }
  };
  document.addEventListener('keydown', onKey);

  // ---------- Olaylar ----------
  v.addEventListener('play', () => { setPP(); wake(); });
  v.addEventListener('pause', () => { setPP(); root.classList.remove('idle'); report(); });
  v.addEventListener('waiting', () => $('.p-spinner').classList.remove('hidden'));
  v.addEventListener('playing', () => { $('.p-spinner').classList.add('hidden'); root.querySelector('.p-msg')?.remove(); });
  v.addEventListener('canplay', () => $('.p-spinner').classList.add('hidden'));
  v.addEventListener('timeupdate', draw);
  v.addEventListener('volumechange', volUI);
  let lastReport = 0;
  const report = () => { if (!live && v.duration && isFinite(v.duration)) opts.onProgress?.(v.currentTime, v.duration); };
  v.addEventListener('timeupdate', () => {
    if (Date.now() - lastReport > 5000) { lastReport = Date.now(); report(); }
    // Sonraki bölüme otomatik geçiş
    if (opts.onNext && !nextBox && v.duration && v.duration - v.currentTime < 20 && v.duration > 60 && prefs.autoplayNext !== false) showNext();
  });
  v.addEventListener('ended', () => { report(); if (opts.onNext && prefs.autoplayNext !== false) opts.onNext(); });
  function showNext() {
    nextBox = html(`<div class="p-next"><small style="color:var(--text-3)">Sıradaki bölüm</small><b>${esc(opts.nextLabel || 'Sonraki bölüm')}</b><div class="bar"><i></i></div><div class="filters" style="margin:0"><button class="btn btn-primary btn-sm" data-go>${icon('play')} Şimdi oynat</button><button class="btn btn-outline btn-sm" data-cancel>İptal</button></div></div>`);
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
    destroyed = true;
    report();
    clearInterval(nextT); clearTimeout(idleT);
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('fullscreenchange', fsUI);
    if (fsEl()) (document.exitFullscreen || document.webkitExitFullscreen)?.call(document);
    try { screen.orientation?.unlock?.(); } catch {}
    hls?.destroy();
    v.removeAttribute('src'); v.load();
    root.remove();
    document.body.style.overflow = '';
    opts.onClose?.();
  }

  volUI(); setPP();
  addExternalSubs().then(load);
  root.focus();
  if (isMobile() && matchMedia('(orientation: portrait)').matches && !live) toast('En iyi deneyim için telefonunu yan çevir');
  return { close, video: v, root };
}
