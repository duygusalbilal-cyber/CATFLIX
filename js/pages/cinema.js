// Sinema: vizyondaki, yakında gelecek ve popüler filmler + fragmanlar (Türkçe dublaj / Türkçe altyazılı / orijinal).
// Veriler GitHub Actions'ta TMDB'den sunucu tarafında çekilir (data/sinema.json); tarayıcıda API anahtarı yoktur.
// Filmlerin kendisi sinemadadır: CATFLIX'te yalnızca resmî fragmanlar oynatılır.
import { esc, icon, lazy, fmtDate, daysUntil } from '../core/utils.js';
import { emptyState } from '../ui/components.js';
import { openYouTube } from '../player/ytplayer.js';

const IMG = 'https://image.tmdb.org/t/p/';
export const TR_LABEL = { dublaj: 'Türkçe Dublaj', altyazi: 'Türkçe Altyazılı', turkce: 'Türkçe', orijinal: 'Orijinal Dil' };
const SECTIONS = [['vizyonda', 'Vizyonda'], ['yakinda', 'Yakında'], ['populer', 'Popüler'], ['turk', 'Yerli Yapımlar']];

let dataP;
export function loadCinema() {
  dataP ||= fetch('data/sinema.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  return dataP;
}

const langBadges = (f) => {
  const has = new Set(f.tr.map((t) => t.tp));
  return [has.has('dublaj') && '<span class="pill red">Dublaj fragman</span>', has.has('altyazi') && '<span class="pill">Altyazılı fragman</span>'].filter(Boolean).join('');
};

export function cineCard(f, sec) {
  const days = f.d ? daysUntil(f.d) : null;
  const dateTxt = f.d ? (days > 0 ? `${fmtDate(f.d)} · ${days} gün kaldı` : sec === 'vizyonda' || days > -60 ? `${fmtDate(f.d)}'de vizyona girdi` : fmtDate(f.d).slice(-4)) : '';
  return `<a class="card cine-card" href="#/sinema/${f.id}" aria-label="${esc(f.t)}">
    <div class="poster-wrap"><img class="poster" data-src="${IMG}w342${esc(f.p)}" alt="${esc(f.t)}">
      <div class="badges">${f.v && f.vc > 20 ? `<span class="pill gold">★ ${f.v}</span>` : ''}${langBadges(f)}</div></div>
    <div class="card-info" style="display:block"><div class="card-title">${esc(f.t)}</div><div class="card-sub">${esc(dateTxt)}</div></div></a>`;
}

export async function render(view, params, query = {}) {
  const data = await loadCinema();
  if (!data) {
    view.innerHTML = `<div class="page">${emptyState('film', 'Sinema bölümü hazırlanıyor', 'Vizyon bilgileri bir sonraki katalog güncellemesinde gelecek.')}</div>`;
    return;
  }
  if (params.id) return detail(view, data, params.id);
  const tab = SECTIONS.some(([k]) => k === query.bolum) ? query.bolum : 'vizyonda';
  const hero = data.films[data.sections.vizyonda?.[0]] || Object.values(data.films)[0];
  view.innerHTML = `
    ${hero ? `<section class="cine-hero" style="--cimg:url('${IMG}w1280${esc(hero.b || hero.p)}')"><div class="cine-hero-in page">
      <span class="pill red">Şimdi sinemalarda</span><h1>${esc(hero.t)}</h1><p>${esc((hero.ov || '').slice(0, 220))}${(hero.ov || '').length > 220 ? '…' : ''}</p>
      <div class="hero-actions">${hero.tr.length ? `<button class="btn btn-red" data-play="${hero.id}">${icon('play')} Fragmanı izle</button>` : ''}<a class="btn btn-ghost" href="#/sinema/${hero.id}">${icon('info')} Detaylar</a></div></div></section>` : ''}
    <div class="page">
      <h1 class="page-title" style="margin-top:8px">Sinema</h1>
      <p class="page-sub">Türkiye'de vizyondaki ve yakında vizyona girecek filmler, resmî fragmanlarıyla. Türkçe dublaj ya da altyazılı fragman yayınlanmışsa ayrıca gösterilir. Filmlerin kendisi sinemalarda; burada yalnızca fragmanları izlenebilir.</p>
      <div class="chips-scroll" data-tabs style="margin-bottom:16px">${SECTIONS.map(([k, l]) => `<a class="chip ${k === tab ? 'active' : ''}" href="#/sinema?bolum=${k}">${l} <small style="opacity:.6">${(data.sections[k] || []).length}</small></a>`).join('')}</div>
      <div class="chips-scroll" data-f style="margin-bottom:18px"><button class="chip active" data-lang="">Tüm fragmanlar</button><button class="chip" data-lang="dublaj">Türkçe dublaj fragmanı olanlar</button><button class="chip" data-lang="altyazi">Türkçe altyazılı fragmanı olanlar</button></div>
      <div class="grid" data-grid></div>
      <p class="note" style="margin-top:26px">Film bilgileri ve afişler: <a class="link" href="https://www.themoviedb.org" target="_blank" rel="noopener">TMDB</a>. Fragmanlar dağıtımcıların resmî YouTube kanallarından oynatılır. Son güncelleme: ${new Date(data.generated).toLocaleString('tr')}.</p>
    </div>`;
  const grid = view.querySelector('[data-grid]');
  const draw = (lang) => {
    const list = (data.sections[tab] || []).map((id) => data.films[id]).filter((f) => f && (!lang || f.tr.some((t) => t.tp === lang)));
    grid.innerHTML = list.map((f) => cineCard(f, tab)).join('') || `<div style="grid-column:1/-1">${emptyState('film', 'Film bulunamadı', lang ? 'Bu bölümde bu dilde fragmanı olan film yok.' : '')}</div>`;
    lazy(grid);
  };
  draw('');
  view.querySelector('[data-f]').onclick = (e) => {
    const b = e.target.closest('[data-lang]'); if (!b) return;
    view.querySelectorAll('[data-lang]').forEach((x) => x.classList.toggle('active', x === b));
    draw(b.dataset.lang);
  };
  view.querySelector('[data-play]')?.addEventListener('click', () => playTrailers(hero));
}

export function playTrailers(f, key) {
  if (!f?.tr?.length) return;
  const q = f.tr.map((t) => ({ id: t.k, title: `${f.t} — ${TR_LABEL[t.tp]} Fragman` }));
  const start = key || f.tr[0].k;
  openYouTube({ id: start, title: q.find((x) => x.id === start)?.title, channel: 'Resmî fragman', queue: q });
}

function detail(view, data, id) {
  const f = data.films[id];
  if (!f) { view.innerHTML = `<div class="page">${emptyState('film', 'Film bulunamadı', 'Vizyon listesi güncellenmiş olabilir.')}<p style="text-align:center"><a class="btn btn-outline" href="#/sinema">Sinemaya dön</a></p></div>`; return; }
  const days = f.d ? daysUntil(f.d) : null;
  const groups = ['dublaj', 'altyazi', 'turkce', 'orijinal'].map((tp) => [tp, f.tr.filter((t) => t.tp === tp)]).filter(([, l]) => l.length);
  const hasTr = groups.some(([tp]) => tp !== 'orijinal');
  view.innerHTML = `<section class="cine-hero tall" style="--cimg:url('${IMG}w1280${esc(f.b || f.p)}')"></section>
  <div class="page cine-detail">
    <img class="cine-poster" src="${IMG}w500${esc(f.p)}" alt="${esc(f.t)}">
    <div class="cine-info">
      <h1>${esc(f.t)}</h1>
      ${f.o && f.o !== f.t ? `<div class="cine-orig">${esc(f.o)}</div>` : ''}
      <div class="meta-row">
        ${f.d ? `<span>${days > 0 ? `${esc(fmtDate(f.d))} · ${days} gün kaldı` : `Vizyon: ${esc(fmtDate(f.d))}`}${f.trd ? '' : ' (dünya geneli)'}</span>` : ''}
        ${f.rt ? `<span>${Math.floor(f.rt / 60)} sa ${f.rt % 60} dk</span>` : ''}
        ${f.g.length ? `<span>${esc(f.g.join(', '))}</span>` : ''}
        ${f.v && f.vc > 20 ? `<span class="pill gold">★ ${f.v} <small>(${f.vc.toLocaleString('tr')} oy)</small></span>` : ''}
      </div>
      ${f.ov ? `<p class="cine-ov">${esc(f.ov)}</p>` : ''}
      ${f.dir.length ? `<p class="cine-credit"><b>Yönetmen:</b> ${esc(f.dir.join(', '))}</p>` : ''}
      ${f.cast.length ? `<p class="cine-credit"><b>Oyuncular:</b> ${esc(f.cast.join(', '))}</p>` : ''}
      <h2 class="cine-h2">Fragmanlar</h2>
      ${groups.length ? groups.map(([tp, l]) => `<div class="cine-tr-group"><h3>${TR_LABEL[tp]}</h3><div class="cine-tr-list">${l.map((t) => `
        <button class="cine-tr" data-k="${esc(t.k)}"><span class="cine-tr-thumb"><img src="https://i.ytimg.com/vi/${esc(t.k)}/mqdefault.jpg" alt="" loading="lazy">${icon('play')}</span><span>${esc(t.n)}</span></button>`).join('')}</div></div>`).join('')
        : '<p class="note">Bu film için henüz fragman yayınlanmadı.</p>'}
      ${groups.length && !hasTr ? '<p class="note" style="margin-top:10px">Bu film için dağıtımcı henüz Türkçe dublaj ya da altyazılı fragman yayınlamadı; yalnızca orijinal fragman var.</p>' : ''}
      <p style="margin-top:22px"><a class="btn btn-outline btn-sm" href="#/sinema">${icon('back').replace('<svg', '<svg style="width:16px;height:16px"')} Sinema</a>
        <a class="btn btn-ghost btn-sm" href="https://www.themoviedb.org/movie/${f.id}?language=tr" target="_blank" rel="noopener">TMDB sayfası</a></p>
    </div>
  </div>`;
  view.querySelector('.cine-info').onclick = (e) => { const b = e.target.closest('[data-k]'); if (b) playTrailers(f, b.dataset.k); };
}

// Ana sayfa satırı
export function cineRow(title, films, sec, more) {
  const el = document.createElement('section');
  el.className = 'row';
  el.innerHTML = `<div class="row-head"><h2 class="row-title">${esc(title)}</h2><a class="row-more" href="${more}">Tümünü Gör ${icon('chevR').replace('<svg', '<svg style="width:16px;height:16px"')}</a></div>
    <div class="row-track">${films.map((f) => cineCard(f, sec)).join('')}</div>`;
  lazy(el);
  return el;
}

export async function cinemaRows(container, before) {
  const data = await loadCinema();
  if (!data) return;
  const pick = (k) => (data.sections[k] || []).map((id) => data.films[id]).filter(Boolean).slice(0, 20);
  const rows = [['Vizyondaki Filmler', 'vizyonda'], ['Yakında Sinemalarda', 'yakinda']]
    .map(([t, k]) => pick(k).length >= 3 && cineRow(t, pick(k), k, `#/sinema?bolum=${k}`)).filter(Boolean);
  rows.forEach((r) => container.insertBefore(r, before && before.parentNode === container ? before : null));
}
