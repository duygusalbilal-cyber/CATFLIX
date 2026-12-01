// Listem: izleme listesi, favoriler, izleme geçmişi, takip edilenler
import { store } from '../core/store.js';
import { esc, icon, lazy, timeAgo, confirmDialog, toast } from '../core/utils.js';
import { gridHTML, bindCards, emptyState } from '../ui/components.js';

const TABS = [['watchlist', 'İzleme Listem', 'bookmark'], ['favorites', 'Favorilerim', 'heart'], ['history', 'İzleme Geçmişi', 'clock'], ['follows', 'Bildirim Aldıklarım', 'bell']];

export async function render(view, _p, query) {
  if (!store.user) {
    view.innerHTML = `<div class="page">${emptyState('bookmark', 'Listeni oluştur', 'İzleme listesi, favoriler ve izleme geçmişi için giriş yap.', '<a class="btn btn-red" href="#/giris?r=%23%2Flistem" style="margin-top:12px">Giriş Yap</a>')}</div>`;
    return;
  }
  bindCards(view);
  let tab = query.sekme || 'watchlist';
  const draw = () => {
    const p = store.profile;
    const items = p[tab] || [];
    view.innerHTML = `<div class="page">
      <h1 class="page-title">Listem</h1><p class="page-sub">${esc(p.name)} profiline ait kayıtlar</p>
      <div class="tabs">${TABS.map(([k, l]) => `<button class="${k === tab ? 'active' : ''}" data-t="${k}">${l} <span class="note">(${(p[k] || []).length})</span></button>`).join('')}</div>
      ${tab === 'history' && items.length ? `<div class="filters"><button class="btn btn-danger btn-sm" data-clear>${icon('trash')} İzleme geçmişini temizle</button></div>` : ''}
      ${items.length ? `<div class="grid" data-grid>${gridHTML(items.map((x) => ({ ...x, progress: p.progress?.[x.key] ? { ...p.progress[x.key], label: tab === 'history' ? timeAgo(x.at) : '' } : tab === 'history' ? { label: timeAgo(x.at) } : null })))}</div>`
        : emptyState(TABS.find((t) => t[0] === tab)[2], 'Burada henüz bir şey yok', tab === 'follows' ? 'Dizilerin ve yakında çıkacak filmlerin detay sayfasındaki zil simgesiyle bildirim alabilirsin.' : tab === 'history' ? 'İzlediğin içerikler burada görünür.' : 'Kartlardaki + veya kalp simgesine dokunarak ekleyebilirsin.', '<a class="btn btn-outline btn-sm" href="#/" style="margin-top:12px">Keşfetmeye başla</a>')}
    </div>`;
    lazy(view);
    view.querySelectorAll('[data-t]').forEach((b) => (b.onclick = () => { tab = b.dataset.t; history.replaceState(null, '', `#/listem?sekme=${tab}`); draw(); }));
    view.querySelector('[data-clear]')?.addEventListener('click', async () => {
      if (await confirmDialog('İzleme geçmişini temizle', 'Bu profilin tüm izleme geçmişi ve kaldığın yer bilgileri silinecek.', 'Temizle')) { store.clearHistory(); toast('İzleme geçmişi temizlendi', 'ok'); draw(); }
    });
  };
  draw();
}
