// Ana sayfa — gerçek, izlenebilir içerikler (tekrarsız), ardından isteğe bağlı TMDB keşif satırları
import { store } from '../core/store.js';
import { hasKey } from '../core/tmdb.js';
import { ROWS, HOME_ORDER } from '../core/rows.js';
import { library, byGenre, kidsFilter, isKidsItem, GENRE_LABELS, STAR_ACTORS, byActor, cartoonShows } from '../core/library.js';
import { esc, icon, html } from '../core/utils.js';
import { rowEl, rowFromKey, bindCards, titleHref, requireLogin, isKids, remember, emptyState, fmtDur } from '../ui/components.js';

const DUBBED_ACTION_IDS = ['aIVnimWhxhU', 'yqvICLQkrUw', '_00T6JpQoMU'];

// Eski sürümle uyumluluk (arama sayfası kullanıyor)
export function catalogItems() {
  return Object.values(store.catalog).filter((e) => !e.hidden).map((e) => ({
    key: e.key, id: e.id, type: e.type, kind: e.kind, title: e.title, poster: e.poster, backdrop: e.backdrop, date: e.date || '', vote: e.vote || 0,
    genres: e.genres || [], overview: e.overview || '', custom: e.type === 'custom', createdAt: e.createdAt,
  }));
}

