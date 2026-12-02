import { store } from '../core/store.js';
// Gelişmiş arama: ad, oyuncu, yönetmen, tür, yıl, ülke, puan — anlık sonuçlar
import { tmdb, list, norm, genres, profileImg } from '../core/tmdb.js';
import { esc, icon, debounce, lazy, countryName } from '../core/utils.js';
import { gridHTML, bindCards, isKids, emptyState } from '../ui/components.js';
import { catalogItems } from './home.js';
import { hasKey } from '../core/tmdb.js';
import { library, kidsFilter } from '../core/library.js';

const COUNTRIES = ['TR', 'US', 'GB', 'FR', 'DE', 'IT', 'ES', 'KR', 'JP', 'IN', 'CN', 'RU', 'SE', 'DK', 'MX', 'BR', 'CA', 'AU'];

export async function render(view, _p, query) {
  bindCards(view);
  if (!hasKey()) return localSearch(view, query);
  const g = await genres();
  const kids = isKids();
  const st = { q: query.q || '', type: query.tip || 'all', genre: query.tur || '', year: query.yil || '', country: query.ulke || '', rating: query.puan || '', sort: query.sirala || 'popularity.desc', person: null };
  const allGenres = [...new Map([...g.movie, ...g.tv].map((x) => [x.name, x])).values()].sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  const yearNow = new Date().getFullYear();
  view.innerHTML = `<div class="page">
    <div class="search-bar">${icon('search')}<input type="search" data-q placeholder="Film, dizi, oyuncu veya yönetmen ara…" value="${esc(st.q)}" autocomplete="off" aria-label="Ara"><button class="icon-btn clear ${st.q ? '' : 'hidden'}" data-clear aria-label="Temizle">${icon('close')}</button></div>
    <div class="chips-scroll" style="margin-bottom:12px" data-types>
      ${[['all', 'Tümü'], ['movie', 'Filmler'], ['tv', 'Diziler'], ['person', 'Oyuncu / Yönetmen']].map(([k, l]) => `<button class="chip ${st.type === k ? 'active' : ''}" data-type="${k}">${l}</button>`).join('')}
    </div>
    <div class="filters" data-filters>
      <select class="select" data-f="genre" aria-label="Tür"><option value="">Tüm türler</option>${allGenres.map((x) => `<option value="${x.id}" ${+st.genre === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
      <select class="select" data-f="year" aria-label="Yapım yılı"><option value="">Tüm yıllar</option>${Array.from({ length: yearNow - 1949 }, (_, i) => yearNow + 1 - i).map((y) => `<option ${+st.year === y ? 'selected' : ''}>${y}</option>`).join('')}</select>
      <select class="select" data-f="country" aria-label="Ülke"><option value="">Tüm ülkeler</option>${COUNTRIES.map((c) => `<option value="${c}" ${st.country === c ? 'selected' : ''}>${esc(countryName(c))}</option>`).join('')}</select>
      <select class="select" data-f="rating" aria-label="Minimum puan"><option value="">Her puan</option>${[9, 8, 7, 6, 5].map((r) => `<option value="${r}" ${+st.rating === r ? 'selected' : ''}>${r}+ puan</option>`).join('')}</select>
      <select class="select" data-f="sort" aria-label="Sıralama">${[['popularity.desc', 'Popülerlik'], ['vote_average.desc', 'Puan'], ['primary_release_date.desc', 'En yeni']].map(([v, l]) => `<option value="${v}" ${st.sort === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
    </div>
    <div data-person-tag></div>
    <div data-people></div>
    <div data-res></div>
  </div>`;
  const input = view.querySelector('[data-q]');
  const res = view.querySelector('[data-res]'), people = view.querySelector('[data-people]');
  let token = 0;

  const syncUrl = () => {
    const p = new URLSearchParams();
    if (st.q) p.set('q', st.q); if (st.type !== 'all') p.set('tip', st.type); if (st.genre) p.set('tur', st.genre);
    if (st.year) p.set('yil', st.year); if (st.country) p.set('ulke', st.country); if (st.rating) p.set('puan', st.rating); if (st.sort !== 'popularity.desc') p.set('sirala', st.sort);
    history.replaceState(null, '', '#/ara' + (p.toString() ? '?' + p : ''));
  };

  async function run() {
    const my = ++token;
    syncUrl();
    view.querySelector('[data-clear]').classList.toggle('hidden', !st.q);
    view.querySelector('[data-person-tag]').innerHTML = st.person ? `<div class="filters"><span class="chip active">${icon('user').replace('<svg', '<svg style="width:14px;height:14px;vertical-align:-2px"')} ${esc(st.person.name)} yapımları</span><button class="link" data-unperson>Kaldır</button></div>` : '';
    view.querySelector('[data-unperson]')?.addEventListener('click', () => { st.person = null; run(); });
    const hasFilter = st.genre || st.year || st.country || st.rating || st.person;
    if (!st.q && !hasFilter) {
      people.innerHTML = '';
      res.innerHTML = '<h3 class="section-title">Popüler aramalar</h3><div class="grid" data-g></div>';
      const r = await list(kids ? '/discover/movie' : '/trending/all/week', kids ? { with_genres: '16|10751', certification_country: 'US', 'certification.lte': 'PG' } : {}, kids ? 'movie' : undefined).catch(() => ({ items: [] }));
      if (my !== token) return;
      res.querySelector('[data-g]').innerHTML = gridHTML(r.items); lazy(res);
      return;
    }
    res.innerHTML = `<div class="grid">${'<div class="card sk"><div class="poster-wrap"></div></div>'.repeat(12)}</div>`;
    let items = [], persons = [];
    try {
      if (st.q && !st.person) {
        const path = st.type === 'movie' ? '/search/movie' : st.type === 'tv' ? '/search/tv' : st.type === 'person' ? '/search/person' : '/search/multi';
        const pages = await Promise.all([1, 2].map((page) => tmdb(path, { query: st.q, page, include_adult: false, ...(st.year && st.type === 'movie' ? { year: st.year } : {}), ...(st.year && st.type === 'tv' ? { first_air_date_year: st.year } : {}) }).catch(() => ({ results: [] }))));
        const raw = pages.flatMap((p) => p.results || []);
        const forced = st.type === 'movie' || st.type === 'tv' ? st.type : undefined;
        const pseen = new Set();
        persons = raw.filter((x) => (x.media_type === 'person' || st.type === 'person') && !pseen.has(x.id) && pseen.add(x.id));
        const iseen = new Set();
        items = raw.filter((x) => x.media_type !== 'person' && st.type !== 'person').map((x) => norm(x, forced)).filter((x) => !iseen.has(x.key) && iseen.add(x.key));
        // istemci tarafı filtreler
        items = items.filter((x) => (!st.genre || x.genres.includes(+st.genre)) && (!st.year || (x.date || '').startsWith(st.year)) && (!st.rating || x.vote >= +st.rating) && (!st.country || x.countries.includes(st.country) || x.type === 'movie'));
        if (st.sort === 'vote_average.desc') items.sort((a, b) => b.vote - a.vote);
        else if (st.sort === 'primary_release_date.desc') items.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
        // CATFLIX kataloğundaki özel içerikler
        const ql = st.q.toLocaleLowerCase('tr');
        items = [...catalogItems().filter((x) => x.custom && x.title.toLocaleLowerCase('tr').includes(ql)), ...items];
      } else {
        const types = st.type === 'tv' ? ['tv'] : st.type === 'movie' || st.person ? ['movie'] : ['movie', 'tv'];
        const all = await Promise.all(types.map((t) => list(`/discover/${t}`, {
          sort_by: t === 'tv' && st.sort.startsWith('primary') ? 'first_air_date.desc' : st.sort,
          'vote_count.gte': st.sort === 'vote_average.desc' ? 200 : st.country === 'TR' ? 0 : 10,
          ...(st.genre ? { with_genres: st.genre } : {}),
          ...(st.year ? (t === 'movie' ? { primary_release_year: st.year } : { first_air_date_year: st.year }) : {}),
          ...(st.country ? { with_origin_country: st.country } : {}),
          ...(st.rating ? { 'vote_average.gte': st.rating } : {}),
          ...(st.person ? { with_people: st.person.id } : {}),
          ...(kids ? (t === 'movie' ? { certification_country: 'US', 'certification.lte': 'PG' } : { with_genres: '10762|16|10751' }) : {}),
        }, t)));
        items = all.flatMap((r) => r.items).sort((a, b) => (st.sort === 'vote_average.desc' ? b.vote - a.vote : b.popularity - a.popularity));
      }
    } catch (e) { if (my === token) res.innerHTML = `<div class="empty">Arama yapılamadı: ${esc(e.message)}</div>`; return; }
    if (my !== token) return;
    people.innerHTML = persons.length && !kids ? `<h3 class="section-title">Kişiler</h3><div class="people-grid">${persons.slice(0, 8).map((p) => `<a class="person-result" href="#/kisi/${p.id}">${p.profile_path ? `<img src="${profileImg(p.profile_path)}" alt="" loading="lazy">` : '<div class="ph"></div>'}
      <div style="min-width:0"><b style="display:block">${esc(p.name)}</b><small style="color:var(--text-3)">${esc(p.known_for_department === 'Directing' ? 'Yönetmen' : p.known_for_department === 'Acting' ? 'Oyuncu' : p.known_for_department || '')}${p.known_for?.length ? ' · ' + esc(p.known_for.map((k) => k.title || k.name).slice(0, 2).join(', ')) : ''}</small>
      <div><button class="link" style="font-size:13px" data-pid="${p.id}" data-pname="${esc(p.name)}">Yapımlarını listele</button></div></div></a>`).join('')}</div>` : '';
    people.querySelectorAll('[data-pid]').forEach((b) => (b.onclick = (e) => { e.preventDefault(); st.person = { id: b.dataset.pid, name: b.dataset.pname }; st.q = ''; input.value = ''; run(); }));
    res.innerHTML = items.length ? `<h3 class="section-title">${st.q ? `"${esc(st.q)}" için sonuçlar` : 'Sonuçlar'} <span class="note">(${items.length})</span></h3><div class="grid">${gridHTML(items)}</div>`
      : st.type === 'person' || persons.length ? '' : emptyState('search', 'Sonuç bulunamadı', 'Farklı bir kelime veya filtre deneyin.');
    lazy(res);
  }

  const deb = debounce(run, 320);
  input.oninput = () => { st.q = input.value.trim(); st.person = null; deb(); };
  view.querySelector('[data-clear]').onclick = () => { input.value = ''; st.q = ''; run(); input.focus(); };
  view.querySelector('[data-types]').onclick = (e) => { const b = e.target.closest('[data-type]'); if (!b) return; st.type = b.dataset.type; view.querySelectorAll('[data-type]').forEach((x) => x.classList.toggle('active', x === b)); run(); };
  view.querySelectorAll('[data-f]').forEach((s) => (s.onchange = () => { st[s.dataset.f] = s.value; run(); }));
  run();
  setTimeout(() => input.focus(), 80);
}

// Anahtarsız arama: izlenebilir kütüphanede (filmler, diziler, Türk yapımları, belgeseller, kanallar)
async function localSearch(view, query) {
  const lib = await library();
  const all = kidsFilter([...lib.films, ...lib.series, ...Object.values(lib.youtube).flatMap((c) => c.items), ...lib.medias]);
  const chans = lib.live;
  view.innerHTML = `<div class="page">
    <div class="search-bar">${icon('search')}<input type="search" data-q placeholder="Film, dizi, belgesel veya kanal ara…" value="${esc(query.q || '')}" autocomplete="off" aria-label="Ara"></div>
    <div data-res></div></div>`;
  const input = view.querySelector('[data-q]'), res = view.querySelector('[data-res]');
  const norm = (x) => (x || '').toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
  const run = () => {
    const q = norm(input.value.trim());
    history.replaceState(null, '', '#/ara' + (input.value.trim() ? '?q=' + encodeURIComponent(input.value.trim()) : ''));
    if (q.length < 2) { res.innerHTML = '<p class="note">En az 2 harf yaz. Arama, CATFLIX\'te izlenebilen tüm içeriklerde yapılır.</p>'; return; }
    const hit = all.filter((x) => norm(x.title).includes(q) || norm(x.original).includes(q) || (x.cast || []).some((c) => norm(c).includes(q))).slice(0, 120);
    const ch = store.profile?.kids ? [] : chans.filter((c) => norm(c.n).includes(q)).slice(0, 24);
    res.innerHTML = (hit.length ? `<h3 class="section-title">İzlenebilir içerikler <span class="note">(${hit.length})</span></h3><div class="grid">${gridHTML(hit.filter((x) => x.type === 'vod'))}</div>${hit.some((x) => x.type !== 'vod') ? `<div class="grid wide" style="margin-top:18px">${gridHTML(hit.filter((x) => x.type !== 'vod'), { wide: true })}</div>` : ''}` : '')
      + (ch.length ? `<h3 class="section-title">Canlı TV kanalları</h3><div class="people-grid">${ch.map((c) => `<a class="person-result" href="#/oynat/live/${encodeURIComponent(c.id)}">${c.logo ? `<img src="${esc(c.logo)}" alt="" style="object-fit:contain;background:#1b1b22" referrerpolicy="no-referrer">` : '<div class="ph"></div>'}<div><b>${esc(c.n)}</b><br><small class="note">${esc(c.g)}</small></div></a>`).join('')}</div>` : '')
      || emptyState('search', 'Sonuç bulunamadı', 'Farklı bir kelime dene.');
    lazy(res);
  };
  input.oninput = debounce(run, 220);
  run();
  setTimeout(() => input.focus(), 80);
}
