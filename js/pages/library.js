// Filmler / Diziler / Belgeseller — izlenebilir kütüphane (API anahtarı gerektirmez)
import { library, GENRE_LABELS, kidsFilter } from '../core/library.js';
import { esc, icon, lazy, debounce } from '../core/utils.js';
import { gridHTML, bindCards, emptyState } from '../ui/components.js';

const SORTS = [['pop', 'En çok izlenen'], ['ad', 'A–Z']];
const PAGE = 48;

export async function render(view, { kind }, query) {
  bindCards(view);
  view.innerHTML = `<div class="page"><div class="grid">${'<div class="card sk"><div class="poster-wrap"></div></div>'.repeat(12)}</div></div>`;
  const lib = await library();
  if (kind === 'series') return seriesPage(view, lib);
  if (kind === 'docs') return docsPage(view, lib);

  const st = { tur: query.tur || '', sort: query.sirala || 'pop', q: query.q || '', src: '' };
  const counts = {};
  lib.films.forEach((f) => f.g.forEach((g) => { counts[g] = (counts[g] || 0) + 1; }));
  const genres = Object.keys(GENRE_LABELS).filter((g) => counts[g]);
  view.innerHTML = `<div class="page">
    <h1 class="page-title">Filmler</h1>
    <p class="page-sub">${lib.films.length.toLocaleString('tr')} tam film — yapımcıların ve hak sahiplerinin resmî kanallarından, ücretsiz.</p>
    <div class="chips-scroll" style="margin-bottom:12px" data-genres>
      <button class="chip ${!st.tur ? 'active' : ''}" data-g="">Tümü</button>
      ${genres.map((g) => `<button class="chip ${st.tur === g ? 'active' : ''}" data-g="${g}">${GENRE_LABELS[g]} <small style="opacity:.6">${counts[g]}</small></button>`).join('')}
    </div>
    <div class="filters">
      <div class="search-bar" style="flex:1;min-width:220px;margin:0">${icon('search')}<input type="search" data-q value="${esc(st.q)}" placeholder="Film ya da oyuncu ara…" style="height:46px;font-size:15px"></div>
      <select class="select" data-sort aria-label="Sırala">${SORTS.map(([v, l]) => `<option value="${v}" ${v === st.sort ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <select class="select" data-src aria-label="Kanal"><option value="">Tüm kanallar</option>${[...new Set(lib.films.map((f) => f.badge))].map((b) => `<option>${esc(b)}</option>`).join('')}</select>
    </div>
    <p class="note" data-count style="margin:-8px 0 14px"></p>
    <div class="grid wide" data-grid></div><div data-sentinel style="height:60px"></div>
  </div>`;
  const grid = view.querySelector('[data-grid]');
  let list = [], shown = 0;
  const compute = () => {
    const q = st.q.toLocaleLowerCase('tr');
    list = kidsFilter(lib.films).filter((f) => (!st.tur || f.g.includes(st.tur)) && (!st.src || f.badge === st.src) && (!q || f.title.toLocaleLowerCase('tr').includes(q) || (f.raw || '').toLocaleLowerCase('tr').includes(q)));
    const s = { pop: (a, b) => a.rank - b.rank, ad: (a, b) => a.title.localeCompare(b.title, 'tr') }[st.sort] || ((a, b) => a.rank - b.rank);
    list.sort(s);
    shown = 0; grid.innerHTML = '';
    view.querySelector('[data-count]').textContent = `${list.length.toLocaleString('tr')} sonuç`;
    if (!list.length) grid.innerHTML = `<div style="grid-column:1/-1">${emptyState('search', 'Sonuç bulunamadı', 'Farklı bir tür ya da arama dene.')}</div>`;
    more();
    history.replaceState(null, '', `#/filmler${st.tur || st.sort !== 'pop' ? '?' + new URLSearchParams({ ...(st.tur ? { tur: st.tur } : {}), ...(st.sort !== 'pop' ? { sirala: st.sort } : {}) }) : ''}`);
  };
  const more = () => { if (shown >= list.length) return; grid.insertAdjacentHTML('beforeend', gridHTML(list.slice(shown, shown + PAGE), { wide: true })); shown += PAGE; lazy(grid); };
  view.querySelector('[data-genres]').onclick = (e) => { const b = e.target.closest('[data-g]'); if (!b) return; st.tur = b.dataset.g; view.querySelectorAll('[data-g]').forEach((x) => x.classList.toggle('active', x === b)); compute(); };
  view.querySelector('[data-sort]').onchange = (e) => { st.sort = e.target.value; compute(); };
  view.querySelector('[data-src]').onchange = (e) => { st.src = e.target.value; compute(); };
  view.querySelector('[data-q]').oninput = debounce((e) => { st.q = e.target.value.trim(); compute(); }, 200);
  const io = new IntersectionObserver((en) => en[0].isIntersecting && more(), { rootMargin: '900px' });
  io.observe(view.querySelector('[data-sentinel]'));
  compute();
  return () => io.disconnect();
}

function seriesPage(view, lib) {
  const cols = Object.entries(lib.youtube).filter(([, c]) => c.kind === 'dizi' && c.items.length).sort((a, b) => (b[1].pop || 0) - (a[1].pop || 0));
  view.innerHTML = `<div class="page">
    <h1 class="page-title">Diziler</h1>
    <p class="page-sub">Türk dizileri — yapımcıların resmî kanallarından, bölüm bölüm ve ücretsiz.</p>
    ${cols.length ? cols.map(([id, c]) => `<section style="margin-bottom:30px"><div class="row-head" style="padding:0"><h2 class="row-title">${esc(c.name)}</h2>
      <a class="row-more" href="#/yt/${esc(id)}/liste">${icon('play').replace('<svg', '<svg style="width:14px;height:14px"')} Baştan oynat</a></div>
      <div class="grid wide" style="margin-top:12px">${gridHTML(c.items.slice(0, 12), { wide: true })}</div>
      ${c.items.length > 12 ? `<p style="margin-top:10px"><a class="link" href="#/ucretsiz/${esc(c.cat)}">Tüm bölümler (${c.items.length})</a></p>` : ''}</section>`).join('')
      : emptyState('tv', 'Dizi bulunamadı', 'Katalog güncelleniyor olabilir.')}
  </div>`;
  lazy(view);
}

function docsPage(view, lib) {
  const yt = Object.values(lib.youtube).filter((c) => c.kind === 'belgesel').flatMap((c) => c.items);
  const docs = lib.medias.filter((m) => m.cat === 'Documentaries');
  const films = lib.medias.filter((m) => m.cat !== 'Documentaries');
  view.innerHTML = `<div class="page">
    <h1 class="page-title">Belgeseller</h1>
    <p class="page-sub">Türkçe belgeseller, yayıncıların resmî kanallarından.</p>
    ${yt.length ? `<h2 class="section-title">Türkçe Belgeseller</h2><div class="grid wide">${gridHTML(yt.slice(0, 120), { wide: true })}</div>` : ''}
    ${docs.length ? `<h2 class="section-title">Arşiv Belgeselleri <span class="note">(${docs.length})</span></h2><div class="grid wide" data-docs></div>` : ''}
    ${films.length ? `<h2 class="section-title">Açık Medya — Kısa ve Orta Metraj <span class="note">(${films.length})</span></h2><div class="grid wide">${gridHTML(films.slice(0, 60), { wide: true })}</div>` : ''}
  </div>`;
  const d = view.querySelector('[data-docs]');
  if (d) d.innerHTML = gridHTML(docs.slice(0, 120), { wide: true });
  lazy(view);
}
