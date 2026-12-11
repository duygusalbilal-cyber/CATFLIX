// İzleme sayfası: lisanslı kaynak, bölüm geçişi, kaldığın yerden devam, kendi videonu oynat
import { store } from '../core/store.js';
import { details, season as loadSeason, norm, hasKey } from '../core/tmdb.js';
import { sourceFor } from '../core/catalog.js';
import { openPlayer, srtToVtt } from '../player/player.js';
import { esc, icon, toast } from '../core/utils.js';
import { emptyState } from '../ui/components.js';

export async function render(view, params) {
  if (store.profile?.kids && (params.type === 'local' || !store.catalogEntry(params.type + '_' + params.id)?.kidsSafe)) {
    view.innerHTML = '<div class="page"><p>Bu içerik çocuk profilinde kullanılamıyor.</p><a href="#/cizgi-film">Çizgi filmlere dön</a></div>';
    return;
  }
  if (params.type === 'local') return localPicker(view);
  const { type, id } = params;
  const key = `${type}_${id}`;
  const entry = store.catalogEntry(key);
  let item, d = null;
  if (type === 'custom') {
    if (!entry) return notAvailable(view, 'İçerik bulunamadı');
    item = { ...entry };
  } else {
    if (!hasKey()) { location.hash = '#/'; return; }
    d = await details(type, id);
    item = norm(d, type);
  }
  const kind = type === 'custom' ? entry.kind || 'movie' : type;
  let season = params.season, episode = params.episode;
  const src = sourceFor(entry, season, episode);
  const back = `#/${type === 'tv' ? 'dizi' : type === 'custom' ? 'icerik' : 'film'}/${id}`;
  if (!src) return notAvailable(view, item.title, back);

  // Bölüm listesi
  let episodes = [];
  if (kind === 'tv' && season) {
    if (d) {
      const s = await loadSeason(id, season).catch(() => null);
      episodes = (s?.episodes || []).map((e) => ({ season, episode: e.episode_number, title: e.name, available: !!sourceFor(entry, season, e.episode_number) }));
    } else {
      episodes = (entry.seasons?.find((s) => +s.n === +season)?.episodes || []).map((e) => ({ season, episode: +e.n, title: e.title, available: !!e.url })).sort((a, b) => a.episode - b.episode);
    }
  }
  const findNext = () => {
    const i = episodes.findIndex((e) => e.episode === episode);
    const n = episodes.slice(i + 1).find((e) => e.available);
    if (n) return n;
    // sonraki sezonun ilk bölümü
    const ns = sourceFor(entry, season + 1, 1);
    return ns ? { season: season + 1, episode: 1, title: `${season + 1}. Sezon 1. Bölüm` } : null;
  };
  const next = kind === 'tv' ? findNext() : null;
  const prog = store.getProgress(key);
  const startAt = prog && (kind !== 'tv' || (prog.season === season && prog.episode === episode)) && prog.d && prog.t / prog.d < 0.95 ? prog.t : 0;
  const epTitle = episodes.find((e) => e.episode === episode)?.title;

  view.innerHTML = '<div style="height:100vh;background:#000"></div>';
  if (store.profile) store.addHistory(item, kind === 'tv' ? { season, episode } : {});
  let leaving = false;
  const player = openPlayer({
    src, title: item.title,
    subtitle: kind === 'tv' ? `${season}. Sezon ${episode}. Bölüm${epTitle ? ' · ' + epTitle : ''}` : '',
    startAt, prefs: store.profile?.prefs || {},
    episodes, current: { season, episode },
    onEpisode: (s, e) => { leaving = true; player.close(); location.replace(`#/izle/${type}/${id}/${s}/${e}`); },
    onNext: next ? () => { leaving = true; player.close(); location.replace(`#/izle/${type}/${id}/${next.season}/${next.episode}`); } : null,
    nextLabel: next ? `${next.season}. Sezon ${next.episode}. Bölüm${next.title ? ' · ' + next.title : ''}` : '',
    onProgress: (t, dur) => { if (store.profile) store.setProgress(key, { t, d: dur, ...(kind === 'tv' ? { season, episode } : {}) }); },
    onClose: () => { if (!leaving) { if (history.length > 1) history.back(); else location.hash = back; } },
  });
  return () => { leaving = true; player.close(); };
}

