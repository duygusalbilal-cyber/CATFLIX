// Ücretsiz İzle — API gerektirmeyen kategoriler (resmî YouTube kanallarından tam filmler, diziler, çizgi filmler, belgeseller)
import { store } from '../core/store.js';
import { collections, categories, collectionItems, hydrateTitles, thumb } from '../core/yt.js';
import { listIdFor } from '../data/free-catalog.js';
import { esc, icon, html, lazy } from '../core/utils.js';
import { rowEl, bindCards, gridHTML, isKids, emptyState } from '../ui/components.js';

export const freeHref = (cat) => `#/ucretsiz${cat ? '/' + cat : ''}`;

// Ana sayfaya ve bu sayfaya kategori satırlarını ekler
export function appendFreeRows(container, { kidsOnly = false, title = true } = {}) {
  const cols = collections().filter((c) => !kidsOnly || c.kids);
  for (const cat of categories()) {
    const cc = cols.filter((c) => c.cat === cat.key);
    if (!cc.length) continue;
    container.appendChild(rowEl({
      title: `${cat.label}`, more: freeHref(cat.key), wide: true, tag: title ? 'ÜCRETSİZ' : '',
      loader: async () => {
        const lists = await Promise.all(cc.map((c) => collectionItems(c, 30).catch(() => [])));
        const mixed = [];
        for (let i = 0; i < 30; i++) lists.forEach((l) => l[i] && mixed.push(l[i]));
        if (!mixed.length) return fallbackItems(cc);
        return mixed;
      },
      onItems: (_, track) => hydrateTitles(track || container),
    }));
  }
}

// IFrame API listesi alınamazsa: kanalın tamamını oynatan koleksiyon kartları
function fallbackItems(cc) {
  return cc.map((c) => ({ key: `ytl_${c.id}`, id: c.id, type: 'ytlist', col: c.id, title: `${c.name} — Tüm videolar`, backdrop: null, overview: c.desc, badge: 'Kanal', genres: [] }));
}

