// Çizgi Filmler: her çizgi dizi (Tom ve Jerry, Ben 10, Maşa ile Koca Ayı…) kendi satırında, tüm bölümleriyle
import { library, cartoonShows } from '../core/library.js';
import { html, esc } from '../core/utils.js';
import { rowEl, bindCards, emptyState } from '../ui/components.js';

export async function render(view) {
  bindCards(view);
  const page = html('<div class="page" style="padding-bottom:0"><h1 class="page-title">Çizgi Filmler</h1><p class="note" style="margin:-4px 0 6px">Resmî kanallardan, Türkçe bölümler. Yeni bölümler kendiliğinden eklenir.</p></div>');
  const rows = html('<div class="rows no-hero"></div>');
  view.append(page, rows);
  let lib;
  try { lib = await library(); } catch { lib = null; }
  const all = lib ? Object.values(lib.youtube).filter((c) => c.cat === 'cocuk').flatMap((c) => c.items) : [];
  // Önce Cartoon Network dizileri (Tom ve Jerry, Ben 10, Scooby Doo…), sonra diğer kanallar
  const shows = cartoonShows(all, 2).sort((a, b) => (b[1][0].col === 'cartoonnetworktr') - (a[1][0].col === 'cartoonnetworktr'));
  if (!shows.length) { rows.innerHTML = `<div class="page">${emptyState('kid', 'Çizgi filmler yüklenemedi', 'Sayfayı yenilemeyi dene.')}</div>`; return; }
  // Çizgi filmlerin sinema filmleri: Türkçe fragman ve nerede izleneceği (TMDB)
  import('./cinema.js').then(async (cx) => {
    const data = await cx.loadCinema();
    const list = (data?.sections?.cizgi_sinema || []).map((id) => data.films[id]).filter(Boolean);
    if (list.length < 3) return;
    const row = cx.cxRow('Sinema Filmleri · fragman ve nerede izlenir', list);
    row.addEventListener('click', (e) => { const a = e.target.closest('[data-cx]'); if (!a) return; const f = data.films[a.dataset.cx]; if (f) { e.preventDefault(); cx.openDetail(f); } });
    rows.prepend(row);
  }).catch(() => {});
  // Dizi seçici: dokununca o dizinin satırına gider
  const chips = html(`<div class="chips-scroll" style="margin:4px 0 0">${shows.map(([name], i) => `<button class="chip" data-go="${i}">${esc(name)}</button>`).join('')}</div>`);
  page.appendChild(chips);
  const els = shows.map(([name, list]) => rows.appendChild(rowEl({ title: `${name}`, note: `${list.length} bölüm`, items: list.slice(0, 150), wide: true })));
  chips.addEventListener('click', (e) => {
    const b = e.target.closest('[data-go]'); if (!b) return;
    const el = els[+b.dataset.go]; window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 70, behavior: 'smooth' });
  });
}
