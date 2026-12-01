// Filmler / Diziler / kategori sayfaları — sonsuz kaydırmalı ızgara
import { list, genres } from '../core/tmdb.js';
import { ROWS, loadRow } from '../core/rows.js';
import { esc, icon, lazy } from '../core/utils.js';
import { gridHTML, bindCards, rowFromKey, isKids, skeletonCards } from '../ui/components.js';
import { store } from '../core/store.js';

const SORTS = [['popularity.desc', 'Popülerlik'], ['vote_average.desc', 'Puan'], ['primary_release_date.desc', 'En yeni'], ['revenue.desc', 'Hasılat']];

export async function render(view, { kind, genre, row }, query) {
  bindCards(view);
  if (row) return rowPage(view, row);
  const g = await genres();
  const kids = isKids();
  let gl = kind === 'movie' ? g.movie : g.tv;
  if (kids) gl = gl.filter((x) => [16, 10751, 10762, 12, 14, 35].includes(x.id));
  let sort = query.sirala || 'popularity.desc';
  const title = kind === 'movie' ? 'Filmler' : 'Diziler';
  const gname = genre ? gl.find((x) => x.id === +genre)?.name : '';
  view.innerHTML = `<div class="page">
    <h1 class="page-title">${esc(gname ? `${gname} ${title}` : title)}</h1>
    <p class="page-sub">${kind === 'movie' ? 'Yerli ve yabancı binlerce film arasında keşfe çık.' : 'Yerli ve yabancı diziler, sezonlar ve bölümler.'}</p>
    <div class="chips-scroll" style="margin-bottom:14px">
      <a class="chip ${!genre ? 'active' : ''}" href="#/${kind === 'movie' ? 'filmler' : 'diziler'}">Tümü</a>
      ${gl.map((x) => `<a class="chip ${+genre === x.id ? 'active' : ''}" href="#/tur/${kind}/${x.id}">${esc(x.name)}</a>`).join('')}
    </div>
    <div class="filters"><label class="note" style="margin:0">Sırala:</label><select class="select" data-sort>${SORTS.map(([v, l]) => `<option value="${v}" ${v === sort ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <label class="switch"><input type="checkbox" data-tr><span class="sl"></span>Sadece Türk yapımları</label></div>
    <div class="grid" data-grid></div><div data-sentinel style="height:40px"></div>
  </div>`;
  const grid = view.querySelector('[data-grid]');
  let page = 0, total = 1, busy = false, onlyTr = false;
  const params = () => {
    const p = { sort_by: kind === 'tv' && sort.startsWith('primary_release_date') ? 'first_air_date.desc' : sort, 'vote_count.gte': sort === 'vote_average.desc' ? 300 : 20 };
    if (genre) p.with_genres = genre;
    else if (kids) p.with_genres = kind === 'movie' ? '10751|16' : '10762|16';
    if (kids && kind === 'movie') Object.assign(p, { certification_country: 'US', 'certification.lte': 'PG' });
    if (onlyTr) { p.with_origin_country = 'TR'; p['vote_count.gte'] = 0; }
    if (sort.includes('release_date')) p[kind === 'tv' ? 'first_air_date.lte' : 'primary_release_date.lte'] = new Date().toISOString().slice(0, 10);
    return p;
  };
  const more = async () => {
    if (busy || page >= total) return; busy = true;
    grid.insertAdjacentHTML('beforeend', `<span data-sk style="display:contents">${skeletonCards(6)}</span>`);
    try {
      const r = await list(`/discover/${kind}`, { ...params(), page: page + 1 }, kind);
      page = r.page; total = Math.min(r.totalPages, 500);
      grid.querySelector('[data-sk]')?.remove();
      grid.insertAdjacentHTML('beforeend', gridHTML(r.items));
      lazy(grid);
      if (!r.items.length && page === 1) grid.innerHTML = '<div class="empty" style="grid-column:1/-1">Sonuç bulunamadı.</div>';
    } catch { grid.querySelector('[data-sk]')?.remove(); }
    busy = false;
  };
  const reset = () => { page = 0; total = 1; grid.innerHTML = ''; more(); };
  view.querySelector('[data-sort]').onchange = (e) => { sort = e.target.value; reset(); };
  view.querySelector('[data-tr]').onchange = (e) => { onlyTr = e.target.checked; reset(); };
  const io = new IntersectionObserver((en) => en[0].isIntersecting && more(), { rootMargin: '800px' });
  io.observe(view.querySelector('[data-sentinel]'));
  return () => io.disconnect();
}

async function rowPage(view, key) {
  const r = ROWS[key];
  if (!r) { view.innerHTML = '<div class="page"><div class="empty">Kategori bulunamadı.</div></div>'; return; }
  view.innerHTML = `<div class="page"><h1 class="page-title">${esc(r.label)}</h1>${r.note ? `<p class="page-sub">${esc(r.note)}</p>` : '<p class="page-sub"></p>'}<div class="grid" data-grid></div><div data-sentinel style="height:40px"></div></div>`;
  const grid = view.querySelector('[data-grid]');
  let page = 0, total = 1, busy = false;
  const more = async () => {
    if (busy || page >= total) return; busy = true;
    try {
      const res = await loadRow(key, page + 1);
      page = res.page || 1; total = r.custom ? 1 : Math.min(res.totalPages || 1, 500);
      grid.insertAdjacentHTML('beforeend', gridHTML(res.items, { rank: 0 }));
      lazy(grid);
    } catch {}
    busy = false;
  };
  const io = new IntersectionObserver((en) => en[0].isIntersecting && more(), { rootMargin: '800px' });
  io.observe(view.querySelector('[data-sentinel]'));
  return () => io.disconnect();
}