function notAvailable(view, title, back = '#/') {
  view.innerHTML = `<div class="page" style="padding-top:100px">${emptyState('film', 'Bu içerik için yayın kaynağı yok', `"${title}" için CATFLIX'te lisanslı bir video kaynağı tanımlanmamış. Fragmanı detay sayfasından izleyebilir veya kendi videonu oynatabilirsin.`,
    `<div class="filters" style="justify-content:center;margin-top:14px"><a class="btn btn-outline btn-sm" href="${back}">Detaylara dön</a><a class="btn btn-red btn-sm" href="#/izle/yerel">${icon('upload')} Kendi videonu oynat</a></div>`)}</div>`;
}

// Kullanıcının kendi videosunu (cihazdan veya yetkili bağlantıdan) oynatma
function localPicker(view) {
  view.innerHTML = `<div class="page"><div class="setup">
    <h1 class="page-title">Kendi Videonu Oynat</h1>
    <p class="page-sub">Cihazındaki bir video dosyasını veya izleme hakkına sahip olduğun bir yayın bağlantısını CATFLIX oynatıcısıyla aç. Dosyalar hiçbir sunucuya yüklenmez.</p>
    <div class="info-card">
      <h3>${icon('folder')} Cihazdan dosya</h3>
      <div class="field"><label>Video dosyası (MP4, WebM, MOV…)</label><input class="input" type="file" accept="video/*,.mkv" data-file></div>
      <div class="field"><label>Altyazı dosyası (isteğe bağlı, .srt veya .vtt)</label><input class="input" type="file" accept=".srt,.vtt,text/vtt" data-subfile></div>
      <button class="btn btn-red" data-play-file>${icon('play')} Oynat</button>
    </div>
    <div class="info-card">
      <h3>${icon('link')} Bağlantıdan oynat</h3>
      <div class="field"><label>Video veya HLS (.m3u8) adresi</label><input class="input" type="url" placeholder="https://…/video.m3u8" data-url></div>
      <div class="field"><label>Altyazı adresi (isteğe bağlı)</label><input class="input" type="url" placeholder="https://…/altyazi.vtt" data-suburl></div>
      <button class="btn btn-outline" data-play-url>${icon('play')} Oynat</button>
      <p class="note">Yalnızca izleme hakkına sahip olduğun içerikleri oynat. Bağlantının tarayıcıdan erişime (CORS) izin vermesi ve https olması gerekir.</p>
    </div>
  </div></div>`;
  view.querySelector('[data-play-file]').onclick = async () => {
    const f = view.querySelector('[data-file]').files[0];
    if (!f) return toast('Bir video dosyası seçin', 'err');
    const sf = view.querySelector('[data-subfile]').files[0];
    const subs = [];
    if (sf) { const t = await sf.text(); subs.push({ lang: 'tr', label: 'Altyazı (' + sf.name + ')', blob: URL.createObjectURL(new Blob([/^WEBVTT/.test(t) ? t : srtToVtt(t)], { type: 'text/vtt' })) }); }
    const url = URL.createObjectURL(f);
    openPlayer({ src: { url, format: 'mp4', subtitles: subs }, title: f.name.replace(/\.[^.]+$/, ''), subtitle: 'Cihazından', prefs: store.profile?.prefs || {}, onClose: () => URL.revokeObjectURL(url) });
  };
  view.querySelector('[data-play-url]').onclick = () => {
    const url = view.querySelector('[data-url]').value.trim();
    if (!/^https?:\/\//.test(url)) return toast('Geçerli bir adres girin', 'err');
    const su = view.querySelector('[data-suburl]').value.trim();
    openPlayer({ src: { url, format: 'auto', subtitles: su ? [{ lang: 'tr', label: 'Altyazı', url: su }] : [] }, title: decodeURIComponent(url.split('/').pop().split('?')[0]) || 'Video', subtitle: 'Bağlantıdan', prefs: store.profile?.prefs || {} });
  };
}
