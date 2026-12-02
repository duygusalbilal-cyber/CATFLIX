// CATFLIX — kart, satır ve ortak arayüz bileşenleri
import { esc, icon, html, lazy, year, isMobile, toast, $$ } from '../core/utils.js';
import { poster as posterUrl, backdrop as bdUrl, genreNames } from '../core/tmdb.js';
import { store } from '../core/store.js';
import { loadRow, ROWS } from '../core/rows.js';
import { hasStream as hasStreamFn } from '../core/catalog.js';
import { GENRE_LABELS } from '../core/library.js';
export const fmtDur = (sec) => { const m = Math.round(sec / 60); return m >= 60 ? `${Math.floor(m / 60)} sa ${m % 60 ? (m % 60) + ' dk' : ''}`.trim() : `${m} dk`; };

export const titleHref = (it) => ({
  yt: () => `#/yt/${it.col}/${it.id}`, ytlist: () => `#/yt/${it.col}/liste`, vod: () => `#/f/${encodeURIComponent(it.id)}`,
  media: () => `#/oynat/media/${encodeURIComponent(it.id)}`, live: () => `#/oynat/live/${encodeURIComponent(it.id)}`,
  custom: () => `#/icerik/${it.id}`, tv: () => `#/dizi/${it.id}`, cine: () => `#/sinema/${it.id}`,
}[it.type] || (() => `#/film/${it.id}`))();

export function requireLogin(msg = 'Bu özelliği kullanmak için giriş yapın.') {
  if (store.user && store.profile) return true;
  toast(msg);
  location.hash = store.user ? '#/profiller' : `#/giris?r=${encodeURIComponent(location.hash)}`;
  return false;
}

