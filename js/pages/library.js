// Filmler / Diziler / Belgeseller — izlenebilir kütüphane (API anahtarı gerektirmez)
import { library, GENRE_LABELS, kidsFilter } from '../core/library.js';
import { esc, icon, lazy, debounce } from '../core/utils.js';
import { gridHTML, bindCards, emptyState } from '../ui/components.js';

const SORTS = [['pop', 'Popüler'], ['yeni', 'Son eklenen'], ['yil', 'Yeni yapımlar'], ['eski', 'Eski yapımlar'], ['ad', 'A–Z']];
const PAGE = 48;

export async function render(view, { kind }, query) {
  bindCards(view);
  view.innerHTML = `<div class="page"><div class="grid">${'<div class="card sk"><div class="poster-wrap"></div></div>'.repeat(12)}</div></div>`;
  const lib = await library();
  if (kind === 'series') return seriesPage(view, lib);
  if (kind === 'docs') return docsPage(view, lib);

  const st = { tur: query.tur || '', sort: query.sirala || 'pop', q: '', short: false, decade: '' };
  const counts = {};
  lib.films.forEach((f) => f.g.forEach((g) => { counts[g] = (counts[g] || 0) + 1; }));
  const genres = Object.keys(GENRE_LABELS).filter((g) => counts[g]);
  view.innerHTML = `<div class="page">
    <h1 class="page-title">Filmler</h1>
    <p class="page-sub">${lib.films.length.toLocaleString('tr')} film — tamamı kamu malı ya da Creative Commons lisanslı, ücretsiz ve yasal. Türkçe filmler için <a class="link" href="#/ucretsiz">Türk Yapımları</a> bölümüne bak.</p>
    <div class="chips-scroll" style="margin-bottom:12px" data-genres>
      <button class="chip ${!st.tur ? 'active' : ''}" data-g="">Tümü</button>
      ${genres.map((g) => `<button class="chip ${st.tur === g ? 'active' : ''}" data-g="${g}">${GENRE_LABELS[g]} <small style="opacity:.6">${counts[g]}</small></button>`).join('')}
    </div>
    <div class="filters">
      <div class="search-bar" style="flex:1;min-width:220px;margin:0">${icon('search')}<input type="search" data-q placeholder="Film adı ara…" style="height:46px;font-size:15px"></div>
      <select class="select" data-sort aria-label="Sırala">${SORTS.map(([v, l]) => `<option value="${v}" ${v === st.sort ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <select class="select" data-decade aria-label="Dönem"><option value="">Tüm yıllar</option>${['1900', '1920', '1930', '1940', '1950', '1960', '1970', '1980', '1990', '2000', '2010'].map((d) => `<option value="${d}">${d}'ler</option>`).join('')}</select>
      <label class="switch"><input type="checkbox" data-short><span class="sl"></span>Kısa filmler</label>
    </div>
    <p class="note" data-count style="margin:-8px 0 14px"></p>
    <div class="grid" data-grid></div><div data-sentinel style="height:60px"></div>
  </div>`;
  const grid = view.querySelector('[data-grid]');
  let list = [], shown = 0;
  const compute = () => {
    const q = st.q.toLocaleLowerCase('tr');
    list = kidsFilter(lib.films).filter((f) => (st.short ? true : !f.short) && (!st.tur || f.g.includes(st.tur)) && (!q || f.title.toLocaleLowerCase('tr').includes(q) || f.original.toLocaleLowerCase('tr').includes(q))
      && (!st.decade || (f.year && String(f.year).slice(0, 3) === st.decade.slice(0, 3))));
    const s = { pop: (a, b) => a.rank - b.rank, yeni: (a, b) => b.n - a.n, yil: (a, b) => (b.year || 0) - (a.year || 0), eski: (a, b) => (a.year || 9999) - (b.year || 9999), ad: (a, b) => a.title.localeCompare(b.title, 'tr') }[st.sort];
    list.sort(s);
    shown = 0; grid.innerHTML = '';
    view.querySelector('[data-count]').textContent = `${list.length.toLocaleString('tr')} sonuç`;
    if (!list.length) grid.innerHTML = `<div style="grid-column:1/-1">${emptyState('search', 'Sonuç bulunamadı', 'Farklı bir tür ya da arama dene.')}</div>`;
    more();
    history.replaceState(null, '', `#/filmler${st.tur || st.sort !== 'pop' ? '?' + new URLSearchParams({ ...(st.tur ? { tur: st.tur } : {}), ...(st.sort !== 'pop' ? { sirala: st.sort } : {}) }) : ''}`);
  };
  const more = () => { if (shown >= list.length) return; grid.insertAdjacentHTML('beforeend', gridHTML(list.slice(shown, shown + PAGE))); shown += PAGE; lazy(grid); };
  view.querySelector('[data-genres]').onclick = (e) => { const b = e.target.closest('[data-g]'); if (!b) return; st.tur = b.dataset.g; view.querySelectorAll('[data-g]').forEach((x) => x.classList.toggle('active', x === b)); compute(); };
  view.querySelector('[data-sort]').onchange = (e) => { st.sort = e.target.value; compute(); };
  view.querySelector('[data-decade]').onchange = (e) => { st.decade = e.target.value; compute(); };
  view.querySelector('[data-short]').onchange = (e) => { st.short = e.target.checked; compute(); };
  view.querySelector('[data-q]').oninput = debounce((e) => { st.q = e.target.value.trim(); compute(); }, 200);
  const io = new IntersectionObserver((en) => en[0].isIntersecting && more(), { rootMargin: '900px' });
  io.observe(view.querySelector('[data-sentinel]'));
  compute();
  return () => io.disconnect();
}

