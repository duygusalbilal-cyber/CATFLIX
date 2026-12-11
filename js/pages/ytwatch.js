// Resmî YouTube kanallarından içerik izleme (#/yt/:koleksiyon/:video)
import { store } from '../core/store.js';
import { library, markBad } from '../core/library.js';
import { openYouTube } from '../player/ytplayer.js';
import { emptyState } from '../ui/components.js';

export async function render(view, { col: colId, vid }) {
  const lib = await library();
  const col = lib.youtube[colId];
  if (!col || !col.items.length || (col.subtitles === 'tr' && (store.profile?.kids || (vid !== 'liste' && !col.items.some((item) => item.id === vid))))) { view.innerHTML = `<div class="page" style="padding-top:110px">${emptyState('film', 'İçerik bulunamadı', 'Bu koleksiyon güncelleniyor ya da kaldırılmış olabilir.', '<a class="btn btn-outline btn-sm" href="#/ucretsiz" style="margin-top:12px">Türk Yapımları</a>')}</div>`; return; }
  view.innerHTML = '<div style="height:100vh;background:#000"></div>';
  const first = vid === 'liste' ? col.items[0].id : vid;
  const queue = col.items.map((x) => ({ id: x.id, title: x.title }));
  if (!queue.some((q) => q.id === first)) queue.unshift({ id: first, title: '' });
  const remember = (id) => { const it = col.items.find((x) => x.id === id); if (it) store.addHistory(it); };
  remember(first);
  const prog = store.getProgress(`yt_${first}`);
  let leaving = false;
  const p = openYouTube({
    id: first, title: queue.find((q) => q.id === first)?.title || col.name, channel: col.name, queue, intro: true,
    captionsOn: col.subtitles === 'tr',
    startAt: prog && prog.d && prog.t / prog.d < 0.95 ? prog.t : 0,
    series: col.kind === 'dizi' || col.cat === 'cocuk',
    getStart: (id) => { const pr = store.getProgress(`yt_${id}`); return pr && pr.d && pr.t / pr.d < 0.95 ? pr.t : 0; },
    onProgress: (t, d, id) => store.setProgress(`yt_${id}`, { t, d }),
    onChange: (id) => { remember(id); history.replaceState(null, '', `#/yt/${colId}/${id}`); },
    onBad: (id) => markBad(`yt_${id}`),
    onClose: () => { if (!leaving) { if (history.length > 1) history.back(); else location.hash = '#/ucretsiz'; } },
  });
  return () => { leaving = true; p.close(); };
}
