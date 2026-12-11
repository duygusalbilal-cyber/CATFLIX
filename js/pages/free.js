// Türk Yapımları — hak sahiplerinin resmî YouTube kanallarından tam filmler, diziler, çizgi filmler, belgeseller
// Liste sunucu tarafında derlenir (süre, kanal adı ve abone sayısı doğrulamasıyla); tarayıcıda API anahtarı gerekmez.
import { library } from '../core/library.js';
import { esc, icon, html, lazy } from '../core/utils.js';
import { rowEl, bindCards, gridHTML, isKids, emptyState } from '../ui/components.js';

export const freeHref = (cat) => `#/ucretsiz${cat ? '/' + cat : ''}`;

export async function render(view, { cat }) {
  bindCards(view);
  const kids = isKids();
  const lib = await library();
  const cols = Object.entries(lib.youtube).filter(([, c]) => c.items.length && (!kids || c.kids));
  const cats = (lib.ytCats || []).filter((c) => cols.some(([, x]) => x.cat === c.key));
  const cur = cats.find((c) => c.key === cat);
  view.innerHTML = `<div class="page" style="padding-bottom:0">
    <h1 class="page-title">${cur ? esc(cur.label) : 'Türk Yapımları'}</h1>
    <p class="page-sub">Yapımcı ve yayıncıların resmî kanallarından ücretsiz filmler, diziler, çizgi filmler ve belgeseller. Türkçe ses ve altyazı seçenekleri koleksiyona göre değişir.</p>
    ${cats.length ? `<div class="chips-scroll" style="margin-bottom:8px"><a class="chip ${!cur ? 'active' : ''}" href="${freeHref()}">Tümü</a>${cats.map((c) => `<a class="chip ${cur?.key === c.key ? 'active' : ''}" href="${freeHref(c.key)}">${esc(c.label)}</a>`).join('')}</div>` : ''}
  </div><div data-body></div>`;
  const body = view.querySelector('[data-body]');
  if (!cols.length) {
    body.innerHTML = `<div class="page">${emptyState('film', 'Liste hazırlanıyor', 'Resmî kanalların video listesi sunucuda derleniyor (6 saatte bir güncellenir). Biraz sonra tekrar dene; bu sırada Filmler ve Canlı TV bölümleri kullanılabilir.', '<div class="filters" style="justify-content:center;margin-top:14px"><a class="btn btn-red btn-sm" href="#/filmler">Filmler</a><a class="btn btn-outline btn-sm" href="#/canli-tv">Canlı TV</a></div>')}</div>`;
    return;
  }
  if (!cur) {
    const rows = html('<div class="rows no-hero" style="padding-top:6px"></div>');
    body.appendChild(rows);
    const used = new Set();
    for (const c of cats) {
      const items = cols.filter(([, x]) => x.cat === c.key).flatMap(([, x]) => x.items).filter((x) => !used.has(x.key)).slice(0, 24);
      items.forEach((x) => used.add(x.key));
      if (items.length) rows.appendChild(rowEl({ title: c.label, items, wide: true, more: freeHref(c.key) }));
    }
    rows.insertAdjacentHTML('beforeend', note(lib));
    return;
  }
  const wrap = html('<div class="page" style="padding-top:0"></div>');
  body.appendChild(wrap);
  for (const [id, c] of cols.filter(([, x]) => x.cat === cur.key).sort((a, b) => (b[1].pop || 0) - (a[1].pop || 0))) {
    const sec = html(`<section style="margin-bottom:34px"><div class="row-head" style="padding:0"><h2 class="row-title">${esc(c.name)} <span class="pill tag">Resmî kanal</span></h2>
      <a class="row-more" href="#/yt/${esc(id)}/liste">${icon('play').replace('<svg', '<svg style="width:14px;height:14px"')} Sırayla oynat</a></div>
      <p class="note" style="margin:6px 0 14px">${esc(c.desc || '')} · ${c.items.length} video</p><div class="grid wide" data-g></div><div style="text-align:center;margin-top:16px" data-more></div></section>`);
    wrap.appendChild(sec);
    let shown = 24;
    const draw = () => {
      const g = sec.querySelector('[data-g]');
      g.innerHTML = gridHTML(c.items.slice(0, shown), { wide: true }); lazy(g);
      const m = sec.querySelector('[data-more]');
      m.innerHTML = c.items.length > shown ? '<button class="btn btn-outline btn-sm">Daha fazla göster</button>' : '';
      m.querySelector('button')?.addEventListener('click', () => { shown += 24; draw(); });
    };
    draw();
  }
  wrap.insertAdjacentHTML('beforeend', note(lib));
}

function note(lib) {
  return `<p class="note" style="padding:0 var(--pad);margin:10px 0 30px;max-width:900px">Bu bölümdeki videolar hak sahiplerinin resmî YouTube kanallarından YouTube'un resmî oynatıcısıyla gösterilir; CATFLIX içerikleri barındırmaz. Kısa klipler, fragmanlar ve hatalı yüklemeler süre kontrolüyle elenir.${lib.generated.yt ? ` Son güncelleme: ${new Date(lib.generated.yt).toLocaleString('tr')}.` : ''}</p>`;
}