function seriesPage(view, lib) {
  const yt = Object.values(lib.youtube).filter((c) => c.kind === 'dizi' && c.items.length);
  const tv = kidsFilter(lib.series.filter((s) => s.tv));
  const other = kidsFilter(lib.series.filter((s) => !s.tv));
  view.innerHTML = `<div class="page">
    <h1 class="page-title">Diziler</h1>
    <p class="page-sub">Resmî kanallardan Türk dizileri ve kamu malı klasik yabancı diziler — sezon ve bölümleriyle.</p>
    ${yt.length ? `<h2 class="section-title">Türk Dizileri <span class="pill tag">Resmî kanallar</span></h2>
      <div class="people-grid">${yt.map((c) => `<a class="person-result" href="#/ucretsiz/${esc(c.cat)}"><img src="${esc(c.items[0]?.backdrop || '')}" alt="" style="border-radius:10px;width:96px;height:54px;object-fit:cover" referrerpolicy="no-referrer"><div><b>${esc(c.name)}</b><br><small class="note">${c.items.length} bölüm</small></div></a>`).join('')}</div>` : ''}
    ${tv.length ? `<h2 class="section-title">Klasik Yabancı Diziler <span class="note">(${tv.length})</span></h2><div class="grid">${gridHTML(tv)}</div>` : ''}
    ${other.length ? `<h2 class="section-title">Mini Diziler ve Çok Bölümlü Filmler <span class="note">(${other.length})</span></h2><div class="grid">${gridHTML(other)}</div>` : ''}
    ${!yt.length && !tv.length && !other.length ? emptyState('tv', 'Dizi bulunamadı', 'Katalog güncelleniyor olabilir.') : ''}
  </div>`;
  lazy(view);
}

function docsPage(view, lib) {
  const yt = Object.values(lib.youtube).filter((c) => c.kind === 'belgesel').flatMap((c) => c.items);
  const docs = lib.medias.filter((m) => m.cat === 'Documentaries');
  const films = lib.medias.filter((m) => m.cat !== 'Documentaries');
  view.innerHTML = `<div class="page">
    <h1 class="page-title">Belgeseller</h1>
    <p class="page-sub">Türkçe belgeseller resmî kanallardan, diğerleri açık lisanslı arşivlerden (Wikimedia Commons ve diğerleri).</p>
    ${yt.length ? `<h2 class="section-title">Türkçe Belgeseller</h2><div class="grid wide">${gridHTML(yt.slice(0, 60), { wide: true })}</div>` : ''}
    ${docs.length ? `<h2 class="section-title">Arşiv Belgeselleri <span class="note">(${docs.length})</span></h2><div class="grid wide" data-docs></div>` : ''}
    ${films.length ? `<h2 class="section-title">Açık Medya — Kısa ve Orta Metraj <span class="note">(${films.length})</span></h2><div class="grid wide">${gridHTML(films.slice(0, 60), { wide: true })}</div>` : ''}
  </div>`;
  const d = view.querySelector('[data-docs]');
  if (d) d.innerHTML = gridHTML(docs.slice(0, 120), { wide: true });
  lazy(view);
}