export function cardHTML(it, { rank, progress, wide, showInfo } = {}) {
  const img = wide ? (bdUrl(it.backdrop, 'w780') || posterUrl(it.poster, 'w500')) : (posterUrl(it.poster, 'w342') || bdUrl(it.backdrop, 'w780'));
  const typeLbl = ({ dizi: 'Dizi', cizgi: 'Çizgi Film', belgesel: 'Belgesel', film: 'Film' }[it.kind]) || (it.type === 'tv' || it.series ? 'Dizi' : 'Film');
  const free = it.type === 'yt' || it.type === 'vod' || it.type === 'media';
  const licBadge = it.type === 'vod' || it.type === 'media' ? (/public|kamu|cc0|mark/i.test(it.license || '') ? 'Kamu malı' : it.license ? 'Açık lisans' : '') : '';
  const g = (it.type === 'vod' ? (it.genres || []).slice(0, 2).map((x) => GENRE_LABELS[x]).filter(Boolean) : genreNames(it.genres, 2)).join(' · ');
  const hasStream = hasStreamFn(store.catalogEntry(it.key));
  const inList = store.inList('watchlist', it.key);
  const pct = progress && progress.d ? Math.min(100, (progress.t / progress.d) * 100) : 0;
  return `<article class="card${wide ? ' wide' : ''}${showInfo ? ' show-info' : ''}" data-key="${esc(it.key)}" ${it.col ? `data-col="${esc(it.col)}"` : ''} data-href="${titleHref(it)}" tabindex="0" role="link" aria-label="${esc(it.title)}">
    <div class="poster-wrap">
      ${img ? `<img class="poster" data-src="${esc(img)}" alt="${esc(it.title)}" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : `<div class="noimg"><span>${esc(it.title)}</span></div>`}
      <div class="badges">${hasStream ? '<span class="pill red">İzle</span>' : ''}${it.type === 'yt' ? '<span class="pill red">Ücretsiz</span>' : ''}${licBadge ? `<span class="pill">${licBadge}</span>` : ''}${it.badge ? `<span class="pill gold">${esc(it.badge)}</span>` : ''}${it.runtime && wide ? `<span class="pill">${fmtDur(it.runtime)}</span>` : ''}</div>
      ${rank ? `<span class="rank">${rank}</span>` : ''}
      ${pct ? `<div class="progress"><i style="width:${pct}%"></i></div>` : ''}
    </div>
    <div class="hover-panel">
      <div class="hp-actions">
        <button class="mini play" data-act="play" aria-label="Oynat">${icon('play')}</button>
        <button class="mini ${inList ? 'on' : ''}" data-act="list" aria-label="Listeme ekle">${icon(inList ? 'check' : 'plus')}</button>
        <button class="mini" data-act="info" aria-label="Detaylar" style="margin-left:auto">${icon('chevD')}</button>
      </div>
      <div class="hp-title">${esc(it.title)}</div>
      <div class="hp-meta">${it.vote ? `<span class="score">${icon('star')}${it.vote.toFixed(1)}</span>` : ''}<span>${year(it.date)}</span><span class="pill">${typeLbl}</span>${it.runtime ? `<span>${fmtDur(it.runtime)}</span>` : ''}</div>
      ${g ? `<div class="hp-meta">${esc(g)}</div>` : ''}
      ${it.overview && !wide ? `<div class="hp-ov">${esc(it.overview)}</div>` : ''}
    </div>
    <div class="card-info"><div class="card-title">${esc(it.title)}</div><div class="card-sub">${it.vote ? `<span class="score">${icon('star')}${it.vote.toFixed(1)}</span>` : ''}<span>${year(it.date)}</span>${progress?.label ? `<span>${esc(progress.label)}</span>` : ''}</div></div>
  </article>`;
}

export const skeletonCards = (n = 8, wide) => Array.from({ length: n }, () => `<div class="card sk${wide ? ' wide' : ''}"><div class="poster-wrap"></div></div>`).join('');

// Kart tıklamaları (olay yetkilendirme ile tüm sayfa için tek dinleyici)
export function bindCards(root) {
  root.addEventListener('click', (e) => {
    const card = e.target.closest('.card[data-href]');
    if (!card) return;
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'list') {
      e.stopPropagation();
      if (!requireLogin()) return;
      const it = cardItem(card);
      const added = store.toggle('watchlist', it);
      $$(`.card[data-key="${CSS.escape(it.key)}"] [data-act="list"]`).forEach((b) => { b.classList.toggle('on', added); b.innerHTML = icon(added ? 'check' : 'plus'); });
      toast(added ? 'Listene eklendi' : 'Listenden çıkarıldı', 'ok');
      return;
    }
    if (act === 'play') { e.stopPropagation(); location.hash = card.dataset.href + '?oynat=1'; return; }
    location.hash = card.dataset.href;
  });
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.matches('.card[data-href]')) location.hash = e.target.dataset.href;
  });
}
const itemCache = new Map();
export const remember = (items) => items.forEach((i) => itemCache.set(i.key, i));
const cardItem = (card) => itemCache.get(card.dataset.key) || { key: card.dataset.key };

// Yatay kaydırılabilir satır
export function rowEl({ title, items, loader, rowKey, rank, wide, more, tag, note, emptyText, onItems, filter }) {
  const el = html(`<section class="row">
    <div class="row-head"><h2 class="row-title">${esc(title)}${tag ? ` <span class="pill red tag">${esc(tag)}</span>` : ''}${note ? ` <span class="pill tag">${esc(note)}</span>` : ''}</h2>
    ${more ? `<a class="row-more" href="${more}">Tümünü Gör ${icon('chevR').replace('<svg', '<svg style="width:16px;height:16px"')}</a>` : ''}</div>
    <button class="row-arrow left" aria-label="Geri">${icon('chevL')}</button>
    <div class="row-track">${skeletonCards(8, wide)}</div>
    <button class="row-arrow right" aria-label="İleri">${icon('chevR')}</button>
  </section>`);
  const track = el.querySelector('.row-track');
  const scroll = (dir) => track.scrollBy({ left: dir * track.clientWidth * 0.85, behavior: 'smooth' });
  el.querySelector('.row-arrow.left').onclick = () => scroll(-1);
  el.querySelector('.row-arrow.right').onclick = () => scroll(1);
  const fill = (list) => {
    if (filter) list = list.filter(filter);
    remember(list);
    if (!list.length) {
      if (emptyText) track.innerHTML = `<div class="empty" style="width:100%">${esc(emptyText)}</div>`;
      else el.remove();
      return;
    }
    track.innerHTML = list.map((it, i) => cardHTML(it, { rank: rank ? i + 1 : 0, wide, progress: it.progress })).join('');
    lazy(track);
    onItems?.(list, track);
  };
  if (items) fill(items);
  else {
    const withTimeout = (p) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('Zaman aşımı')), 20000))]);
    const run = () => withTimeout(loader ? loader() : loadRow(rowKey)).then((r) => fill((r.items || r).slice(0, rank ? 10 : 20))).catch((e) => {
      console.warn(title, e);
      track.innerHTML = `<div class="empty" style="width:100%">Bu bölüm şu anda yüklenemedi. <button class="link" data-retry>Tekrar dene</button></div>`;
      track.querySelector('[data-retry]').onclick = () => { track.innerHTML = skeletonCards(8, wide); run(); };
    });
    // Performans: satır görünür alana yaklaşınca yükle
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((en) => { if (en[0].isIntersecting) { io.disconnect(); run(); } }, { rootMargin: '600px 0px' });
      requestAnimationFrame(() => io.observe(el));
    } else run();
  }
  return el;
}

export function rowFromKey(key, opts = {}) {
  const r = ROWS[key];
  return rowEl({ title: r.label, rowKey: key, rank: r.rank, tag: r.tag, note: r.note, more: r.more || `#/kategori/${key}`, ...opts });
}

