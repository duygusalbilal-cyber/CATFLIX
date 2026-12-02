// Sinema ve Diziler: trend, vizyondaki, yakında, popüler ve en yüksek puanlı yapımlar + resmî fragmanlar
// (Türkçe dublaj / Türkçe altyazılı / orijinal). Veriler GitHub Actions'ta TMDB'den sunucu tarafında çekilir
// (data/sinema.json); tarayıcıda API anahtarı yoktur. Bu yapımların kendisi CATFLIX'te yayınlanmaz, yalnızca fragmanları oynatılır.
import { esc, icon, lazy, fmtDate, daysUntil, openModal, toast } from '../core/utils.js';
import { store } from '../core/store.js';
import { emptyState, requireLogin } from '../ui/components.js';
import { openYouTube } from '../player/ytplayer.js';

const IMG = 'https://image.tmdb.org/t/p/';
export const TR_LABEL = { dublaj: 'Türkçe Dublaj', altyazi: 'Türkçe Altyazılı', turkce: 'Türkçe', orijinal: 'Orijinal Dil' };
const ROWS = [
  ['trend', 'Haftanın Trendleri', ''],
  ['vizyonda', 'Vizyondaki Filmler', 'movie'],
  ['yakinda', 'Yakında Sinemalarda', 'movie'],
  ['trend_film', 'Trend Filmler', 'movie'],
  ['trend_dizi', 'Trend Diziler', 'tv'],
  ['populer_film', 'Popüler Filmler', 'movie'],
  ['populer_dizi', 'Popüler Diziler', 'tv'],
  ['turk_film', 'Yeni Yerli Filmler', 'movie'],
  ['turk_dizi', 'Popüler Türk Dizileri', 'tv'],
  ['puan_film', 'En Yüksek Puanlı Filmler', 'movie'],
  ['puan_dizi', 'En Yüksek Puanlı Diziler', 'tv'],
];

let dataP;
export function loadCinema() {
  dataP ||= fetch('data/sinema.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((d) => {
    if (!d) return null;
    for (const [k, f] of Object.entries(d.films)) { if (!f.k) { f.k = 'movie'; f.id = k; } }
    return d;
  }).catch(() => null);
  return dataP;
}

const year = (f) => (f.d || '').slice(0, 4);
const showVote = (f) => f.v > 0 && f.vc >= 20;
const storeItem = (f) => ({ key: `cine_${f.id}`, id: f.id, type: 'cine', title: f.t, poster: f.p, backdrop: f.b, date: f.d, vote: f.v, genres: f.g });
const chips = (f) => `<div class="cx-chips">${showVote(f) ? `<span class="cx-chip vote">★ ${f.v.toFixed(1)}</span>` : ''}${year(f) ? `<span class="cx-chip red">${year(f)}</span>` : ''}${f.g.length ? `<span class="cx-chip red">${esc(f.g.join(' · '))}</span>` : ''}${f.k === 'tv' ? '<span class="cx-chip">Dizi</span>' : ''}</div>`;

export function cxCard(f) {
  const hasTr = f.tr.some((t) => t.tp === 'dublaj' || t.tp === 'altyazi');
  return `<a class="cx-card" href="#/sinema/${esc(f.id)}" data-cx="${esc(f.id)}" aria-label="${esc(f.t)}">
    <div class="cx-poster"><img data-src="${IMG}w342${esc(f.p)}" alt="" loading="lazy">
      ${showVote(f) ? `<span class="cx-vote">★ ${f.v.toFixed(1)}</span>` : ''}${year(f) ? `<span class="cx-year">${year(f)}</span>` : ''}
      ${hasTr ? '<span class="cx-trbadge">TR fragman</span>' : ''}
      <span class="cx-ovtitle">${esc(f.t)}</span></div>
    <div class="cx-meta"><b>${esc(f.t)}</b><small>${esc(f.g.join(' • ') || (f.k === 'tv' ? 'Dizi' : 'Film'))}</small></div></a>`;
}

export function cxRow(title, list, more) {
  const el = document.createElement('section');
  el.className = 'row cx-row';
  el.innerHTML = `<div class="row-head"><h2 class="row-title">${esc(title)}</h2>${more ? `<a class="row-more" href="${more}">Tümünü Gör ${icon('chevR').replace('<svg', '<svg style="width:16px;height:16px"')}</a>` : ''}</div>
    <div class="row-track">${list.map(cxCard).join('')}</div>`;
  lazy(el);
  return el;
}

