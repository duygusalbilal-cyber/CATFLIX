// TMDB keşif bölümleri (anahtar tanımlı değilken)
import { emptyState } from '../ui/components.js';
export function render(view) {
  view.innerHTML = `<div class="page" style="padding-top:110px">${emptyState('film', 'Bu bölüm şu anda kapalı', 'Keşfet ve vizyon takvimi bilgi servisine bağlı. İzlenebilir tüm içerikler Filmler, Diziler, Türk Yapımları ve Canlı TV bölümlerinde.', '<div class="filters" style="justify-content:center;margin-top:14px"><a class="btn btn-red btn-sm" href="#/filmler">Filmler</a><a class="btn btn-outline btn-sm" href="#/ucretsiz">Türk Yapımları</a><a class="btn btn-outline btn-sm" href="#/canli-tv">Canlı TV</a></div>')}</div>`;
}
