// Türk Yapımları — Türk sineması, Yeşilçam ve yerli diziler
import { list, backdrop } from '../core/tmdb.js';
import { TURKISH_ORDER } from '../core/rows.js';
import { esc, icon, html, year } from '../core/utils.js';
import { rowFromKey, bindCards, titleHref } from '../ui/components.js';

export async function render(view) {
  bindCards(view);
  const head = html(`<section class="hero" style="height:min(70vh,640px);min-height:420px"><div class="hero-stage"></div></section>`);
  const rows = html(`<div class="rows"></div>`);
  view.append(head, rows);
  try {
    const r = await list('/discover/movie', { with_origin_country: 'TR', sort_by: 'popularity.desc', 'vote_count.gte': 30 }, 'movie');
    const s = r.items.find((x) => x.backdrop && x.overview) || r.items[0];
    if (s) {
      head.querySelector('.hero-stage').innerHTML = `<div class="hero-slide active">
        <img class="hero-bg" src="${backdrop(s.backdrop, 'original')}" alt=""><img class="hero-poster" src="${backdrop(s.backdrop, 'w1280')}" alt="" style="object-position:center">
        <div class="hero-content"><div class="hero-kicker">Türk Yapımları</div><h1 class="hero-title">Yerli Sinema ve Diziler</h1>
        <p class="hero-overview">Yeşilçam klasiklerinden yeni nesil Türk filmlerine, efsane dizilerden bugünün popüler yapımlarına. Şu an öne çıkan: <b>${esc(s.title)}</b> (${year(s.date)}).</p>
        <div class="hero-actions"><a class="btn btn-primary" href="${titleHref(s)}">${icon('info')} ${esc(s.title)}</a><a class="btn btn-ghost" href="#/kategori/yesilcam">Yeşilçam</a></div></div></div>`;
    }
  } catch { head.remove(); rows.classList.add('no-hero'); }
  TURKISH_ORDER.forEach((k) => rows.appendChild(rowFromKey(k)));
}
