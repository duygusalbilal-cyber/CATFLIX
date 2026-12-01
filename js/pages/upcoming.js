// Yakında Vizyona Girecekler + Vizyon Takvimi
import { list, details, poster, genreNames, videos as loadVideos, trReleaseDate, norm } from '../core/tmdb.js';
import { store } from '../core/store.js';
import { esc, icon, html, parseDate, monthName, dayName, daysUntil, countryName, fmtDate, toast, langName } from '../core/utils.js';
import { titleHref, requireLogin, remember } from '../ui/components.js';
import { openTrailer, videoLabel } from '../ui/trailer.js';

export async function render(view, _p, query) {
  let scope = query.kapsam === 'dunya' ? 'world' : 'tr';
  let page = 0, total = 1, lastMonth = '';
  const today = new Date().toISOString().slice(0, 10);
  const until = new Date(Date.now() + 86400000 * 240).toISOString().slice(0, 10);
  view.innerHTML = `<div class="page">
    <h1 class="page-title">Vizyon Takvimi</h1>
    <p class="page-sub">Yakında sinemalarda gösterime girecek filmler, resmî fragmanlarıyla. Tarihler TMDB'den güncel olarak alınır.</p>
    <div class="filters"><button class="chip ${scope === 'tr' ? 'active' : ''}" data-s="tr">🇹🇷 Türkiye vizyonu</button><button class="chip ${scope === 'world' ? 'active' : ''}" data-s="world">${icon('globe').replace('<svg', '<svg style="width:15px;height:15px;vertical-align:-2px"')} Dünya geneli</button></div>
    <div data-list></div>
    <div style="text-align:center;margin-top:20px" data-more></div>
  </div>`;
  const box = view.querySelector('[data-list]');
  view.querySelectorAll('[data-s]').forEach((b) => (b.onclick = () => { location.hash = '#/vizyon' + (b.dataset.s === 'world' ? '?kapsam=dunya' : ''); }));

  const more = async () => {
    const mb = view.querySelector('[data-more]');
    mb.innerHTML = '<div class="skeleton" style="height:180px;border-radius:16px"></div>';
    const params = scope === 'tr'
      ? { region: 'TR', with_release_type: '2|3', 'release_date.gte': today, 'release_date.lte': until, sort_by: 'primary_release_date.asc', page: page + 1 }
      : { 'primary_release_date.gte': today, 'primary_release_date.lte': until, sort_by: 'popularity.desc', 'vote_count.gte': 0, with_release_type: '2|3', page: page + 1 };
    try {
      const r = await list('/discover/movie', params, 'movie');
      page = r.page; total = r.totalPages;
      const det = await Promise.all(r.items.map((it) => details('movie', it.id).catch(() => null)));
      let items = r.items.map((it, i) => ({ it, d: det[i] })).filter((x) => x.d).map((x) => ({ ...x, date: store.catalogEntry(x.it.key)?.releaseDate || (scope === 'tr' ? trReleaseDate(x.d) || x.it.date : x.it.date) }))
        .filter((x) => x.date >= today);
      if (scope === 'world') items.sort((a, b) => a.date.localeCompare(b.date));
      remember(items.map((x) => x.it));
      for (const x of items) {
        const dt = parseDate(x.date);
        const mk = `${dt.getFullYear()}-${dt.getMonth()}`;
        if (mk !== lastMonth) { lastMonth = mk; box.insertAdjacentHTML('beforeend', `<div class="month-head">${monthName(dt.getMonth())} ${dt.getFullYear()}</div>`); }
        box.appendChild(itemEl(x, dt));
      }
      if (!box.children.length) box.innerHTML = '<div class="empty">Önümüzdeki aylar için vizyon kaydı bulunamadı.</div>';
      mb.innerHTML = page < total ? '<button class="btn btn-outline btn-sm">Daha fazla film yükle</button>' : '';
      mb.querySelector('button')?.addEventListener('click', more);
    } catch (e) { mb.innerHTML = `<div class="empty">Vizyon takvimi yüklenemedi. <button class="link">Tekrar dene</button></div>`; mb.querySelector('button').onclick = more; }
  };
  more();
}

