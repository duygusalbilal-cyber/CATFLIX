import { emptyState } from '../ui/components.js';
export function render(view) {
  view.innerHTML = `<div class="page" style="padding-top:120px">${emptyState('film', 'Sayfa bulunamadı', 'Aradığın sayfa taşınmış veya hiç var olmamış olabilir.', '<a class="btn btn-red btn-sm" href="#/" style="margin-top:12px">Ana sayfaya dön</a>')}</div>`;
}
