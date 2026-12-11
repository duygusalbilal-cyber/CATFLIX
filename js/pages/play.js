// Oynatma sayfası: #/oynat/vod/:id[/:bolum[/:sezon]], #/oynat/media/:id, #/oynat/live/:id
import { store } from '../core/store.js';
import { library, markBad, loadData } from '../core/library.js';
import { openPlayer } from '../player/player.js';
import { emptyState } from '../ui/components.js';

export async function render(view, { kind, id, ep, season }) {
  view.innerHTML = '<div style="height:100vh;background:#000"></div>';
  const lib = await library();
  let leaving = false, player;
  const back = () => { if (!leaving) { if (history.length > 1) history.back(); else location.hash = '#/'; } };
  const notFound = (t) => { view.innerHTML = `<div class="page" style="padding-top:110px">${emptyState('film', t, 'İçerik kaldırılmış ya da artık erişilemiyor olabilir.', '<a class="btn btn-outline btn-sm" href="#/" style="margin-top:12px">Ana sayfa</a>')}</div>`; };

  if (store.profile?.kids) return notFound('Bu içerik çocuk profilinde kullanılamıyor');

  if (kind === 'live') {
    const ch = lib.live.find((c) => c.id === id);
    if (!ch) return notFound('Kanal bulunamadı');
    const { playLiveChannel } = await import('./live.js');
    player = await playLiveChannel(lib.live, lib.live.indexOf(ch), { onClose: back });
    return () => { leaving = true; player?.close(); };
  }

  if (kind === 'media') {
    const it = lib.byKey.get(`med_${id}`);
    if (!it) return notFound('İçerik bulunamadı');
    if (store.profile) store.addHistory(it);
    const prog = store.getProgress(it.key);
    player = openPlayer({ src: { url: it.url, format: 'auto', cors: true }, title: it.title, subtitle: `${it.license || 'Açık lisans'}${it.overview ? ' · ' + it.overview : ''}`, live: false,
      prefs: store.profile?.prefs || {}, startAt: prog && prog.d && prog.t / prog.d < 0.95 ? prog.t : 0,
      onProgress: (t, d) => store.profile && store.setProgress(it.key, { t, d }), onBadSource: () => markBad(it.key), onClose: back });
    return () => { leaving = true; player.close(); };
  }

  // Kamu malı film / dizi
  const it = lib.byKey.get(`vod_${id}`);
  if (!it) return notFound('İçerik bulunamadı');
  const eps = it.eps || null;
  const prog = store.getProgress(it.key);
  let e = null;
  if (eps) {
    const n = ep ? +ep : prog?.episode || eps[0].e;
    const s = season ? +season : prog?.season || eps[0].s || 1;
    e = eps.find((x) => x.e === n && (x.s || 1) === s) || eps[0];
  }
  const idx = eps ? eps.indexOf(e) : -1;
  const next = eps && eps[idx + 1];
  const url = e ? e.u : it.url;
  if (store.profile) store.addHistory(it, e ? { season: e.s || 1, episode: e.e } : {});
  const startAt = prog && prog.d && prog.t / prog.d < 0.95 && (!e || (prog.episode === e.e && (prog.season || 1) === (e.s || 1))) ? prog.t : 0;
  player = openPlayer({
    src: { url, format: 'auto', cors: true, short: it.short }, title: it.title,
    subtitle: e ? `${eps.length > 1 ? `${e.e}. Bölüm · ` : ''}${e.t}` : `${it.year || ''}${it.license ? ' · ' + it.license : ''}`,
    live: false, prefs: store.profile?.prefs || {}, startAt,
    episodes: eps && eps.length > 1 ? eps.map((x) => ({ season: x.s || 1, episode: x.e, title: x.t, available: true })) : [],
    current: e ? { season: e.s || 1, episode: e.e } : null,
    onEpisode: (s, n) => { leaving = true; player.close(); location.replace(`#/oynat/vod/${encodeURIComponent(it.id)}/${n}${s !== 1 ? '/' + s : ''}`); },
    onNext: next ? () => { leaving = true; player.close(); location.replace(`#/oynat/vod/${encodeURIComponent(it.id)}/${next.e}${(next.s || 1) !== 1 ? '/' + next.s : ''}`); } : null,
    nextLabel: next ? `${next.e}. Bölüm · ${next.t}` : '',
    onProgress: (t, d) => store.profile && store.setProgress(it.key, { t, d, ...(e ? { season: e.s || 1, episode: e.e } : {}) }),
    onBadSource: () => { if (!eps) markBad(it.key); },
    onClose: back,
  });
  return () => { leaving = true; player.close(); };
}
