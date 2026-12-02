// Kamu malı / açık lisanslı film ve dizi detay sayfası
import { store } from '../core/store.js';
import { library, GENRE_LABELS, byGenre } from '../core/library.js';
import { esc, icon, html, toast, lazy } from '../core/utils.js';
import { rowEl, bindCards, requireLogin, shareTitle, emptyState, fmtDur, remember } from '../ui/components.js';

export async function render(view, { id }) {
  bindCards(view);
  const lib = await library();
  const it = lib.byKey.get(`vod_${id}`);
  if (!it) { view.innerHTML = `<div class="page" style="padding-top:110px">${emptyState('film', 'İçerik bulunamadı', 'Bu içerik katalogdan kaldırılmış olabilir.', '<a class="btn btn-outline btn-sm" href="#/filmler" style="margin-top:12px">Filmlere dön</a>')}</div>`; return; }
  remember([it]);
  const p = store.profile;
  if (p?.kids && !it.g.includes('animasyon')) { view.innerHTML = `<div class="page" style="padding-top:110px">${emptyState('kid', 'Bu içerik çocuk profili için uygun değil', 'Başka bir profile geçebilirsin.')}</div>`; return; }
  const prog = store.getProgress(it.key);
  const seasons = {};
  (it.eps || []).forEach((e) => { (seasons[e.s || 1] ||= []).push(e); });
  const sKeys = Object.keys(seasons).map(Number).sort((a, b) => a - b);
  const totalRt = it.eps ? it.eps.reduce((a, e) => a + (e.r || 0), 0) : it.runtime;
  const isPD = /public|cc0|mark/i.test(it.license);
  const inList = store.inList('watchlist', it.key), fav = store.inList('favorites', it.key);
  const resumeLabel = prog?.t > 30 && prog.d && prog.t / prog.d < 0.95 ? (prog.episode ? `Devam et · ${prog.episode}. Bölüm` : 'Kaldığın yerden devam et') : it.eps ? '1. Bölümü İzle' : 'İzle';

  view.innerHTML = `
  <section class="detail-hero vod-hero">
    <img class="bg ${it.backdrop ? '' : 'soft'}" src="${esc(it.backdrop || it.posterHi)}" alt="" referrerpolicy="no-referrer">
    <div class="detail-inner">
      <div class="detail-poster"><img src="${esc(it.posterHi)}" alt="${esc(it.title)}" referrerpolicy="no-referrer" onerror="this.style.display='none'"></div>
      <div class="detail-main">
        <h1 class="detail-title">${esc(it.title)}</h1>
        ${it.original ? `<p class="detail-orig">${esc(it.original)}</p>` : ''}
        <div class="detail-meta">
          ${it.vote ? `<span class="pill gold" title="TMDB kullanıcı puanı">${icon('star')} ${it.vote.toFixed(1)} <small style="font-weight:400;opacity:.8">TMDB · ${it.votes} oy</small></span>` : ''}
          ${it.year ? `<span>${it.year}</span>` : ''}
          ${it.eps ? `<span>${sKeys.length > 1 ? `${sKeys.length} Sezon · ` : ''}${it.eps.length} Bölüm</span>` : ''}
          ${totalRt ? `<span>${fmtDur(totalRt)}</span>` : ''}
          <span class="pill">${it.eps ? 'Dizi' : 'Film'}</span>
          <span class="pill ${isPD ? 'green' : 'blue'}" title="Lisans">${esc(isPD ? 'Kamu malı' : it.license || 'Açık lisans')}</span>
        </div>
        <div class="detail-meta">${it.genres.map((g) => GENRE_LABELS[g]).filter(Boolean).map((g) => `<span>${esc(g)}</span>`).join('<span style="color:var(--text-3)">·</span>')}</div>
        <p class="detail-ov">${esc(it.overview || 'Bu içerik için açıklama bulunmuyor.')}</p>
        ${it.overviewLang === 'en' && it.overview ? '<p class="note" style="margin:-12px 0 18px">Açıklama kaynağın orijinal dilinde (İngilizce) gösteriliyor.</p>' : ''}
        <div class="detail-actions">
          <a class="btn btn-primary wide-btn" href="#/oynat/vod/${encodeURIComponent(it.id)}${prog?.episode ? '/' + prog.episode : ''}">${icon('play')} ${esc(resumeLabel)}</a>
          <button class="btn btn-round ${inList ? 'on' : ''}" data-list title="İzleme listem" aria-label="İzleme listeme ekle">${icon(inList ? 'check' : 'plus')}</button>
          <button class="btn btn-round ${fav ? 'on' : ''}" data-fav title="Favorilerim" aria-label="Favorilere ekle">${icon(fav ? 'heartFill' : 'heart')}</button>
          <button class="btn btn-round" data-share title="Paylaş" aria-label="Paylaş">${icon('share')}</button>
          <a class="btn btn-round" href="${esc(it.source)}" target="_blank" rel="noopener" title="Kaynak (Internet Archive)" aria-label="Kaynağı aç">${icon('link')}</a>
        </div>
      </div>
    </div>
  </section>
  <div class="detail-body">
    <div class="detail-left">
      ${it.eps ? `<div class="season-select">${sKeys.length > 1 ? `<select class="select" data-season>${sKeys.map((s) => `<option value="${s}">${s}. Sezon (${seasons[s].length} bölüm)</option>`).join('')}</select>` : `<h3 class="section-title" style="margin:0">Bölümler</h3>`}</div><div data-eps></div>` : ''}
      ${it.cast.length || it.director.length ? `<h3 class="section-title">Künye</h3><dl class="kv">${it.director.length ? `<dt>Yönetmen</dt><dd>${it.director.map(esc).join(', ')}</dd>` : ''}${it.cast.length ? `<dt>Oyuncular</dt><dd>${it.cast.map(esc).join(', ')}</dd>` : ''}</dl>` : ''}
    </div>
    <aside class="detail-side">
      <div class="info-card"><h3>${icon('info')} Bilgiler</h3><dl class="kv">
        ${it.year ? `<dt>Yapım yılı</dt><dd>${it.year}</dd>` : ''}
        ${totalRt ? `<dt>Süre</dt><dd>${fmtDur(totalRt)}</dd>` : ''}
        <dt>Tür</dt><dd>${it.genres.map((g) => GENRE_LABELS[g]).filter(Boolean).join(', ') || '—'}</dd>
        <dt>Lisans</dt><dd>${esc(it.license || '—')}</dd>
        <dt>Kaynak</dt><dd><a href="${esc(it.source)}" target="_blank" rel="noopener">Internet Archive ↗</a></dd>
        ${it.vote ? `<dt>Puan</dt><dd>${it.vote.toFixed(1)} / 10 (TMDB, ${it.votes} oy)</dd>` : ''}
      </dl></div>
      <div class="info-card"><h3>${icon('globe')} Dil Seçenekleri</h3><div class="lang-grid">
        <div class="lang-line"><span>Orijinal ses</span><span class="state yes">${esc(langLabel(it.lang))}</span></div>
        <div class="lang-line"><span>Türkçe dublaj</span><span class="state no">Yok</span></div>
        <div class="lang-line"><span>Türkçe altyazı</span><span class="state no">Yok</span></div>
      </div><p class="note">Kaynak dosyada yalnızca orijinal ses parçası bulunuyor. Kendi altyazı dosyanı oynatıcıdan ekleyebilirsin.</p></div>
    </aside>
  </div>
  <div data-similar></div>`;

  // Bölümler
  const epsBox = view.querySelector('[data-eps]');
  const drawEps = (s) => {
    epsBox.innerHTML = seasons[s].map((e) => {
      const pr = prog && prog.episode === e.e && (prog.season || 1) === (e.s || 1) ? prog : null;
      return `<a class="episode" href="#/oynat/vod/${encodeURIComponent(it.id)}/${e.e}${e.s && e.s !== 1 ? '/' + e.s : ''}">
        <div class="num">${e.e}</div>
        <div class="still"><img src="${esc(it.poster)}" alt="" loading="lazy" referrerpolicy="no-referrer" style="object-fit:cover;filter:brightness(.7)"><div class="playov">${icon('play')}</div>${pr?.d ? `<div class="progress"><i style="width:${Math.min(100, (pr.t / pr.d) * 100)}%"></i></div>` : ''}</div>
        <div><h4>${e.e}. ${esc(e.t)}</h4><p>${esc(it.title)}</p></div><div class="rt">${e.r ? fmtDur(e.r) : ''}</div></a>`;
    }).join('');
  };
  if (epsBox) { drawEps(sKeys[0]); view.querySelector('[data-season]')?.addEventListener('change', (e) => drawEps(+e.target.value)); }

  // Benzerleri (aynı ana tür, tekrar yok)
  const sim = byGenre(lib, it.g[0]).filter((x) => x.key !== it.key).slice(0, 20);
  if (sim.length) view.querySelector('[data-similar]').appendChild(rowEl({ title: 'Benzer İçerikler', items: sim }));

  const toggle = (sel, kind, on, off, m1, m2) => view.querySelector(sel).addEventListener('click', (e) => {
    if (!requireLogin()) return;
    const r = store.toggle(kind, it); e.currentTarget.classList.toggle('on', r); e.currentTarget.innerHTML = icon(r ? on : off); toast(r ? m1 : m2, 'ok');
  });
  toggle('[data-list]', 'watchlist', 'check', 'plus', 'İzleme listene eklendi', 'İzleme listenden çıkarıldı');
  toggle('[data-fav]', 'favorites', 'heartFill', 'heart', 'Favorilere eklendi', 'Favorilerden çıkarıldı');
  view.querySelector('[data-share]').onclick = () => shareTitle(it.title);
  lazy(view);
}

function langLabel(l) {
  if (!l) return 'Orijinal dil';
  const m = { eng: 'İngilizce', english: 'İngilizce', en: 'İngilizce', fre: 'Fransızca', french: 'Fransızca', spa: 'İspanyolca', ger: 'Almanca', jpn: 'Japonca', ita: 'İtalyanca', rus: 'Rusça' };
  return m[String(l).toLowerCase()] || l;
}