// Kartlara tıklayınca sayfa değişmeden detay penceresi açılır
function bindDetails(root, data) {
  root.addEventListener('click', (e) => {
    const a = e.target.closest('[data-cx]');
    if (!a || e.metaKey || e.ctrlKey) return;
    const f = data.films[a.dataset.cx];
    if (!f) return;
    e.preventDefault();
    openDetail(f);
  });
}

export async function cinemaRows(container, before) {
  const data = await loadCinema();
  if (!data) return;
  const pick = (k) => (data.sections[k] || []).map((id) => data.films[id]).filter(Boolean).slice(0, 20);
  [['Haftanın Trendleri', 'trend'], ['Vizyondaki Filmler', 'vizyonda'], ['Yakında Sinemalarda', 'yakinda']].forEach(([t, k]) => {
    const l = pick(k);
    if (l.length >= 3) container.insertBefore(cxRow(t, l, `#/sinema?bolum=${k}`), before && before.parentNode === container ? before : null);
  });
  bindDetails(container, data);
}

export async function render(view, params, query = {}) {
  const data = await loadCinema();
  if (!data) {
    view.innerHTML = `<div class="page">${emptyState('film', 'Sinema bölümü hazırlanıyor', 'Film ve dizi bilgileri bir sonraki katalog güncellemesinde gelecek.')}</div>`;
    return;
  }
  if (params.id) {
    const f = data.films[params.id];
    view.innerHTML = `<div class="page" style="padding-top:20px">${f ? '' : emptyState('film', 'Bulunamadı', 'Liste güncellenmiş olabilir.')}<div data-d></div></div>`;
    if (f) view.querySelector('[data-d]').appendChild(detailEl(f, null));
    return;
  }
  const kind = ['movie', 'tv'].includes(query.tur) ? query.tur : '';
  const get = (k) => (data.sections[k] || []).map((id) => data.films[id]).filter((f) => f && (!kind || f.k === kind));

  if (query.bolum) {
    const row = ROWS.find((r) => r[0] === query.bolum);
    const list = get(query.bolum);
    view.innerHTML = `<div class="page"><h1 class="page-title">${esc(row?.[1] || 'Sinema')}</h1>
      <p class="page-sub"><a class="link" href="#/sinema">← Sinema ve Diziler</a></p>
      <div class="cx-grid">${list.map(cxCard).join('')}</div></div>`;
    lazy(view); bindDetails(view, data);
    return;
  }

  const heroes = get('trend').filter((f) => f.b).slice(0, 6);
  view.innerHTML = `<section class="cx-hero" data-hero></section>
    <div class="page cx-page">
      <div class="chips-scroll" style="margin:6px 0 4px">
        <a class="chip ${!kind ? 'active' : ''}" href="#/sinema">Tümü</a><a class="chip ${kind === 'movie' ? 'active' : ''}" href="#/sinema?tur=movie">Filmler</a><a class="chip ${kind === 'tv' ? 'active' : ''}" href="#/sinema?tur=tv">Diziler</a>
      </div>
      <div data-rows></div>
      <p class="note" style="margin-top:26px">Bilgiler ve afişler <a class="link" href="https://www.themoviedb.org" target="_blank" rel="noopener">TMDB</a>'den alınır. Bu bölümdeki yapımların kendisi CATFLIX'te yayınlanmaz; dağıtımcıların resmî YouTube kanallarındaki fragmanlar oynatılır. Türkçe dublaj ya da altyazılı fragman yalnızca yayınlanmışsa gösterilir. Son güncelleme: ${new Date(data.generated).toLocaleString('tr')}.</p>
    </div>`;
  const rowsBox = view.querySelector('[data-rows]');
  const used = new Set();
  for (const [k, title, rk] of ROWS) {
    if (kind && rk && rk !== kind) continue;
    let list = get(k);
    const fresh = list.filter((f) => !used.has(f.id));
    if (fresh.length >= 6) list = fresh; // aynı yapımın her satırda tekrarını azalt
    list = list.slice(0, 20);
    if (list.length < 3) continue;
    list.slice(0, 8).forEach((f) => used.add(f.id));
    rowsBox.appendChild(cxRow(title, list, `#/sinema?bolum=${k}${kind ? `&tur=${kind}` : ''}`));
  }
  bindDetails(view, data);

  const heroBox = view.querySelector('[data-hero]');
  let hi = 0, timer;
  const drawHero = () => {
    const f = heroes[hi];
    if (!f) { heroBox.remove(); return; }
    heroBox.style.setProperty('--cimg', `url('${IMG}w1280${f.b}')`);
    heroBox.innerHTML = `<div class="cx-hero-in">
      ${chips(f)}
      <h1>${esc(f.t)}</h1>
      <p>${esc(f.ov)}</p>
      <div class="cx-actions">
        ${f.tr.length ? `<button class="btn btn-red" data-a="tr">${icon('play')} Fragmanı İzle</button>` : ''}
        <button class="btn btn-ghost" data-a="list">${icon(store.inList('watchlist', `cine_${f.id}`) ? 'check' : 'plus')} Listeme Ekle</button>
        <button class="btn btn-ghost" data-a="info">${icon('info')} Detaylar</button>
      </div>
      ${heroes.length > 1 ? `<div class="cx-dots">${heroes.map((_, i) => `<button class="${i === hi ? 'on' : ''}" data-i="${i}" aria-label="${i + 1}. yapım"></button>`).join('')}</div>` : ''}</div>`;
  };
  const restart = () => { clearInterval(timer); timer = setInterval(() => { if (document.hidden || document.querySelector('.modal-back, .player')) return; hi = (hi + 1) % heroes.length; drawHero(); }, 9000); };
  heroBox.onclick = (e) => {
    const f = heroes[hi];
    const i = e.target.closest('[data-i]');
    if (i) { hi = +i.dataset.i; drawHero(); restart(); return; }
    const b = e.target.closest('[data-a]');
    if (b?.dataset.a === 'tr') chooseTrailer(f);
    if (b?.dataset.a === 'info') openDetail(f);
    if (b?.dataset.a === 'list') toggleList(f, b);
  };
  drawHero();
  if (heroes.length > 1) restart();
  return () => clearInterval(timer);
}