export async function render(view) {
  bindCards(view);
  const kids = isKids();
  const hero = html('<section class="hero lib-hero"><div class="hero-stage"></div><div class="hero-dots"></div></section>');
  const rows = html('<div class="rows"></div>');
  view.append(hero, rows);

  let lib;
  try { lib = await library(); } catch { lib = null; }
  if (!lib || (!lib.live.length && !Object.keys(lib.youtube).length)) {
    hero.remove();
    rows.classList.add('no-hero');
    rows.innerHTML = `<div class="page">${emptyState('warn', 'İçerikler şu anda yüklenemedi', 'Bağlantını kontrol edip sayfayı yenile. Sorun sürerse katalog güncelleniyor olabilir.', '<button class="btn btn-red btn-sm" style="margin-top:12px" onclick="location.reload()">Yenile</button>')}</div>`;
    return;
  }

  // Tekrarı önleyen satır yardımcısı: bir içerik ana sayfada yalnızca bir kez görünür
  const used = new Set();
  const take = (items, n = 20) => {
    const out = [];
    for (const x of kidsFilter(items)) { if (out.length >= n) break; if (used.has(x.key)) continue; used.add(x.key); out.push(x); }
    return out;
  };
  const add = (title, items, opts = {}) => { const list = take(items, opts.n || 20); if (list.length >= (opts.min || 3)) rows.appendChild(rowEl({ title, items: list, ...opts })); };

  const yt = lib.youtube;
  const ytCat = (cat) => interleaveMany(Object.values(yt).filter((c) => c.cat === cat).map((c) => c.items));
  const films = lib.films;
  const dubbedAction = DUBBED_ACTION_IDS
    .map((id) => lib.byKey.get('yt_' + id))
    .filter((item) => item?.col === 'yabancisinema');

  // ---------- Banner ----------
  const heroItems = [...ytCat('yeni-turk').slice(0, 3), ...ytCat('yesilcam').slice(0, 2), ...ytCat('dublaj').slice(0, 1), ...ytCat('turk-film').slice(0, 1)]
    .filter((x, i, a) => !dubbedAction.includes(x) && a.findIndex((y) => y.key === x.key) === i).filter((x) => !kids || isKidsItem(x)).slice(0, 6);
  drawHero(hero, heroItems.length ? heroItems : films.slice(0, 1));
  heroItems.forEach((x) => used.add(x.key));

  // ---------- Satırlar ----------
  const cw = store.continueWatching();
  if (cw.length) rows.appendChild(rowEl({ title: store.profile ? `${store.profile.name} için İzlemeye Devam Et` : "İzlemeye Devam Et", items: cw.map((c) => ({ ...c, progress: { ...c.progress, label: c.progress.season ? `S${c.progress.season} B${c.progress.episode}` : '' } })), wide: true }));

  if (kids) {
    add('Çizgi Filmler', ytCat('cocuk'), { wide: true, more: '#/cizgi-film' });
    cartoonShows(ytCat('cocuk')).slice(0, 16).forEach(([name, l]) => add(name, l, { wide: true, more: '#/cizgi-film' }));
    add('Aile Filmleri', byGenre(lib, 'aile'), { wide: true });
    add('Belgeseller', ytCat('belgesel-tr'), { wide: true });
    return;
  }

  const W = { wide: true };
  add('Türkçe Dublaj Aksiyon', dubbedAction, { ...W, min: 1, more: '#/ucretsiz/dublaj', tag: 'DUBLAJ' });
  add('En Çok İzlenen Filmler', films, { ...W, more: '#/filmler' });
  // Çizgi filmler üstte: Tom ve Jerry, Ben 10, Maşa… (tümü Çizgi Film sayfasında)
  add('Çizgi Filmler', ytCat('cocuk'), { ...W, more: '#/cizgi-film', tag: 'YENİ' });
  const cineAnchor = document.createElement('div'); rows.appendChild(cineAnchor);
  import('./cinema.js').then((m) => m.cinemaRows(rows, cineAnchor)).catch(() => {});
  add('Yeni Türk Filmleri', ytCat('yeni-turk'), { ...W, more: '#/ucretsiz/yeni-turk', tag: 'TÜRKÇE' });
  add('Komedi Filmleri', byGenre(lib, 'komedi'), { ...W, more: '#/filmler?tur=komedi' });
  add('Türkçe Dublaj Yabancı Filmler', ytCat('dublaj'), { ...W, more: '#/ucretsiz/dublaj', tag: 'DUBLAJ' });
  // Oyuncu satırları (başlığında oyuncu adı geçen en az 3 film varsa)
  STAR_ACTORS.forEach(([name, re]) => { const l = byActor(lib, re); if (l.length >= 3) add(`${name} Filmleri`, l, { ...W, more: `#/filmler?q=${encodeURIComponent(name)}` }); });
  add('Aksiyon Filmleri', byGenre(lib, 'aksiyon'), { ...W, more: '#/filmler?tur=aksiyon' });
  add('Yeşilçam Klasikleri', ytCat('yesilcam'), { ...W, more: '#/ucretsiz/yesilcam', tag: 'TÜRKÇE' });
  liveRow(rows, lib);
  add('Gerilim ve Polisiye', byGenre(lib, 'gerilim'), { ...W, more: '#/filmler?tur=gerilim' });
  add('Korku Filmleri', byGenre(lib, 'korku'), { ...W, more: '#/filmler?tur=korku' });
  add('Romantik Filmler', byGenre(lib, 'romantik'), { ...W, more: '#/filmler?tur=romantik' });
  add('Dram', byGenre(lib, 'dram'), { ...W, more: '#/filmler?tur=dram' });
  add('Aile Filmleri', byGenre(lib, 'aile'), { ...W, more: '#/filmler?tur=aile' });
  add('Macera', byGenre(lib, 'macera'), { ...W, more: '#/filmler?tur=macera' });
  add('Türk Filmleri', ytCat('turk-film'), { ...W, more: '#/ucretsiz/turk-film', tag: 'TÜRKÇE' });

  add('Belgeseller', ytCat('belgesel-tr'), { ...W, more: '#/belgesel' });

  // ---------- TMDB keşif satırları (yalnızca bilgi ve fragman; anahtar tanımlıysa) ----------
  if (hasKey()) {
    rows.insertAdjacentHTML('beforeend', `<div class="row-head" style="margin-top:30px"><h2 class="row-title">Keşfet <span class="pill tag">Bilgi ve fragman · TMDB</span></h2></div>`);
    const cfg = store.config || {};
    const order = cfg.rowOrder?.length ? cfg.rowOrder.filter((k) => ROWS[k]) : HOME_ORDER;
    const hidden = new Set(cfg.hiddenRows || []);
    order.filter((k) => !hidden.has(k)).slice(0, 12).forEach((k) => rows.appendChild(rowFromKey(k)));
  }
}

function interleaveMany(lists) {
  const out = [];
  const max = Math.max(0, ...lists.map((l) => l.length));
  for (let i = 0; i < max; i++) lists.forEach((l) => l[i] && out.push(l[i]));
  return out;
}

function liveRow(rows, lib) {
  const ch = lib.live.filter((c) => c.ok && c.logo).slice(0, 24);
  if (ch.length < 4) return;
  const el = html(`<section class="row"><div class="row-head"><h2 class="row-title">Canlı TV <span class="live-badge" style="font-size:10px"><span class="live-dot"></span> CANLI</span></h2><a class="row-more" href="#/canli-tv">Tüm Kanallar ${icon('chevR').replace('<svg', '<svg style="width:16px;height:16px"')}</a></div>
    <div class="row-track">${ch.map((c) => `<a class="card channel" href="#/oynat/live/${encodeURIComponent(c.id)}"><div class="poster-wrap"><img class="poster loaded" src="${esc(c.logo)}" alt="${esc(c.n)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'noimg',textContent:this.alt}))">${c.st[0]?.r ? `<span class="pill res-pill">${esc(c.st[0].r)}</span>` : ''}</div><div class="card-info" style="display:block"><div class="card-title">${esc(c.n)}</div><div class="card-sub">${esc(c.g)}</div></div></a>`).join('')}</div></section>`);
  rows.appendChild(el);
}

