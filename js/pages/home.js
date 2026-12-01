// Ana sayfa: sinematik banner, kişisel satırlar, 29 kategori, haftanın filmi
import { store } from '../core/store.js';
import { list, tmdb, backdrop, poster, logoImg, genreNames, videos } from '../core/tmdb.js';
import { ROWS, HOME_ORDER, KIDS_ORDER, loadRow } from '../core/rows.js';
import { esc, icon, html, year, isMobile } from '../core/utils.js';
import { rowEl, rowFromKey, bindCards, titleHref, requireLogin, isKids, remember } from '../ui/components.js';
import { openTrailer } from '../ui/trailer.js';
import { appendFreeRows } from './free.js';

export function catalogItems() {
  return Object.values(store.catalog).filter((e) => !e.hidden).map((e) => ({
    key: e.key, id: e.id, type: e.type, kind: e.kind, title: e.title, poster: e.poster, backdrop: e.backdrop, date: e.date || '', vote: e.vote || 0,
    genres: e.genres || [], overview: e.overview || '', custom: e.type === 'custom', createdAt: e.createdAt,
  }));
}

export async function render(view) {
  const kids = isKids();
  const cfg = store.config || {};
  const hero = html(`<section class="hero"><div class="hero-stage"></div><div class="hero-dots"></div></section>`);
  const rows = html(`<div class="rows"></div>`);
  view.append(hero, rows);
  bindCards(view);

  // ---------- Banner ----------
  let slides = [];
  const featuredKeys = cfg.featured || [];
  const featuredFromCatalog = featuredKeys.map((k) => store.catalog[k]).filter(Boolean);
  try {
    const src = kids ? await loadRow('kidsAnim') : await list('/trending/movie/week');
    slides = [...featuredFromCatalog.map((e) => ({ ...e, genres: e.genres || [] })), ...src.items.filter((x) => x.backdrop && x.overview)].slice(0, 6);
  } catch (e) {
    slides = featuredFromCatalog;
    if (!slides.length) throw e;
  }
  let timer, cur = 0;
  const stage = hero.querySelector('.hero-stage');
  const dots = hero.querySelector('.hero-dots');
  stage.innerHTML = slides.map((s, i) => `<div class="hero-slide${i === 0 ? ' active' : ''}" data-i="${i}">
      <img class="hero-bg" ${i === 0 ? 'fetchpriority="high"' : ''} src="${backdrop(s.backdrop, 'original')}" alt="">
      <img class="hero-poster" src="${poster(s.poster, 'w780')}" alt="" ${i === 0 ? '' : 'loading="lazy"'}>
      <div class="hero-content">
        <div class="hero-kicker">${i === 0 && !featuredFromCatalog.length ? 'Bu hafta #1' : featuredFromCatalog.includes(s) ? 'CATFLIX Seçkisi' : `Öne Çıkan · #${i + 1}`}</div>
        <h1 class="hero-title" data-title>${esc(s.title)}</h1>
        <div class="hero-meta">${s.vote ? `<span class="score">${icon('star')} ${Number(s.vote).toFixed(1)}</span>` : ''}<span>${year(s.date)}</span><span class="pill">${s.type === 'tv' ? 'Dizi' : 'Film'}</span>${genreNames(s.genres, 3).map((g) => `<span>${esc(g)}</span>`).join('')}</div>
        <p class="hero-overview">${esc(s.overview)}</p>
        <div class="hero-actions">
          <a class="btn btn-primary" href="${titleHref(s)}?oynat=1">${icon('play')} ${store.catalogEntry(s.key)?.stream?.url ? 'İzle' : 'Fragman'}</a>
          <a class="btn btn-ghost" href="${titleHref(s)}">${icon('info')} Detaylar</a>
          <button class="btn btn-round ${store.inList('watchlist', s.key) ? 'on' : ''}" data-list="${i}" aria-label="Listeme ekle">${icon(store.inList('watchlist', s.key) ? 'check' : 'plus')}</button>
        </div>
      </div></div>`).join('');
  remember(slides);
  dots.innerHTML = slides.map((_, i) => `<button class="${i === 0 ? 'active' : ''}" aria-label="Slayt ${i + 1}"></button>`).join('');
  const loadLogo = async (i) => {
    const s = slides[i]; if (!s || s.custom || s._logo !== undefined || !s.type || s.type === 'custom') return;
    s._logo = null;
    try {
      const d = await tmdb(`/${s.type}/${s.id}/images`, { include_image_language: 'tr,en,null' });
      const lg = (d.logos || []).sort((a, b) => (b.iso_639_1 === 'tr') - (a.iso_639_1 === 'tr') || b.vote_average - a.vote_average)[0];
      if (lg) {
        const t = stage.querySelector(`[data-i="${i}"] [data-title]`);
        const im = new Image(); im.className = 'hero-logo'; im.alt = s.title; im.src = logoImg(lg.file_path);
        im.onload = () => t.replaceWith(im);
      }
    } catch {}
  };
  const go = (i) => {
    cur = (i + slides.length) % slides.length;
    stage.querySelectorAll('.hero-slide').forEach((el, j) => el.classList.toggle('active', j === cur));
    dots.querySelectorAll('button').forEach((el, j) => el.classList.toggle('active', j === cur));
    loadLogo(cur);
  };
  const auto = () => { clearInterval(timer); if (slides.length > 1) timer = setInterval(() => go(cur + 1), 8000); };
  dots.onclick = (e) => { const b = e.target.closest('button'); if (b) { go([...dots.children].indexOf(b)); auto(); } };
  stage.addEventListener('click', (e) => {
    const b = e.target.closest('[data-list]'); if (!b) return;
    if (!requireLogin()) return;
    const on = store.toggle('watchlist', slides[+b.dataset.list]);
    b.classList.toggle('on', on); b.innerHTML = icon(on ? 'check' : 'plus');
  });
  // Mobil: kaydırma hareketi ile slayt değiştirme
  let sx = 0;
  stage.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; }, { passive: true });
  stage.addEventListener('touchend', (e) => { const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) { go(cur + (dx < 0 ? 1 : -1)); auto(); } });
  loadLogo(0); auto();

  // ---------- Satırlar ----------
  const add = (el) => el && rows.appendChild(el);
  const cw = store.continueWatching();
  if (cw.length) add(rowEl({ title: `${store.profile.name} için İzlemeye Devam Et`, items: cw.map((c) => ({ ...c, progress: { ...c.progress, label: c.progress.season ? `S${c.progress.season} B${c.progress.episode}` : '' } })), wide: true }));

  const cat = catalogItems().filter((x) => !kids || x.kidsSafe);
  if (cat.length) add(rowEl({ title: 'CATFLIX\'te İzlenebilir', items: cat.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)), tag: 'YENİ' }));

  // Ücretsiz ve yasal izlenebilen içerikler (resmî kanallar) — en üstte
  const freeBox = html('<div></div>'); add(freeBox);
  appendFreeRows(freeBox, { kidsOnly: kids });

  if (kids) {
    KIDS_ORDER.forEach((k) => add(rowFromKey(k)));
    return () => clearInterval(timer);
  }

  // Kişiselleştirme
  const hist = store.profile?.history || [];
  const favs = store.profile?.favorites || [];
  const seeds = [...hist, ...favs].filter((x) => x.type === 'movie' || x.type === 'tv');
  if (seeds.length) {
    add(rowEl({ title: 'Sana Özel', loader: async () => {
      const picks = seeds.slice(0, 4);
      const res = await Promise.allSettled(picks.map((s) => list(`/${s.type}/${s.id}/recommendations`, {}, s.type)));
      const seen = new Set(seeds.map((s) => s.key)); const out = [];
      res.forEach((r) => r.status === 'fulfilled' && r.value.items.forEach((x) => { if (!seen.has(x.key)) { seen.add(x.key); out.push(x); } }));
      return out.sort((a, b) => b.popularity - a.popularity);
    } }));
    const last = seeds[0];
    add(rowEl({ title: `"${last.title}" İzlediğin İçin`, loader: () => list(`/${last.type}/${last.id}/similar`, {}, last.type) }));
  }

  const order = (cfg.rowOrder?.length ? cfg.rowOrder.filter((k) => ROWS[k] || k.startsWith('custom:')) : HOME_ORDER);
  const missing = HOME_ORDER.filter((k) => !order.includes(k));
  const hidden = new Set(cfg.hiddenRows || []);
  const customRows = Object.fromEntries((cfg.customRows || []).map((r) => [`custom:${r.id}`, r]));
  const fullOrder = [...order, ...missing, ...Object.keys(customRows).filter((k) => !order.includes(k))];
  let i = 0;
  for (const k of fullOrder) {
    if (hidden.has(k)) continue;
    if (k.startsWith('custom:')) {
      const r = customRows[k];
      if (r?.items?.length) add(rowEl({ title: r.title, items: r.items }));
    } else add(rowFromKey(k, { wide: false }));
    i++;
    if (i === 3) {
      add(rowEl({ title: 'Bu Hafta Trend', rowKey: 'trending', rank: true }));
      add(spotlights(cfg));
    }
    if (i === 8) {
      add(rowEl({ title: 'Popüler Olanlar', rowKey: 'popularAll' }));
      if (seeds.length) add(forYouRow(seeds));
    }
  }
  return () => clearInterval(timer);
}

// Geçmişteki en sık türlere göre "Senin İçin Seçtiklerimiz"
function forYouRow(seeds) {
  const count = {};
  seeds.forEach((s) => (s.genres || []).forEach((g) => { count[g] = (count[g] || 0) + 1; }));
  const top = Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, 2).map((x) => x[0]);
  if (!top.length) return null;
  return rowEl({ title: 'Senin İçin Seçtiklerimiz', loader: () => list('/discover/movie', { with_genres: top.join(','), sort_by: 'vote_average.desc', 'vote_count.gte': 800 }, 'movie') });
}

// Haftanın filmi ve günün önerisi
function spotlights(cfg) {
  const el = html(`<div class="spotlights"></div>`);
  const now = new Date();
  const week = Math.floor((now - new Date(now.getFullYear(), 0, 1)) / 604800000);
  const doy = Math.floor((now - new Date(now.getFullYear(), 0, 0)) / 86400000);
  Promise.all([
    cfg.weekPick ? Promise.resolve(cfg.weekPick) : list('/movie/top_rated', { page: 1 + (week % 5) }, 'movie').then((r) => r.items.filter((x) => x.backdrop)[week % 10]),
    cfg.dayPick ? Promise.resolve(cfg.dayPick) : list('/trending/all/day').then((r) => r.items.filter((x) => x.backdrop)[doy % 10]),
  ]).then(([w, d]) => {
    el.innerHTML = [[w, 'Haftanın Filmi'], [d, 'Günün Önerisi']].filter(([x]) => x).map(([x, label]) => `
      <a class="spot" href="${titleHref(x)}"><img src="${backdrop(x.backdrop, 'w1280')}" alt="" loading="lazy">
      <div class="spot-body"><div class="hero-kicker">${label}</div><h3>${esc(x.title)}</h3><p>${esc(x.overview || '')}</p></div></a>`).join('');
  }).catch(() => el.remove());
  return el;
}