export async function render(view, { cat }) {
  bindCards(view);
  const kids = isKids();
  const cats = categories();
  const cur = cats.find((c) => c.key === cat);
  view.innerHTML = `<div class="page" style="padding-bottom:0">
    <h1 class="page-title">${cur ? esc(cur.label) : 'Ücretsiz İzle'}</h1>
    <p class="page-sub">${cur ? 'Hak sahiplerinin resmî kanallarından, CATFLIX içinde ücretsiz ve yasal olarak izle.' : 'Yeşilçam klasikleri, Türk dizileri, çizgi filmler ve belgeseller — hepsi resmî kanallardan, Türkçe ve ücretsiz.'}</p>
    <div class="chips-scroll" style="margin-bottom:8px">
      <a class="chip ${!cur ? 'active' : ''}" href="${freeHref()}">Tümü</a>
      ${cats.filter((c) => collections().some((x) => x.cat === c.key && (!kids || x.kids))).map((c) => `<a class="chip ${cur?.key === c.key ? 'active' : ''}" href="${freeHref(c.key)}">${c.icon || ''} ${esc(c.label)}</a>`).join('')}
    </div></div><div data-body></div>`;
  const body = view.querySelector('[data-body]');
  if (!cur) {
    if (location.hash === '' || location.hash === '#/' || location.hash === '#') {
      // Ana sayfa olarak açıldığında sinematik karşılama
      view.querySelector('.page').remove();
      const hero = html(`<section class="hero free-hero"><div class="hero-stage"><div class="hero-slide active">
        <img class="hero-bg" alt="" data-hbg><img class="hero-poster" alt="" data-hpo>
        <div class="hero-content"><div class="hero-kicker">Ücretsiz · Yasal · Türkçe</div>
        <h1 class="hero-title" style="font-family:var(--brand);font-weight:900;font-size:clamp(34px,5vw,72px);line-height:1.02">Yeşilçam'dan Çizgi Filme<br>Hepsi CATFLIX'te</h1>
        <p class="hero-overview">Restore edilmiş Yeşilçam klasikleri, unutulmaz Türk dizileri, çocuklar için çizgi filmler ve belgeseller. Hak sahiplerinin resmî kanallarından, reklamsız arayüzde.</p>
        <div class="hero-actions"><a class="btn btn-red" href="#/ucretsiz/yesilcam-komedi">${icon('play')} Yeşilçam İzle</a><a class="btn btn-ghost" href="#/ucretsiz/cizgi">Çizgi Filmler</a></div>
        </div></div></div></section>`);
      view.prepend(hero);
      const chips = html(`<div class="chips-scroll" style="padding:0 var(--pad);margin:6px 0 4px">${cats.filter((c) => collections().some((x) => x.cat === c.key && (!kids || x.kids))).map((c) => `<a class="chip" href="${freeHref(c.key)}">${c.icon || ''} ${esc(c.label)}</a>`).join('')}</div>`);
      hero.after(chips);
      const first = collections().find((c) => (!kids || c.kids));
      if (first) collectionItems(first, 12).then((it) => {
        const pick = it[Math.floor(Math.random() * Math.min(it.length, 8))];
        if (!pick) return;
        const im = hero.querySelector('[data-hbg]'); im.src = thumb(pick.id, 'maxresdefault'); im.onerror = () => { im.src = thumb(pick.id, 'hqdefault'); };
        hero.querySelector('[data-hpo]').src = thumb(pick.id, 'hqdefault');
      }).catch(() => {});
    }
    const rows = html('<div class="rows no-hero" style="padding-top:10px"></div>');
    if (!view.querySelector('.page')) rows.style.paddingTop = '0';
    body.appendChild(rows);
    appendFreeRows(rows, { kidsOnly: kids, title: false });
    rows.insertAdjacentHTML('beforeend', sourcesNote());
    return;
  }
  // Kategori sayfası: kanal bazında ızgaralar
  const cc = collections().filter((c) => c.cat === cur.key && (!kids || c.kids));
  if (!cc.length) { body.innerHTML = `<div class="page">${emptyState('film', 'Bu kategoride içerik yok', 'Başka bir kategori seçebilirsin.')}</div>`; return; }
  const wrap = html('<div class="page" style="padding-top:0"></div>');
  body.appendChild(wrap);
  for (const c of cc) {
    const sec = html(`<section style="margin-bottom:34px"><div class="row-head" style="padding:0"><h2 class="row-title">${esc(c.name)} <span class="pill tag">Resmî kanal</span></h2>
      <button class="row-more" data-all>${icon('play').replace('<svg', '<svg style="width:14px;height:14px"')} Hepsini sırayla oynat</button></div>
      <p class="note" style="margin:6px 0 14px">${esc(c.desc || '')}</p><div class="grid wide" data-g>${'<div class="card wide sk"><div class="poster-wrap"></div></div>'.repeat(6)}</div>
      <div style="text-align:center;margin-top:16px" data-more></div></section>`);
    wrap.appendChild(sec);
    sec.querySelector('[data-all]').onclick = () => { location.hash = `#/yt/${c.id}/liste`; };
    let shown = 24;
    const draw = (items) => {
      const g = sec.querySelector('[data-g]');
      if (!items.length) { g.innerHTML = `<div class="empty" style="grid-column:1/-1">Video listesi alınamadı. <a class="link" href="#/yt/${esc(c.id)}/liste">Kanalı oynatıcıda aç</a></div>`; return; }
      g.innerHTML = gridHTML(items.slice(0, shown), { wide: true });
      lazy(g); hydrateTitles(g);
      const m = sec.querySelector('[data-more]');
      m.innerHTML = items.length > shown ? '<button class="btn btn-outline btn-sm">Daha fazla göster</button>' : '';
      m.querySelector('button')?.addEventListener('click', () => { shown += 24; draw(items); });
    };
    collectionItems(c, 200).then(draw).catch(() => draw([]));
  }
  wrap.insertAdjacentHTML('beforeend', sourcesNote());
}

function sourcesNote() {
  return `<p class="note" style="padding:0 var(--pad);margin:10px 0 30px;max-width:900px">Bu bölümdeki tüm videolar, hak sahiplerinin resmî YouTube kanallarından YouTube'un resmî oynatıcısıyla gösterilir. CATFLIX bu içerikleri barındırmaz veya kopyalamaz. Bir video hak sahibi tarafından kaldırılırsa listeden otomatik olarak düşer.</p>`;
}
