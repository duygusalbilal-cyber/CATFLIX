import { catBrand, catControls } from './catdeck.js';
// CATFLIX çerçevesinde resmî YouTube oynatıcısı (hak sahibinin kanalından yayın)
import { esc, icon, html, toast } from '../core/utils.js';
import { loadYT, thumb } from '../core/yt.js';
import { playIntro, introPrefs } from '../ui/intro.js';
import { attachExtras, sleepAtEnd } from './party.js';

/**
 * openYouTube({ id, list, title, channel, startAt, queue:[{id,title}], onProgress(t,d), onChange(id), onClose })
 * list: tek video yerine tüm oynatma listesini oynatmak için (yedek mod)
 */
export function openYouTube(opts) {
  // TV'ye bağlıysa oynatma TV'de yapılır, telefon kumanda olur (js/ui/tvcast.js)
  if (!opts.noCast && window.__catflixCast?.active()) return window.__catflixCast.youtube(opts);
  let cur = opts.id;
  const queue = opts.queue || [];
  const root = html(`<div class="player yt-player" tabindex="-1">
    <div class="yt-frame"><div data-yt></div></div>
    <div class="yt-top">
      <button class="pc icon-btn" data-close aria-label="Geri">${icon('back')}</button>
      ${catBrand}
      <div class="p-title"><b data-t>${esc(opts.title || '')}</b><small>${esc(opts.channel || '')} · Resmî kanal</small></div>
      <button class="pc icon-btn" data-mode aria-label="Oynatıcı kontrollerini değiştir" title="Oynatıcı kontrollerini değiştir">${icon('gear')}</button>
      ${queue.length > 1 ? `<button class="pc icon-btn" data-prev aria-label="Önceki">${icon('chevL')}</button><button class="pc icon-btn" data-next aria-label="Sonraki">${icon('chevR')}</button><button class="pc icon-btn" data-eps aria-label="Liste">${icon('episodes')}</button>` : ''}
    </div>
  </div>`);
  document.body.appendChild(root);
  document.body.style.overflow = 'hidden';
  let player, timer, menu, closed = false, fails = 0, noticeEl;
  const $ = (s) => root.querySelector(s);

// CATFLIX_V41_VISION

const visionModes = {
    original: ['Orijinal', 'none'],
    cinema: ['Sinema', 'brightness(1.03) contrast(1.12) saturate(1.08)'],
    vivid: ['Canli Renkler', 'brightness(1.05) contrast(1.10) saturate(1.30)'],
    natural: ['Dogal HD', 'brightness(1.02) contrast(1.06) saturate(1.03)'],
    night: ['Gece Modu', 'brightness(0.78) contrast(1.02) saturate(0.90)'],
    bright: ['Parlak', 'brightness(1.20) contrast(1.05) saturate(1.08)'],
    classic: ['Klasik Sinema', 'sepia(0.12) contrast(1.10) saturate(0.85)']
};

const visionKey = 'catflix.youtube.vision';

const visionSelect = document.createElement('select');

visionSelect.title = 'Cinema Vision V41';
visionSelect.setAttribute('aria-label', 'Goruntu modu');

visionSelect.style.cssText = `
    background:#161616;
    color:#ffffff;
    border:1px solid #ad2028;
    border-radius:8px;
    padding:8px;
    max-width:140px;
    font-size:12px;
    cursor:pointer;
`;

Object.entries(visionModes).forEach(([key, mode]) => {
    visionSelect.add(new Option(mode[0], key));
});

let visionSaved = 'original';

try {
    visionSaved = localStorage.getItem(visionKey) || 'original';
} catch {}

visionSelect.value = Object.hasOwn(visionModes, visionSaved)
    ? visionSaved : 'original';

const applyVision = () => {
    const mode = visionModes[visionSelect.value]
        || visionModes.original;

    const frame = root.querySelector('.yt-frame');

    if (frame) {
        frame.style.filter = mode[1];
    }

    try {
        localStorage.setItem(visionKey, visionSelect.value);
    } catch {}
};

visionSelect.addEventListener('change', applyVision);
visionSelect.addEventListener('click', e => e.stopPropagation());
visionSelect.addEventListener('keydown', e => e.stopPropagation());

const modeButton = root.querySelector('[data-mode]');

if (modeButton) {
    modeButton.before(visionSelect);
}

applyVision();

// CATFLIX_V41_VISION_END

  const clearNotice = () => { noticeEl?.remove(); noticeEl = null; };
  const notice = (msg) => {
    if (!noticeEl) { noticeEl = html('<div class="yt-notice" role="status"></div>'); root.appendChild(noticeEl); }
    noticeEl.textContent = msg;
  };
  const blockedView = (msg) => {
    clearNotice();
    root.querySelector('.yt-blocked')?.remove();
    const v = html(`<div class="yt-blocked"><div><div class="yt-b-ico">${icon('warn')}</div><h3>${esc(msg)}</h3>
      <p>Bu yapımı CATFLIX içinde oynatamıyoruz. İstersen hak sahibinin resmî kanalında açabilirsin.</p>
      <div class="yt-b-act"><a class="btn btn-primary" href="https://www.youtube.com/watch?v=${encodeURIComponent(cur)}" target="_blank" rel="noopener">Resmî kanalda aç ↗</a>
      <button class="btn btn-ghost" data-back>Geri dön</button></div></div></div>`);
    root.appendChild(v);
    v.querySelector('[data-back]').onclick = close;
  };

  const report = () => { try { const t = player?.getCurrentTime?.(), d = player?.getDuration?.(); if (d > 0) opts.onProgress?.(t, d, cur); } catch {} };
  const setTitle = (id) => {
    const q = queue.find((x) => x.id === id);
    if (q?.title) $('[data-t]').textContent = q.title;
  };
  // Videoyu kaldığı yerden yükler
  const load = (id, from) => {
    clearEnd();
    cur = id;
    const st = from ?? (opts.getStart?.(id) || 0);
    try { player?.loadVideoById?.(st > 5 ? { videoId: id, startSeconds: st } : id); } catch {}
    setTitle(id); opts.onChange?.(id);
    if (st > 5) resumeNote(st);
  };
  const fmt = (x) => { x = Math.floor(x); const h = Math.floor(x / 3600), m = Math.floor((x % 3600) / 60), sec = x % 60; return (h ? `${h}:${String(m).padStart(2, '0')}` : m) + ':' + String(sec).padStart(2, '0'); };
  const deck = opts.nativeControls ? null : catControls(root, () => ready ? player : null, fmt);
  const resumeNote = (st) => {
    root.querySelector('.yt-resume')?.remove();
    const n = html(`<div class="yt-resume" role="status"><span>${icon('clock')} Kaldığın yerden devam: <b>${fmt(st)}</b></span><button data-restart>Baştan başla</button></div>`);
    root.appendChild(n);
    n.querySelector('[data-restart]').onclick = () => { try { player.seekTo(0, true); player.playVideo(); } catch {} n.remove(); };
    setTimeout(() => n.remove(), 8000);
  };
  // Bitiş: dizide 10 sn geri sayımla sonraki bölüm, filmde seçim ekranı
  let endTimer;
  const clearEnd = () => { clearInterval(endTimer); root.querySelector('.yt-end')?.remove(); };
  const onEnded = () => {
    const i = queue.findIndex((x) => x.id === cur);
    const next = queue[i + 1];
    clearEnd();
    if (!next) return;
    const series = opts.series;
    let left = 10;
    const v = html(`<div class="yt-end"><div class="yt-end-card">
      <img src="${thumb(next.id, 'mqdefault')}" alt="">
      <div><small>${series ? 'Sonraki bölüm' : 'Sıradaki film'}</small><b>${esc(next.title || '')}</b>
      ${series ? `<p data-cd>${left} saniye içinde başlıyor</p>` : ''}
      <div class="yt-end-act"><button class="btn btn-red btn-sm" data-go>${icon('play')} ${series ? 'Şimdi izle' : 'İzle'}</button>
      <button class="btn btn-ghost btn-sm" data-cancel>${series ? 'İptal' : 'Kapat'}</button></div></div></div></div>`);
    root.appendChild(v);
    v.querySelector('[data-go]').onclick = () => go(1);
    v.querySelector('[data-cancel]').onclick = clearEnd;
    if (series) endTimer = setInterval(() => { left--; const c = v.querySelector('[data-cd]'); if (c) c.textContent = `${left} saniye içinde başlıyor`; if (left <= 0) go(1); }, 1000);
  };
  const go = (step) => {
    const i = queue.findIndex((x) => x.id === cur);
    const n = queue[(i + step + queue.length) % queue.length];
    if (!n) return;
    report(); load(n.id);
  };

  // Film açılışında CATFLIX jeneriği: oynatıcı arkada hazırlanır, jenerik bitince film başlar
  const withIntro = opts.intro && introPrefs.get().on;
  let introDone = !withIntro, ready = false;
  const startIfReady = () => { if (introDone && ready && !closed) { try { player.playVideo(); } catch {} } };
  if (withIntro) playIntro().then(() => { introDone = true; startIfReady(); });

  loadYT().then((YT) => {
    if (closed) return;
    const vars = { autoplay: withIntro ? 0 : 1, playsinline: 1, rel: 0, controls: opts.nativeControls ? 1 : 0, hl: 'tr', cc_lang_pref: 'tr', iv_load_policy: 3, fs: 1, origin: location.origin };
    if (opts.captionsOn) vars.cc_load_policy = 1;
    if (opts.startAt > 5) vars.start = Math.floor(opts.startAt);
    if (opts.list) { vars.listType = 'playlist'; vars.list = opts.list; if (opts.listIndex > 0) vars.index = opts.listIndex; }
    player = new YT.Player($('[data-yt]'), {
      host: 'https://www.youtube-nocookie.com', width: '100%', height: '100%', videoId: opts.list ? undefined : cur, playerVars: vars,
      events: {
        onReady: () => { ready = true; startIfReady(); if (!opts.switchingMode && opts.startAt > 5) setTimeout(() => resumeNote(opts.startAt), withIntro ? 4300 : 300); },
        onStateChange: (e) => {
          if (e.data === YT.PlayerState.PLAYING) { fails = 0; clearNotice(); }
          if (e.data === YT.PlayerState.ENDED) { report(); if (!sleepAtEnd() && queue.length > 1) onEnded(); }
          if (e.data === YT.PlayerState.PAUSED) report();
          if (opts.list && e.data === YT.PlayerState.PLAYING) { const vid = player.getVideoData?.()?.video_id; if (vid && vid !== cur) { cur = vid; opts.onChange?.(vid); const t = player.getVideoData()?.title; if (t) $('[data-t]').textContent = t; } }
        },
        onError: (e) => {
          const blocked = e.data === 100 || e.data === 101 || e.data === 150;
          opts.onBad?.(cur);
          fails++;
          // oynatılamayan video kuyruktan çıkarılır; üst üste bildirim yerine tek bir durum mesajı gösterilir
          const i = queue.findIndex((x) => x.id === cur);
          if (blocked && i >= 0 && queue.length > 1 && fails < 4) {
            notice(e.data === 100 ? 'Bu video kaldırılmış, sıradakine geçiliyor…' : 'Bu video başka sitelerde oynatılamıyor, sıradakine geçiliyor…');
            const next = queue[(i + 1) % queue.length];
            queue.splice(i, 1);
            setTimeout(() => { if (closed || !next) return; load(next.id); }, 900);
            return;
          }
          blockedView(e.data === 100 ? 'Video kaldırılmış veya gizli.' : blocked ? 'Hak sahibi bu videonun yalnızca kendi kanalında izlenmesine izin veriyor.' : 'Video oynatılamadı.');
        },
      },
    });
    timer = setInterval(report, 10000);
  }).catch((e) => { toast(e.message, 'err'); });
  setTitle(cur);

  let replacement;
  const yst = () => { try { return player.getPlayerState(); } catch { return -1; } };
  const offExtras = attachExtras({ root, before: $('[data-mode]'), media: () => ({ yt: cur, title: $('[data-t]').textContent || opts.title || '', sub: opts.channel || '' }),
    time: () => { try { return player.getCurrentTime() || 0; } catch { return 0; } }, paused: () => ![1, 3].includes(yst()), live: () => false,
    play: () => { try { player.playVideo(); } catch {} }, pause: () => { try { player.pauseVideo(); } catch {} }, seek: (t) => { try { player.seekTo(t, true); } catch {} }, volume: (x) => { try { player.setVolume(x * 100); } catch {} }, close: () => close() });
  const close = (switching = false) => {
    deck?.destroy();
    if (closed) return; closed = true; offExtras();
    report(); clearInterval(timer); clearInterval(endTimer);
    try { player?.destroy?.(); } catch {}
    root.remove(); document.body.style.overflow = '';
    document.removeEventListener('keydown', onKey);
    if (switching !== true) opts.onClose?.();
  };
  const onKey = (e) => { if (e.key === 'Escape') { if (!document.fullscreenElement) close(); return; }
    if (e.target.closest?.('input,select,textarea,button') || e.ctrlKey || e.altKey || e.metaKey) return;
    const action = { ' ':'play', arrowleft:'rewind', arrowright:'forward', m:'mute', f:'full' }[e.key.toLowerCase()];
    if (action && deck) { e.preventDefault(); deck.command(action); return; }
    if (e.key.toLowerCase() === 'n' && queue.length > 1) go(1); };
  document.addEventListener('keydown', onKey);
  $('[data-mode]').onclick = () => {
    const startAt = player?.getCurrentTime?.() ?? opts.startAt;
    const playerIndex = player?.getPlaylistIndex?.() ?? 0;
    close(true);
    replacement = openYouTube({...opts, id:cur, startAt, intro:false, nativeControls:!opts.nativeControls,
      listIndex: playerIndex, switchingMode:true});
  };
  $('[data-close]').onclick = close;
  $('[data-next]')?.addEventListener('click', () => go(1));
  $('[data-prev]')?.addEventListener('click', () => go(-1));
  $('[data-eps]')?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (menu) { menu.remove(); menu = null; return; }
    menu = html(`<div class="p-menu yt-menu"><h4>${esc(opts.channel || 'Liste')}</h4>${queue.map((q) => `<button class="yt-item ${q.id === cur ? 'on' : ''}" data-id="${esc(q.id)}"><img src="${thumb(q.id, 'mqdefault')}" alt="" loading="lazy"><span>${esc(q.title || '…')}</span></button>`).join('')}</div>`);
    root.appendChild(menu);
    menu.onclick = (ev) => { const b = ev.target.closest('[data-id]'); if (!b) return; report(); load(b.dataset.id); menu.remove(); menu = null; };
    menu.querySelector('.on')?.scrollIntoView({ block: 'center' });
  });
  return { close: () => replacement ? replacement.close() : close() };
}
