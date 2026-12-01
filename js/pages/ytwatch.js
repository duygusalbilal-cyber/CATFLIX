// Ücretsiz içerik izleme sayfası (#/yt/:koleksiyon/:video)
import { store } from '../core/store.js';
import { collectionById, collectionItems, videoTitle, cleanTitle, thumb } from '../core/yt.js';
import { listIdFor, excludeRe } from '../data/free-catalog.js';
import { openYouTube } from '../player/ytplayer.js';
import { emptyState } from '../ui/components.js';

export async function render(view, { col: colId, vid }) {
  const col = collectionById(colId);
  if (!col) { view.innerHTML = `<div class="page" style="padding-top:100px">${emptyState('film', 'İçerik bulunamadı', 'Bu koleksiyon kaldırılmış olabilir.')}</div>`; return; }
  view.innerHTML = '<div style="height:100vh;background:#000"></div>';
  const listMode = vid === 'liste';
  let queue = [];
  if (!listMode) {
    const items = await collectionItems(col, 200).catch(() => []);
    queue = items.map((x) => ({ id: x.id, title: x.title !== col.name ? x.title : '' }));
    if (!queue.some((q) => q.id === vid)) queue.unshift({ id: vid, title: '' });
    // eksik başlıkları arka planda doldur
    const bad = (t) => t === null || (t && ((col.include && !col.include.test(t)) || excludeRe(col).test(t)));
    (async () => {
      for (const q of [...queue].slice(0, 120)) {
        const t = await videoTitle(q.id).catch(() => '');
        if (bad(t) && q.id !== vid) queue.splice(queue.indexOf(q), 1);
        else if (t) q.title = cleanTitle(t, col);
      }
    })();
  }
  const remember = (id) => {
    if (!store.profile) return;
    const q = queue.find((x) => x.id === id);
    store.addHistory({ key: `yt_${id}`, id, type: 'yt', col: col.id, title: q?.title || col.name, backdrop: thumb(id), poster: null, genres: [] });
  };
  if (!listMode) remember(vid);
  const prog = store.getProgress(`yt_${vid}`);
  let leaving = false;
  const p = openYouTube({
    id: listMode ? undefined : vid, list: listMode ? listIdFor(col) : undefined,
    title: queue.find((q) => q.id === vid)?.title || col.name, channel: col.name, queue,
    startAt: prog && prog.d && prog.t / prog.d < 0.95 ? prog.t : 0,
    onProgress: (t, d, id) => store.profile && store.setProgress(`yt_${id}`, { t, d }),
    onChange: (id) => { remember(id); history.replaceState(null, '', `#/yt/${col.id}/${id}`); },
    onClose: () => { if (!leaving) { if (history.length > 1) history.back(); else location.hash = '#/ucretsiz'; } },
  });
  return () => { leaving = true; p.close(); };
}