export function gridHTML(items, opts = {}) {
  remember(items);
  return items.map((it) => cardHTML(it, { showInfo: true, ...opts })).join('');
}

export function emptyState(iconName, title, text, action = '') {
  return `<div class="empty">${icon(iconName)}<h3>${esc(title)}</h3><p>${esc(text)}</p>${action}</div>`;
}

export function needKeyNotice() {
  return `<div class="page"><div class="setup">${emptyState('key', 'TMDB bağlantısı gerekli', 'Film ve dizi bilgileri TMDB üzerinden alınır. Devam etmek için kurulumu tamamlayın.', '<a class="btn btn-red" href="#/kurulum" style="margin-top:12px">Kuruluma git</a>')}</div></div>`;
}

export const isKids = () => !!store.profile?.kids;

export function shareTitle(title, url = location.href) {
  const text = `${title} — CATFLIX'te keşfet`;
  if (navigator.share) { navigator.share({ title, text, url }).catch(() => {}); return; }
  const u = encodeURIComponent(url), t = encodeURIComponent(text);
  import('../core/utils.js').then(({ openModal }) => {
    const m = openModal(`<h2>Paylaş</h2>
      <div class="filters">
        <a class="btn btn-outline btn-sm" target="_blank" rel="noopener" href="https://wa.me/?text=${t}%20${u}">WhatsApp</a>
        <a class="btn btn-outline btn-sm" target="_blank" rel="noopener" href="https://twitter.com/intent/tweet?text=${t}&url=${u}">X (Twitter)</a>
        <a class="btn btn-outline btn-sm" target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u=${u}">Facebook</a>
        <a class="btn btn-outline btn-sm" target="_blank" rel="noopener" href="https://t.me/share/url?url=${u}&text=${t}">Telegram</a>
      </div>
      <div class="field"><label>Bağlantı</label><input class="input" readonly value="${esc(url)}"></div>
      <div class="modal-actions"><button class="btn btn-red btn-sm" data-copy>${icon('link')} Bağlantıyı kopyala</button></div>`);
    m.el.querySelector('[data-copy]').onclick = () => navigator.clipboard.writeText(url).then(() => { toast('Bağlantı kopyalandı', 'ok'); m.close(); });
  });
}

export { isMobile };
