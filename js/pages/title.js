// Film / dizi detay sayfası
import { store } from '../core/store.js';
import { settings } from '../core/config.js';
import { details, season as loadSeason, videos as loadVideos, norm, backdrop, poster, profileImg, img, certification, certAge, trReleaseDate, hasKey } from '../core/tmdb.js';
import { sourceFor, hasStream, languageInfo, firstEpisode } from '../core/catalog.js';
import { esc, icon, html, fmtDate, fmtRuntime, year, langName, countryName, toast, timeAgo, avatarSrc, daysUntil, confirmDialog, lazy } from '../core/utils.js';
import { rowEl, bindCards, requireLogin, shareTitle, emptyState, isKids, remember } from '../ui/components.js';
import { openTrailer, videoLabel } from '../ui/trailer.js';

const STATUS = {
  Released: 'Yayınlandı', 'Post Production': 'Post prodüksiyon', 'In Production': 'Yapım aşamasında', Planned: 'Planlandı', Rumored: 'Söylenti', Canceled: 'İptal edildi',
  'Returning Series': 'Devam ediyor', Ended: 'Final yaptı', Pilot: 'Pilot',
};

export async function render(view, { type, id }, query) {
  view.innerHTML = `<div class="detail-hero"><div class="skeleton" style="position:absolute;inset:0;border-radius:0"></div></div>`;
  let d = null, entry, item;
  if (type === 'custom') {
    entry = store.catalogEntry(`custom_${id}`);
    if (!entry) { view.innerHTML = `<div class="page">${emptyState('film', 'İçerik bulunamadı', 'Bu içerik kaldırılmış olabilir.')}</div>`; return; }
    item = { ...entry, key: entry.key, type: 'custom' };
  } else {
    if (!hasKey()) { location.hash = '#/kurulum'; return; }
    d = await details(type, id);
    item = norm(d, type);
    entry = store.catalogEntry(item.key);
    if (entry?.overview && !item.overview) item.overview = entry.overview;
  }
  remember([item]);
  const kind = type === 'custom' ? (entry.kind || 'movie') : type;
  const cert = d ? certification(d, type) : { tr: entry?.cert || '', us: '' };
  const age = d ? certAge(cert) : (entry?.minAge ?? null);
  const p = store.profile;

  // ----- Yaş sınırı / çocuk profili -----
  const kidsGenres = [16, 10751, 10762];
  const blocked = p && ((p.kids && (age === null ? !(item.genres || []).some((g) => kidsGenres.includes(g)) : age > 7) && !(entry?.kidsSafe)) || (!p.kids && age !== null && p.maxAge < age));
  if (blocked) {
    view.innerHTML = `<div class="page">${emptyState('kid', 'Bu içerik bu profil için uygun değil', `"${item.title}" ${age ? age + '+ yaş sınırına sahip' : 'çocuk profili için onaylanmamış'}. Başka bir profile geçebilirsin.`, '<a class="btn btn-outline btn-sm" href="#/profiller" style="margin-top:12px">Profil değiştir</a>')}</div>`;
    return;
  }

  // ----- Veriler -----
  const vids = d ? await loadVideos(type, id).catch(() => []) : [];
  if (entry?.trailer) {
    const k = String(entry.trailer).match(/(?:v=|youtu\.be\/|embed\/)([\w-]{11})/)?.[1] || (String(entry.trailer).length === 11 ? entry.trailer : null);
    if (k && !vids.some((v) => v.key === k)) vids.unshift({ key: k, name: 'Resmî fragman', type: 'Trailer', official: true, lang: entry.trailerLang || 'tr' });
  }
  const credits = d ? (type === 'tv' ? d.aggregate_credits || d.credits : d.credits) : null;
  const cast = credits ? (credits.cast || []).slice(0, 20).map((c) => ({ id: c.id, name: c.name, role: c.character || c.roles?.[0]?.character || '', photo: c.profile_path })) : (entry?.cast || []).map((n) => ({ name: n }));
  const directors = d ? (type === 'movie' ? (d.credits?.crew || []).filter((c) => c.job === 'Director') : (d.created_by || []).length ? d.created_by : (d.credits?.crew || []).filter((c) => c.job === 'Director' || c.job === 'Executive Producer').slice(0, 2)) : (entry?.director ? [{ name: entry.director }] : []);
  const writers = d && type === 'movie' ? (d.credits?.crew || []).filter((c) => ['Screenplay', 'Writer', 'Novel'].includes(c.job)).slice(0, 3) : [];
  const releaseDate = entry?.releaseDate || (d ? (type === 'movie' ? trReleaseDate(d) : d.first_air_date) : entry?.date);
  const runtime = d ? (type === 'movie' ? d.runtime : d.episode_run_time?.[0] || d.last_episode_to_air?.runtime) : entry?.runtime;
  const genresL = d ? d.genres.map((g) => g.name) : entry?.genreNames || [];
  const countries = d ? (d.production_countries || []).map((c) => c.iso_3166_1).concat(d.origin_country || []).filter((v, i, a) => a.indexOf(v) === i) : entry?.countries || [];
  const left = releaseDate ? daysUntil(releaseDate) : null;
  const isUpcoming = left !== null && left > 0;
  const streamable = hasStream(entry);
  const providers = d?.['watch/providers']?.results?.TR;
  const logos = d?.images?.logos || [];
  const logo = logos.sort((a, b) => (b.iso_639_1 === 'tr') - (a.iso_639_1 === 'tr') || b.vote_average - a.vote_average)[0];

  const bg = backdrop(d?.backdrop_path || entry?.backdrop, 'original') || poster(d?.poster_path || entry?.poster, 'original');
  const ps = poster(d?.poster_path || entry?.poster, 'w500');
  const status = d ? STATUS[d.status] || d.status : entry?.status;
  const tmdbVote = d?.vote_average ? d.vote_average.toFixed(1) : entry?.vote ? Number(entry.vote).toFixed(1) : '';
  const inList = store.inList('watchlist', item.key), fav = store.inList('favorites', item.key), follow = store.isFollowing(item.key);
  const canFollow = kind === 'tv' || isUpcoming;

  view.innerHTML = `
  <section class="detail-hero">
    ${bg ? `<img class="bg" src="${bg}" alt="">` : ''}
    <div class="detail-inner">
      <div class="detail-poster">${ps ? `<img src="${ps}" alt="${esc(item.title)}">` : ''}</div>
      <div class="detail-main">
        ${logo ? `<img class="hero-logo" src="${img(logo.file_path, 'w500')}" alt="${esc(item.title)}" style="margin-bottom:12px">` : ''}
        <h1 class="detail-title" ${logo ? 'style="display:none"' : ''}>${esc(item.title)}</h1>
        ${item.original && item.original !== item.title ? `<p class="detail-orig">${esc(item.original)}</p>` : ''}
        ${d?.tagline ? `<p class="detail-tagline">"${esc(d.tagline)}"</p>` : ''}
        <div class="detail-meta">
          ${tmdbVote ? `<span class="pill gold" title="TMDB kullanıcı puanı">${icon('star')} ${tmdbVote} <small style="font-weight:400;opacity:.8">TMDB</small></span>` : ''}
          <span class="pill gold hidden" data-imdb></span>
          ${releaseDate ? `<span>${year(releaseDate)}</span>` : ''}
          ${kind === 'tv' && d ? `<span>${d.number_of_seasons} Sezon · ${d.number_of_episodes} Bölüm</span>` : runtime ? `<span>${fmtRuntime(runtime)}</span>` : ''}
          ${cert.tr || cert.us ? `<span class="pill">${esc(cert.tr || cert.us)}</span>` : ''}
          <span class="pill">${kind === 'tv' ? 'Dizi' : 'Film'}</span>
          ${streamable ? '<span class="pill red">CATFLIX\'te izlenebilir</span>' : ''}
          ${isUpcoming ? `<span class="pill blue">${left} gün sonra vizyonda</span>` : ''}
        </div>
        <div class="detail-meta">${genresL.map((g) => `<span>${esc(g)}</span>`).join('<span style="color:var(--text-3)">·</span>')}</div>
        <p class="detail-ov">${esc(item.overview || 'Bu içerik için Türkçe özet henüz eklenmemiş.')}</p>
        <div class="detail-actions">
          ${streamable ? `<button class="btn btn-primary wide-btn" data-play>${icon('play')} <span data-play-label>İzle</span></button>` : ''}
          ${vids.length ? `<button class="btn ${streamable ? 'btn-ghost' : 'btn-primary wide-btn'}" data-trailer>${icon(streamable ? 'film' : 'play')} Fragmanı İzle</button>` : ''}
          <button class="btn btn-round ${inList ? 'on' : ''}" data-list title="İzleme listem" aria-label="İzleme listeme ekle">${icon(inList ? 'check' : 'plus')}</button>
          <button class="btn btn-round ${fav ? 'on' : ''}" data-fav title="Favorilerim" aria-label="Favorilere ekle">${icon(fav ? 'heartFill' : 'heart')}</button>
          ${canFollow ? `<button class="btn btn-round ${follow ? 'on' : ''}" data-follow title="${kind === 'tv' ? 'Yeni bölüm bildirimleri' : 'Vizyon hatırlatıcısı'}" aria-label="Bildirim al">${icon('bell')}</button>` : ''}
          <button class="btn btn-round" data-share title="Paylaş" aria-label="Paylaş">${icon('share')}</button>
        </div>
      </div>
    </div>
  </section>
  <div class="detail-body">
    <div class="detail-left">
      <div class="tabs" role="tablist">
        ${kind === 'tv' ? '<button data-tab="episodes" class="active">Bölümler</button>' : ''}
        <button data-tab="overview" class="${kind === 'tv' ? '' : 'active'}">Genel Bakış</button>
        <button data-tab="videos">Fragmanlar${vids.length ? ` (${vids.length})` : ''}</button>
        <button data-tab="similar">Benzer İçerikler</button>
        <button data-tab="comments">Yorumlar ve Puan</button>
      </div>
      <div data-pane="episodes" class="${kind === 'tv' ? '' : 'hidden'}"></div>
      <div data-pane="overview" class="${kind === 'tv' ? 'hidden' : ''}">
        <h3 class="section-title" style="margin-top:0">Oyuncular</h3>
        ${cast.length ? `<div class="cast-track">${cast.map((c) => `<a class="cast" ${c.id ? `href="#/kisi/${c.id}"` : ''}><div class="ph">${c.photo ? `<img src="${profileImg(c.photo)}" alt="" loading="lazy">` : ''}</div><b>${esc(c.name)}</b><small>${esc(c.role)}</small></a>`).join('')}</div>` : '<p class="note">Oyuncu bilgisi yok.</p>'}
        ${directors.length ? `<h3 class="section-title">${kind === 'tv' ? 'Yaratıcı / Yönetmen' : 'Yönetmen'}</h3><div class="cast-track">${directors.map((c) => `<a class="cast" ${c.id ? `href="#/kisi/${c.id}"` : ''}><div class="ph">${c.profile_path ? `<img src="${profileImg(c.profile_path)}" alt="" loading="lazy">` : ''}</div><b>${esc(c.name)}</b><small>${esc(c.job || 'Yaratıcı')}</small></a>`).join('')}</div>` : ''}
      </div>
      <div data-pane="videos" class="hidden">${vids.length ? `<div class="videos">${vids.map((v) => `<div class="video-thumb" data-v="${esc(v.key)}"><img src="https://i.ytimg.com/vi/${esc(v.key)}/hqdefault.jpg" alt="" loading="lazy"><div class="pl">${icon('play')}</div><span class="pill ${v.lang === 'tr' ? 'red' : ''} vl">${esc(videoLabel(v))}</span><div class="vt">${esc(v.name)}</div></div>`).join('')}</div>` : '<p class="note">Bu içerik için resmî fragman bulunamadı.</p>'}</div>
      <div data-pane="similar" class="hidden"></div>
      <div data-pane="comments" class="hidden"></div>
    </div>
    <aside class="detail-side">
      <div class="info-card"><h3>${icon('info')} Künye</h3><dl class="kv">
        ${directors.length ? `<dt>${kind === 'tv' ? 'Yaratıcı' : 'Yönetmen'}</dt><dd>${directors.map((c) => c.id ? `<a href="#/kisi/${c.id}">${esc(c.name)}</a>` : esc(c.name)).join(', ')}</dd>` : ''}
        ${writers.length ? `<dt>Senaryo</dt><dd>${writers.map((c) => `<a href="#/kisi/${c.id}">${esc(c.name)}</a>`).join(', ')}</dd>` : ''}
        ${cast.length ? `<dt>Oyuncular</dt><dd>${cast.slice(0, 5).map((c) => c.id ? `<a href="#/kisi/${c.id}">${esc(c.name)}</a>` : esc(c.name)).join(', ')}</dd>` : ''}
        ${releaseDate ? `<dt>${kind === 'tv' ? 'İlk yayın' : 'Vizyon (TR)'}</dt><dd>${fmtDate(releaseDate)}</dd>` : ''}
        ${runtime ? `<dt>${kind === 'tv' ? 'Bölüm süresi' : 'Süre'}</dt><dd>${fmtRuntime(runtime)}</dd>` : ''}
        ${countries.length ? `<dt>Ülke</dt><dd>${countries.map(countryName).join(', ')}</dd>` : ''}
        ${d?.original_language ? `<dt>Orijinal dil</dt><dd>${esc(langName(d.original_language))}</dd>` : ''}
        ${status ? `<dt>Yayın durumu</dt><dd>${esc(status)}</dd>` : ''}
        ${d?.networks?.length ? `<dt>Kanal</dt><dd>${d.networks.map((n) => esc(n.name)).join(', ')}</dd>` : ''}
        ${d?.budget ? `<dt>Bütçe</dt><dd>$${(d.budget / 1e6).toFixed(0)} milyon</dd>` : ''}
        ${d?.production_companies?.length ? `<dt>Yapım</dt><dd>${d.production_companies.slice(0, 3).map((c) => esc(c.name)).join(', ')}</dd>` : ''}
      </dl></div>
      ${langCard(entry, d)}
      ${providers ? providersCard(providers) : ''}
    </aside>
  </div>
  <div data-recs></div>`;
  bindCards(view);

  // ----- IMDb puanı (OMDb anahtarı varsa gerçek değer) -----
  const imdbId = d?.external_ids?.imdb_id || d?.imdb_id;
  if (imdbId && settings.omdbKey) {
    fetch(`https://www.omdbapi.com/?i=${imdbId}&apikey=${encodeURIComponent(settings.omdbKey)}`).then((r) => r.json()).then((o) => {
      if (o.imdbRating && o.imdbRating !== 'N/A') { const el = view.querySelector('[data-imdb]'); el.innerHTML = `IMDb ${esc(o.imdbRating)}`; el.classList.remove('hidden'); }
    }).catch(() => {});
  }

  // ----- Eylemler -----
  const fe = kind === 'tv' ? firstEpisode(entry) : null;
  const prog = store.getProgress(item.key);
  const playBtn = view.querySelector('[data-play]');
  if (playBtn) {
    if (prog?.t > 10) view.querySelector('[data-play-label]').textContent = prog.season ? `Devam et · S${prog.season} B${prog.episode}` : 'Kaldığın yerden devam et';
    else if (fe) view.querySelector('[data-play-label]').textContent = `İzle · S${fe.season} B${fe.episode}`;
    playBtn.onclick = () => {
      const s = prog?.season || fe?.season, e = prog?.episode || fe?.episode;
      location.hash = `#/izle/${type}/${id}${kind === 'tv' && s ? `/${s}/${e}` : ''}`;
    };
  }
  view.querySelector('[data-trailer]')?.addEventListener('click', () => openTrailer(vids, item.title));
  view.querySelectorAll('[data-v]').forEach((el) => (el.onclick = () => openTrailer(vids, item.title, el.dataset.v)));
  const toggleBtn = (sel, kindKey, on, off, msgOn, msgOff) => {
    const b = view.querySelector(sel); if (!b) return;
    b.onclick = () => {
      if (!requireLogin()) return;
      const r = store.toggle(kindKey, item);
      b.classList.toggle('on', r); b.innerHTML = icon(r ? on : off);
      toast(r ? msgOn : msgOff, 'ok');
    };
  };
  toggleBtn('[data-list]', 'watchlist', 'check', 'plus', 'İzleme listene eklendi', 'İzleme listenden çıkarıldı');
  toggleBtn('[data-fav]', 'favorites', 'heartFill', 'heart', 'Favorilere eklendi', 'Favorilerden çıkarıldı');
  view.querySelector('[data-follow]')?.addEventListener('click', (e) => {
    if (!requireLogin()) return;
    const on = store.toggleFollow(item, { releaseDate });
    e.currentTarget.classList.toggle('on', on);
    toast(on ? (kind === 'tv' ? 'Yeni bölümler için bildirim alacaksın' : 'Vizyon tarihinde hatırlatılacak') : 'Bildirimler kapatıldı', 'ok');
    if (on && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission();
  });
  view.querySelector('[data-share]').onclick = () => shareTitle(item.title);

  // ----- Sekmeler -----
  const loaded = {};
  const tabs = view.querySelectorAll('[data-tab]');
  const show = (t) => {
    tabs.forEach((b) => b.classList.toggle('active', b.dataset.tab === t));
    view.querySelectorAll('[data-pane]').forEach((p) => p.classList.toggle('hidden', p.dataset.pane !== t));
    if (loaded[t]) return; loaded[t] = true;
    if (t === 'episodes') episodesPane(view.querySelector('[data-pane="episodes"]'), { d, entry, type, id, item });
    if (t === 'similar') similarPane(view.querySelector('[data-pane="similar"]'), d, type);
    if (t === 'comments') commentsPane(view.querySelector('[data-pane="comments"]'), item);
  };
  tabs.forEach((b) => (b.onclick = () => show(b.dataset.tab)));
  show(kind === 'tv' ? 'episodes' : 'overview');

  // ----- Öneriler -----
  if (d?.recommendations?.results?.length) {
    const recs = d.recommendations.results.map((x) => norm(x, type));
    view.querySelector('[data-recs]').appendChild(rowEl({ title: 'Bunları da Beğenebilirsin', items: isKids() ? [] : recs }));
  }

  // ----- Kayıt: görüntüleme geçmişi ve ?oynat=1 -----
  if (query.oynat) {
    history.replaceState(null, '', location.href.split('?')[0]);
    if (streamable && playBtn) playBtn.click();
    else if (vids.length) openTrailer(vids, item.title);
  }
}

function langCard(entry, d) {
  const li = languageInfo(entry);
  const orig = d?.original_language;
  const line = (label, ok) => `<div class="lang-line"><span>${label}</span><span class="state ${ok ? 'yes' : 'no'}">${ok ? 'Mevcut' : 'Yok'}</span></div>`;
  if (!li.any) {
    return `<div class="info-card"><h3>${icon('globe')} Dil Seçenekleri</h3>
      <div class="lang-grid"><div class="lang-line"><span>Orijinal dil</span><span class="state yes">${esc(langName(orig) || '—')}</span></div></div>
      <p class="note">Bu içerik için CATFLIX'te henüz lisanslı yayın kaynağı yok. Türkçe dublaj ve altyazı bilgisi, yönetici yayın kaynağını eklediğinde gerçek dosyaya göre gösterilir.</p></div>`;
  }
  const others = [...li.audio, ...li.subs].filter((l) => !['tr', 'en', orig].includes(l));
  return `<div class="info-card"><h3>${icon('globe')} Dil Seçenekleri</h3><div class="lang-grid">
    ${line('Türkçe dublaj', li.audio.has('tr'))}
    ${line('Türkçe altyazı', li.subs.has('tr'))}
    ${line(`Orijinal dil${orig ? ` (${esc(langName(orig))})` : ''}`, orig ? li.audio.has(orig) || li.audio.size === 0 : true)}
    ${line('İngilizce altyazı', li.subs.has('en'))}
    ${others.length ? `<div class="lang-line"><span>Diğer</span><span class="state yes">${[...new Set(others)].map(langName).join(', ')}</span></div>` : ''}
  </div><p class="note">Yalnızca yayın kaynağında gerçekten bulunan ses ve altyazı parçaları gösterilir.</p></div>`;
}

function providersCard(pr) {
  const groups = [['flatrate', 'Abonelikle'], ['rent', 'Kiralık'], ['buy', 'Satın al'], ['ads', 'Reklamlı ücretsiz'], ['free', 'Ücretsiz']].filter(([k]) => pr[k]?.length);
  if (!groups.length) return '';
  return `<div class="info-card"><h3>${icon('tv')} Türkiye'de Nerede İzlenir?</h3>
    ${groups.map(([k, l]) => `<p class="note" style="margin:0 0 8px">${l}</p><div class="providers" style="margin-bottom:14px">${pr[k].map((p) => `<img src="${img(p.logo_path, 'w92')}" alt="${esc(p.provider_name)}" title="${esc(p.provider_name)}" loading="lazy">`).join('')}</div>`).join('')}
    <a class="link" style="font-size:13px" href="${esc(pr.link)}" target="_blank" rel="noopener">Tüm seçenekler (JustWatch) →</a></div>`;
}

async function episodesPane(el, { d, entry, type, id, item }) {
  const seasons = d ? d.seasons.filter((s) => s.season_number > 0 || d.seasons.length === 1) : (entry.seasons || []).map((s) => ({ season_number: +s.n, name: s.name || `${s.n}. Sezon`, episode_count: s.episodes?.length || 0 }));
  if (!seasons.length) { el.innerHTML = '<p class="note">Sezon bilgisi yok.</p>'; return; }
  const prog = store.getProgress(item.key);
  const start = prog?.season && seasons.some((s) => s.season_number === prog.season) ? prog.season : seasons[0].season_number;
  el.innerHTML = `<div class="season-select"><select class="select" aria-label="Sezon seç">${seasons.map((s) => `<option value="${s.season_number}" ${s.season_number === start ? 'selected' : ''}>${esc(s.name)} (${s.episode_count} bölüm)</option>`).join('')}</select><span class="note" style="margin:0" data-sinfo></span></div><div data-eps></div>`;
  const sel = el.querySelector('select'), box = el.querySelector('[data-eps]');
  const load = async (n) => {
    box.innerHTML = '<div class="skeleton" style="height:120px;margin-bottom:10px"></div>'.repeat(3);
    let eps = [];
    if (d) {
      const s = await loadSeason(id, n).catch(() => null);
      eps = (s?.episodes || []).map((e) => ({ n: e.episode_number, title: e.name, overview: e.overview, runtime: e.runtime, still: e.still_path, air: e.air_date }));
      el.querySelector('[data-sinfo]').textContent = s?.air_date ? `${year(s.air_date)} · ${eps.length} bölüm` : '';
    } else {
      eps = (entry.seasons.find((s) => +s.n === +n)?.episodes || []).slice().sort((a, b) => a.n - b.n);
    }
    box.innerHTML = eps.map((e) => {
      const src = sourceFor(entry, n, e.n);
      const pr = prog && prog.season === +n && prog.episode === +e.n ? prog : null;
      const upcomingEp = e.air && daysUntil(e.air) > 0;
      return `<div class="episode" data-ep="${e.n}" ${src ? '' : 'data-nosrc'}>
        <div class="num">${e.n}</div>
        <div class="still">${e.still ? `<img src="${img(e.still, 'w300')}" alt="" loading="lazy">` : ''}${src ? `<div class="playov">${icon('play')}</div>` : ''}${pr?.d ? `<div class="progress"><i style="width:${Math.min(100, (pr.t / pr.d) * 100)}%"></i></div>` : ''}</div>
        <div><h4>${e.n}. ${esc(e.title || 'Bölüm ' + e.n)}</h4><p>${esc(e.overview || '')}</p>
          ${src ? '<span class="pill red" style="margin-top:6px">İzlenebilir</span>' : upcomingEp ? `<span class="pill blue" style="margin-top:6px">${fmtDate(e.air)}</span>` : ''}</div>
        <div class="rt">${e.runtime ? fmtRuntime(e.runtime) : ''}</div>
      </div>`;
    }).join('') || '<p class="note">Bu sezonda bölüm bilgisi yok.</p>';
  };
  box.onclick = (e) => {
    const ep = e.target.closest('[data-ep]'); if (!ep) return;
    if (ep.hasAttribute('data-nosrc')) { toast('Bu bölüm için CATFLIX\'te lisanslı yayın kaynağı yok.'); return; }
    location.hash = `#/izle/${type}/${id}/${sel.value}/${ep.dataset.ep}`;
  };
  sel.onchange = () => load(sel.value);
  load(start);
}

function similarPane(el, d, type) {
  const items = (d?.similar?.results || []).map((x) => norm(x, type));
  if (!items.length) { el.innerHTML = '<p class="note">Benzer içerik bulunamadı.</p>'; return; }
  import('../ui/components.js').then(({ gridHTML }) => { el.innerHTML = `<div class="grid">${gridHTML(items)}</div>`; lazy(el); });
}

async function commentsPane(el, item) {
  const my = store.profile?.ratings?.[item.key] || 0;
  el.innerHTML = `<div class="rating-summary"><div class="big" data-avg>–</div><div><b>CATFLIX kullanıcı puanı</b><div class="note" style="margin:2px 0 0" data-cnt></div></div></div>
    <div class="info-card">
      <h3>Puan ver ve yorum yap</h3>
      ${store.user && store.profile ? `<div class="stars" data-stars>${Array.from({ length: 10 }, (_, i) => `<button data-s="${i + 1}" class="${i < my ? 'on' : ''}" aria-label="${i + 1} puan">${icon('star')}</button>`).join('')}</div>
      <div class="note" data-my style="margin:4px 0 12px">${my ? `Puanın: ${my}/10` : 'Puan vermek için yıldızlara dokun'}</div>
      <textarea class="textarea" data-text maxlength="1500" placeholder="Bu içerik hakkında ne düşünüyorsun? (spoiler vermemeye özen göster)"></textarea>
      <div class="modal-actions"><button class="btn btn-red btn-sm" data-send>Yorumu gönder</button></div>`
      : `<p class="note" style="margin:0">Puan vermek ve yorum yazmak için <a class="link" href="#/giris">giriş yap</a>.</p>`}
    </div>
    <div data-list><div class="skeleton" style="height:70px"></div></div>`;
  let rating = my;
  const stars = el.querySelector('[data-stars]');
  if (stars) {
    stars.onclick = (e) => {
      const b = e.target.closest('[data-s]'); if (!b) return;
      rating = +b.dataset.s === rating ? 0 : +b.dataset.s;
      stars.querySelectorAll('button').forEach((x, i) => x.classList.toggle('on', i < rating));
      el.querySelector('[data-my]').textContent = rating ? `Puanın: ${rating}/10` : 'Puan vermek için yıldızlara dokun';
      store.rate(item.key, rating);
    };
    el.querySelector('[data-send]').onclick = async (e) => {
      const t = el.querySelector('[data-text]').value.trim();
      if (!t && !rating) return toast('Yorum veya puan ekleyin', 'err');
      e.target.disabled = true;
      try { await store.addComment(item.key, t, rating); el.querySelector('[data-text]').value = ''; toast('Yorumun yayınlandı', 'ok'); await list(); }
      catch (err) { toast(err.message, 'err'); }
      e.target.disabled = false;
    };
  }
  const list = async () => {
    const box = el.querySelector('[data-list]');
    try {
      const cs = await store.listComments(item.key);
      const rated = cs.filter((c) => c.rating);
      el.querySelector('[data-avg]').textContent = rated.length ? (rated.reduce((a, c) => a + c.rating, 0) / rated.length).toFixed(1) : '–';
      el.querySelector('[data-cnt]').textContent = `${rated.length} puan · ${cs.filter((c) => c.text).length} yorum`;
      box.innerHTML = cs.filter((c) => c.text).map((c) => `<div class="comment"><img class="avatar" src="${esc(avatarSrc(c.avatar))}" alt="">
        <div><div class="comment-head"><b>${esc(c.name)}</b>${c.rating ? `<span class="score">${icon('star')}${c.rating}/10</span>` : ''}<small>${timeAgo(c.createdAt)}</small>
        ${store.user && (store.user.uid === c.uid || store.user.isAdmin) ? `<button class="link" style="margin-left:auto;font-size:13px" data-del="${esc(c.id)}">Sil</button>` : ''}</div><p>${esc(c.text)}</p></div></div>`).join('') || '<p class="note">Henüz yorum yok. İlk yorumu sen yaz!</p>';
      box.querySelectorAll('[data-del]').forEach((b) => (b.onclick = async () => { if (await confirmDialog('Yorumu sil', 'Bu yorum kalıcı olarak silinecek.', 'Sil')) { await store.deleteComment(b.dataset.del).catch((er) => toast(er.message, 'err')); list(); } }));
    } catch (err) { box.innerHTML = `<p class="note">Yorumlar yüklenemedi: ${esc(err.message)}</p>`; }
  };
  list();
}