function itemEl({ it, d, date }, dt) {
  const left = daysUntil(date);
  const cast = (d.credits?.cast || []).slice(0, 5);
  const dirs = (d.credits?.crew || []).filter((c) => c.job === 'Director');
  const countries = [...new Set([...(d.production_countries || []).map((c) => c.iso_3166_1), ...(d.origin_country || [])])];
  const vids = (d.videos?.results || []).filter((v) => v.site === 'YouTube');
  const following = store.isFollowing(it.key);
  const el = html(`<article class="up-item">
    <div class="up-date"><div class="d">${dt.getDate()}</div><div class="m">${monthName(dt.getMonth()).slice(0, 3)}</div><div class="w">${dayName(dt.getDay())}</div></div>
    <a class="up-poster" href="${titleHref(it)}">${it.poster ? `<img src="${poster(it.poster, 'w342')}" alt="${esc(it.title)}" loading="lazy">` : ''}</a>
    <div class="up-body">
      <span class="pill red up-mobile-date" style="margin-bottom:6px">${fmtDate(date)}</span>
      <h3><a href="${titleHref(it)}">${esc(it.title)}</a></h3>
      <div class="meta">
        <span class="pill blue">${fmtDate(date)}</span>
        <span class="countdown">${left === 0 ? 'Bugün vizyonda!' : `${left} gün kaldı`}</span>
        ${countries.slice(0, 2).map((c) => `<span class="pill">${esc(countryName(c))}</span>`).join('')}
        ${(d.genres || []).slice(0, 3).map((g) => `<span class="pill">${esc(g.name)}</span>`).join('')}
        ${d.runtime ? `<span class="pill">${d.runtime} dk</span>` : ''}
      </div>
      <p>${esc(d.overview || 'Türkçe özet henüz eklenmedi.')}</p>
      ${cast.length || dirs.length ? `<div class="cast-line">${dirs.length ? `<b>Yönetmen:</b> ${dirs.map((c) => `<a href="#/kisi/${c.id}">${esc(c.name)}</a>`).join(', ')} &nbsp; ` : ''}${cast.length ? `<b>Oyuncular:</b> ${cast.map((c) => `<a href="#/kisi/${c.id}">${esc(c.name)}</a>`).join(', ')}` : ''}</div>` : ''}
      <div class="trailers" data-tr><span class="note" style="margin:0">Fragmanlar yükleniyor…</span></div>
    </div></article>`);
  // Resmî fragmanlar: Türkçe dublaj/altyazılı varsa ayrıca gösterilir
  loadVideos('movie', it.id).then((vs) => {
    const tr = el.querySelector('[data-tr]');
    const trailers = vs.filter((v) => v.type === 'Trailer' || v.type === 'Teaser');
    const orig = trailers.find((v) => v.lang !== 'tr');
    const trv = trailers.filter((v) => v.lang === 'tr');
    const btns = [];
    if (orig) btns.push(`<button class="btn btn-primary btn-sm" data-k="${esc(orig.key)}">${icon('play')} Resmî Fragman <span class="pill" style="margin-left:4px">${esc(langName(orig.lang) || 'Orijinal')}</span></button>`);
    trv.slice(0, 2).forEach((v) => btns.push(`<button class="btn btn-red btn-sm" data-k="${esc(v.key)}">${icon('play')} ${esc(videoLabel(v))} Fragman</button>`));
    if (!btns.length && vs[0]) btns.push(`<button class="btn btn-outline btn-sm" data-k="${esc(vs[0].key)}">${icon('play')} ${esc(vs[0].name)}</button>`);
    btns.push(`<button class="btn btn-outline btn-sm ${following ? 'on' : ''}" data-rem>${icon('bell')} ${following ? 'Hatırlatıcı açık' : 'Hatırlat'}</button>`);
    tr.innerHTML = btns.join('') + (!trailers.length ? '<span class="note" style="margin:0;align-self:center">Resmî fragman henüz yayınlanmadı.</span>' : '');
    tr.querySelectorAll('[data-k]').forEach((b) => (b.onclick = () => openTrailer(vs, it.title, b.dataset.k)));
    tr.querySelector('[data-rem]').onclick = (e) => {
      if (!requireLogin()) return;
      const on = store.toggleFollow(it, { releaseDate: date });
      e.currentTarget.innerHTML = `${icon('bell')} ${on ? 'Hatırlatıcı açık' : 'Hatırlat'}`;
      toast(on ? `${fmtDate(date)} tarihinde hatırlatılacak` : 'Hatırlatıcı kapatıldı', 'ok');
    };
  });
  return el;
}