function toggleList(f, btn, kind = 'watchlist') {
  if (!requireLogin('Listene eklemek için giriş yap.')) return;
  const on = store.toggle(kind, storeItem(f));
  if (btn) btn.innerHTML = kind === 'watchlist' ? `${icon(on ? 'check' : 'plus')} ${btn.dataset.label || 'Listeme Ekle'}` : `${icon(on ? 'heartFill' : 'heart')} Favori`;
  toast(kind === 'watchlist' ? (on ? 'İzleme listene eklendi' : 'İzleme listenden çıkarıldı') : (on ? 'Favorilere eklendi' : 'Favorilerden çıkarıldı'), 'ok');
}

export function playTrailer(f, key) {
  if (!f?.tr?.length) return;
  const q = f.tr.map((t) => ({ id: t.k, title: `${f.t} — ${TR_LABEL[t.tp]} Fragman` }));
  const start = key || f.tr[0].k;
  openYouTube({ id: start, title: q.find((x) => x.id === start)?.title, channel: 'Resmî fragman', queue: q });
}

// Birden fazla dil seçeneği varsa sor: Türkçe Dublaj / Türkçe Altyazılı / Orijinal
function chooseTrailer(f) {
  const types = [...new Set(f.tr.map((t) => t.tp))];
  if (types.length <= 1) return playTrailer(f);
  const box = document.createElement('div');
  box.className = 'cx-choose';
  box.innerHTML = `<h3>Fragmanı nasıl izlemek istersin?</h3>${types.map((tp) => `<button class="btn ${tp === types[0] ? 'btn-red' : 'btn-ghost'}" data-tp="${tp}">${TR_LABEL[tp]}</button>`).join('')}`;
  const m = openModal(box, { center: true });
  box.onclick = (e) => { const b = e.target.closest('[data-tp]'); if (!b) return; m.close(); playTrailer(f, f.tr.find((t) => t.tp === b.dataset.tp).k); };
}

