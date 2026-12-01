// Yönetici kataloğu yardımcıları: yayın kaynağı, bölüm ve dil bilgileri
import { store } from './store.js';

// Bir başlık/bölüm için oynatılabilir kaynak döndürür (yoksa null)
export function sourceFor(entry, season, episode) {
  if (!entry) return null;
  if (season && episode) {
    const ep = entry.episodes?.[`${season}x${episode}`] || entry.seasons?.find((s) => +s.n === +season)?.episodes?.find((e) => +e.n === +episode);
    if (ep?.url) return { url: ep.url, subtitles: ep.subtitles?.length ? ep.subtitles : entry.stream?.subtitles || [], audio: ep.audio?.length ? ep.audio : entry.stream?.audio || [], format: ep.format || entry.stream?.format || 'auto' };
    return null;
  }
  if (entry.stream?.url) return { ...entry.stream };
  return null;
}

export function hasStream(entry) {
  if (!entry) return false;
  if (entry.stream?.url) return true;
  if (entry.episodes && Object.values(entry.episodes).some((e) => e?.url)) return true;
  return !!entry.seasons?.some((s) => s.episodes?.some((e) => e.url));
}

// İlk oynatılabilir bölüm
export function firstEpisode(entry) {
  if (!entry) return null;
  const keys = Object.keys(entry.episodes || {}).filter((k) => entry.episodes[k]?.url).map((k) => k.split('x').map(Number)).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (keys.length) return { season: keys[0][0], episode: keys[0][1] };
  for (const s of [...(entry.seasons || [])].sort((a, b) => a.n - b.n)) {
    const e = [...(s.episodes || [])].sort((a, b) => a.n - b.n).find((x) => x.url);
    if (e) return { season: +s.n, episode: +e.n };
  }
  return null;
}

// Gerçekte tanımlanmış ses/altyazı seçenekleri (uydurma bilgi yok)
export function languageInfo(entry) {
  const src = entry?.stream || {};
  const eps = [...Object.values(entry?.episodes || {}), ...(entry?.seasons || []).flatMap((s) => s.episodes || [])];
  const audio = new Set([...(src.audio || []), ...eps.flatMap((e) => e.audio || [])].map((a) => a.lang));
  const subs = new Set([...(src.subtitles || []), ...eps.flatMap((e) => e.subtitles || [])].map((s) => s.lang));
  return { audio, subs, any: hasStream(entry) };
}

export const entryFor = (key) => store.catalogEntry(key);