function drawHero(hero, slides) {
  remember(slides);
  const stage = hero.querySelector('.hero-stage');
  const dots = hero.querySelector('.hero-dots');
  let cur = 0, timer;
  stage.innerHTML = slides.map((s, i) => {
    const isYt = s.type === 'yt';
    const bg = isYt ? s.backdrop.replace(/(hq|mq)default/, 'maxresdefault') : s.backdrop || s.posterHi || s.poster;
    const meta = [s.vote ? `<span class="score">${icon('star')} ${s.vote.toFixed(1)} <small style="font-weight:400;opacity:.7">TMDB</small></span>` : '', s.year ? `<span>${s.year}</span>` : '',
      `<span class="pill">${s.kind === 'dizi' || s.series ? 'Dizi' : 'Film'}</span>`, s.runtime ? `<span>${fmtDur(s.runtime)}</span>` : '',
      ...(s.genres || []).slice(0, 2).map((g) => (GENRE_LABELS[g] ? `<span>${GENRE_LABELS[g]}</span>` : '')),
      isYt ? `<span class="pill gold">${esc(s.badge)}</span>` : s.license ? `<span class="pill">${/public|cc0|mark/i.test(s.license) ? 'Kamu malı' : 'Açık lisans'}</span>` : ''].join('');
    const playHref = s.type === 'vod' ? `#/oynat/vod/${encodeURIComponent(s.id)}` : titleHref(s);
    return `<div class="hero-slide${i === 0 ? ' active' : ''}" data-i="${i}">
      <img class="hero-bg ${s.backdrop ? '' : 'soft'}" src="${esc(bg)}" alt="" ${i ? 'loading="lazy"' : 'fetchpriority="high"'} referrerpolicy="no-referrer" ${isYt ? `onerror="this.onerror=null;this.src='${esc(s.backdrop)}'"` : ''}>
      <img class="hero-poster" src="${esc(isYt ? s.backdrop : s.posterHi || s.poster)}" alt="" loading="lazy" referrerpolicy="no-referrer">
      ${!isYt && !s.backdrop && s.poster ? `<img class="hero-side-poster" src="${esc(s.posterHi || s.poster)}" alt="" referrerpolicy="no-referrer">` : ''}
      <div class="hero-content">
        <div class="hero-kicker">${i === 0 ? 'Öne Çıkan' : 'Ücretsiz · Resmî Kanal'}</div>
        <h1 class="hero-title">${esc(s.title)}</h1>
        <div class="hero-meta">${meta}</div>
        <p class="hero-overview">${esc(s.overview || '')}</p>
        <div class="hero-actions">
          <a class="btn btn-primary" href="${playHref}">${icon('play')} İzle</a>
          <a class="btn btn-ghost" href="${titleHref(s)}">${icon('info')} Detaylar</a>
          <button class="btn btn-round ${store.inList('watchlist', s.key) ? 'on' : ''}" data-list="${i}" aria-label="Listeme ekle">${icon(store.inList('watchlist', s.key) ? 'check' : 'plus')}</button>
        </div>
      </div></div>`;
  }).join('');
  dots.innerHTML = slides.length > 1 ? slides.map((_, i) => `<button class="${i === 0 ? 'active' : ''}" aria-label="Slayt ${i + 1}"></button>`).join('') : '';
  const go = (i) => {
    cur = (i + slides.length) % slides.length;
    stage.querySelectorAll('.hero-slide').forEach((el, j) => el.classList.toggle('active', j === cur));
    dots.querySelectorAll('button').forEach((el, j) => el.classList.toggle('active', j === cur));
  };
  const auto = () => { clearInterval(timer); if (slides.length > 1) timer = setInterval(() => { if (!document.body.contains(hero)) return clearInterval(timer); go(cur + 1); }, 8000); };
  dots.onclick = (e) => { const b = e.target.closest('button'); if (b) { go([...dots.children].indexOf(b)); auto(); } };
  stage.addEventListener('click', (e) => {
    const b = e.target.closest('[data-list]'); if (!b) return;
    if (!requireLogin()) return;
    const on = store.toggle('watchlist', slides[+b.dataset.list]);
    b.classList.toggle('on', on); b.innerHTML = icon(on ? 'check' : 'plus');
  });
  let sx = 0;
  stage.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; }, { passive: true });
  stage.addEventListener('touchend', (e) => { const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) { go(cur + (dx < 0 ? 1 : -1)); auto(); } });
  auto();
}
