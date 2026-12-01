// CATFLIX çerçevesinde resmî YouTube oynatıcısı (hak sahibinin kanalından yayın)
import { esc, icon, html, toast } from '../core/utils.js';
import { loadYT, thumb, videoTitle, cleanTitle } from '../core/yt.js';

/**
 * openYouTube({ id, list, title, channel, startAt, queue:[{id,title}], onProgress(t,d), onChange(id), onClose })
 * list: tek video yerine tüm oynatma listesini oynatmak için (yedek mod)
 */
export function openYouTube(opts) {
  let cur = opts.id;
  const queue = opts.queue || [];
  const root = html(`<div class="player yt-player" tabindex="-1">
    <div class="yt-frame"><div data-yt></div></div>
    <div class="yt-top">
      <button class="pc icon-btn" data-close aria-label="Geri">${icon('back')}</button>
      <div class="p-title"><b data-t>${esc(opts.title || '')}</b><small>${esc(opts.channel || '')} · Resmî kanal</small></div>
      ${queue.length > 1 ? `<button class="pc icon-btn" data-prev aria-label="Önceki">${icon('chevL')}</button><button class="pc icon-btn" data-next aria-label="Sonraki">${icon('chevR')}</button><button class="pc icon-btn" data-eps aria-label="Liste">${icon('episodes')}</button>` : ''}
      <span class="brand-word desk-only" style="font-size:20px"><b>CAT</b><i>FLIX</i></span>
    </div>
  </div>`);
  document.body.appendChild(root);
  document.body.style.overflow = 'hidden';
  let player, timer, menu, closed = false;
  const $ = (s) => root.querySelector(s);

  const report = () => { try { const t = player?.getCurrentTime?.(), d = player?.getDuration?.(); if (d > 0) opts.onProgress?.(t, d, cur); } catch {} };
  const setTitle = (id) => {
    const q = queue.find((x) => x.id === id);
    if (q?.title) $('[data-t]').textContent = q.title;
    else videoTitle(id).then((t) => { if (t) $('[data-t]').textContent = cleanTitle(t); });
  };
  const go = (step) => {
    const i = queue.findIndex((x) => x.id === cur);
    const n = queue[(i + step + queue.length) % queue.length];
    if (!n) return;
    report(); cur = n.id; player?.loadVideoById?.(n.id); setTitle(n.id); opts.onChange?.(n.id);
  };

  loadYT().then((YT) => {
    if (closed) return;
    const vars = { autoplay: 1, playsinline: 1, rel: 0, modestbranding: 1, hl: 'tr', cc_lang_pref: 'tr', iv_load_policy: 3, fs: 1, origin: location.origin };
    if (opts.startAt > 5) vars.start = Math.floor(opts.startAt);
    if (opts.list) { vars.listType = 'playlist'; vars.list = opts.list; }
    player = new YT.Player($('[data-yt]'), {
      host: 'https://www.youtube-nocookie.com', width: '100%', height: '100%', videoId: opts.list ? undefined : cur, playerVars: vars,
      events: {
        onStateChange: (e) => {
          if (e.data === YT.PlayerState.ENDED && queue.length > 1) go(1);
          if (e.data === YT.PlayerState.PAUSED) report();
          if (opts.list && e.data === YT.PlayerState.PLAYING) { const vid = player.getVideoData?.()?.video_id; if (vid && vid !== cur) { cur = vid; opts.onChange?.(vid); const t = player.getVideoData()?.title; if (t) $('[data-t]').textContent = t; } }
        },
        onError: (e) => {
          const msg = e.data === 101 || e.data === 150 ? 'Hak sahibi bu videonun başka sitelerde oynatılmasına izin vermiyor.' : e.data === 100 ? 'Video kaldırılmış veya gizli.' : 'Video oynatılamadı.';
          toast(msg, 'err');
          if (queue.length > 1 && (e.data === 100 || e.data === 101 || e.data === 150)) setTimeout(() => go(1), 1200);
        },
      },
    });
    timer = setInterval(report, 10000);
  }).catch((e) => { toast(e.message, 'err'); });
  setTitle(cur);

  const close = () => {
    if (closed) return; closed = true;
    report(); clearInterval(timer);
    try { player?.destroy?.(); } catch {}
    root.remove(); document.body.style.overflow = '';
    document.removeEventListener('keydown', onKey);
    opts.onClose?.();
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); if (e.key.toLowerCase() === 'n' && queue.length > 1) go(1); };
  document.addEventListener('keydown', onKey);
  $('[data-close]').onclick = close;
  $('[data-next]')?.addEventListener('click', () => go(1));
  $('[data-prev]')?.addEventListener('click', () => go(-1));
  $('[data-eps]')?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (menu) { menu.remove(); menu = null; return; }
    menu = html(`<div class="p-menu yt-menu"><h4>${esc(opts.channel || 'Liste')}</h4>${queue.map((q) => `<button class="yt-item ${q.id === cur ? 'on' : ''}" data-id="${esc(q.id)}"><img src="${thumb(q.id, 'mqdefault')}" alt="" loading="lazy"><span>${esc(q.title || '…')}</span></button>`).join('')}</div>`);
    root.appendChild(menu);
    menu.onclick = (ev) => { const b = ev.target.closest('[data-id]'); if (!b) return; report(); cur = b.dataset.id; player?.loadVideoById?.(cur); setTitle(cur); opts.onChange?.(cur); menu.remove(); menu = null; };
    menu.querySelector('.on')?.scrollIntoView({ block: 'center' });
  });
  return { close };
}