function detailEl(f, modal) {
  const el = document.createElement('div');
  el.className = 'cx-detail';
  el.style.setProperty('--cimg', f.b ? `url('${IMG}w1280${f.b}')` : 'none');
  const days = f.d ? daysUntil(f.d) : null;
  const groups = ['dublaj', 'altyazi', 'turkce', 'orijinal'].map((tp) => [tp, f.tr.filter((t) => t.tp === tp)]).filter(([, l]) => l.length);
  const hasTr = groups.some(([tp]) => tp !== 'orijinal');
  const when = f.k === 'tv'
    ? [f.d && `İlk yayın: ${fmtDate(f.d)}`, f.ns && `${f.ns} sezon`, f.ne && `${f.ne} bölüm`].filter(Boolean).join(' · ')
    : f.d ? (days > 0 ? `Türkiye vizyonu: ${fmtDate(f.d)} · ${days} gün kaldı` : `Vizyon: ${fmtDate(f.d)}${f.trd ? '' : ' (dünya geneli)'}`) : '';
  const dur = f.rt ? `${f.k === 'tv' ? 'Bölüm ~' : ''}${Math.floor(f.rt / 60) ? `${Math.floor(f.rt / 60)} sa ` : ''}${f.rt % 60} dk` : '';
  el.innerHTML = `
    ${modal ? `<div class="cx-d-head"><b>${esc(f.t)}</b><button class="btn btn-red btn-sm" data-close>${icon('close')} Kapat</button></div>` : ''}
    <div class="cx-d-body">
      <img class="cx-d-poster" src="${IMG}w500${esc(f.p)}" alt="${esc(f.t)}">
      <div class="cx-d-info">
        ${chips(f)}
        <h2>${esc(f.t)}</h2>
        ${f.o && f.o !== f.t ? `<div class="cx-d-orig">${esc(f.o)}</div>` : ''}
        ${when || dur ? `<div class="cx-d-when">${esc([when, dur].filter(Boolean).join(' · '))}</div>` : ''}
        ${f.ov ? `<p class="cx-d-ov">${esc(f.ov)}</p>` : ''}
        ${f.dir.length ? `<p class="cx-d-credit"><b>${f.k === 'tv' ? 'Yaratıcı' : 'Yönetmen'}:</b> ${esc(f.dir.join(', '))}</p>` : ''}
        ${f.cast.length ? `<p class="cx-d-credit"><b>Oyuncular:</b> ${esc(f.cast.join(', '))}</p>` : ''}
        <div class="cx-actions">
          ${f.tr.length ? `<button class="btn btn-red" data-a="tr">${icon('play')} Fragman</button>` : ''}
          <button class="btn btn-ghost" data-a="list" data-label="İzleme Listesi">${icon(store.inList('watchlist', `cine_${f.id}`) ? 'check' : 'plus')} İzleme Listesi</button>
          <button class="btn btn-ghost" data-a="fav">${icon(store.inList('favorites', `cine_${f.id}`) ? 'heartFill' : 'heart')} Favori</button>
        </div>
        <h3 class="cx-d-h3">Fragmanlar</h3>
        ${groups.length ? groups.map(([tp, l]) => `<div class="cx-trg"><h4>${TR_LABEL[tp]}</h4><div class="cx-trl">${l.map((t) => `
          <button class="cx-tr" data-k="${esc(t.k)}"><span class="cx-tr-th"><img src="https://i.ytimg.com/vi/${esc(t.k)}/mqdefault.jpg" alt="" loading="lazy">${icon('play')}</span><span>${esc(t.n)}</span></button>`).join('')}</div></div>`).join('')
          : '<p class="note">Bu yapım için henüz fragman yayınlanmadı.</p>'}
        ${groups.length && !hasTr ? '<p class="note" style="margin-top:8px">Dağıtımcı henüz Türkçe dublaj ya da altyazılı fragman yayınlamadı; yalnızca orijinal fragman var.</p>' : ''}
        <p class="note" style="margin-top:14px">Bu yapım CATFLIX'te yayınlanmıyor; yalnızca resmî fragmanları izlenebilir.</p>
      </div>
    </div>`;
  el.onclick = (e) => {
    const k = e.target.closest('[data-k]')?.dataset.k;
    if (k) { modal?.close(); playTrailer(f, k); return; }
    const b = e.target.closest('[data-a]');
    if (b?.dataset.a === 'tr') { modal?.close(); chooseTrailer(f); }
    if (b?.dataset.a === 'list') toggleList(f, b);
    if (b?.dataset.a === 'fav') toggleList(f, b, 'favorites');
    if (e.target.closest('[data-close]')) modal?.close();
  };
  return el;
}

export function openDetail(f) {
  const holder = document.createElement('div');
  holder.className = 'cx-modal';
  const m = openModal(holder, { bare: true });
  holder.appendChild(detailEl(f, m));
  return m;
}
