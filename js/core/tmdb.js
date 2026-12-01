// CATFLIX — TMDB API istemcisi (bilgi ve görseller)
// TMDB yalnızca film/dizi bilgisi ve görsel sağlar; video yayın hakkı vermez.
import { settings } from './config.js';

const API = 'https://api.themoviedb.org/3';
const IMG = 'https://image.tmdb.org/t/p/';
const mem = new Map();
const TTL = 1000 * 60 * 60 * 6; // 6 saat
const SS_PREFIX = 'tmdb:';

export const hasKey = () => !!settings.tmdbKey;

export const img = (path, size = 'w342') => (path ? (/^(https?:|data:)/.test(path) ? path : IMG + size + path) : '');
export const poster = (p, s = 'w342') => img(p, s);
export const backdrop = (p, s = 'w1280') => img(p, s);
export const profileImg = (p, s = 'w185') => img(p, s);
export const logoImg = (p, s = 'w500') => img(p, s);

export class TmdbError extends Error {}

export async function tmdb(path, params = {}, { ttl = TTL, lang = 'tr-TR' } = {}) {
  const key = settings.tmdbKey;
  if (!key) throw new TmdbError('NO_KEY');
  const q = new URLSearchParams({ language: lang, ...params });
  const isBearer = key.length > 60; // v4 okuma erişim jetonu
  if (!isBearer) q.set('api_key', key);
  const url = `${API}${path}?${q}`;
  const ck = url.replace(/api_key=[^&]+&?/, '');
  const now = Date.now();
  const m = mem.get(ck);
  if (m && now - m.t < ttl) return m.p;
  try {
    const s = sessionStorage.getItem(SS_PREFIX + ck);
    if (s) {
      const o = JSON.parse(s);
      if (now - o.t < ttl) { const p = Promise.resolve(o.d); mem.set(ck, { t: o.t, p }); return p; }
    }
  } catch {}
  const p = fetch(url, isBearer ? { headers: { Authorization: `Bearer ${key}` } } : undefined).then(async (r) => {
    if (r.status === 401) throw new TmdbError('BAD_KEY');
    if (!r.ok) throw new TmdbError(`HTTP_${r.status}`);
    const d = await r.json();
    try { sessionStorage.setItem(SS_PREFIX + ck, JSON.stringify({ t: now, d })); } catch {}
    return d;
  });
  mem.set(ck, { t: now, p });
  p.catch(() => mem.delete(ck));
  return p;
}

export async function validateKey(key) {
  const isBearer = key.length > 60;
  const url = `${API}/configuration${isBearer ? '' : `?api_key=${encodeURIComponent(key)}`}`;
  const r = await fetch(url, isBearer ? { headers: { Authorization: `Bearer ${key}` } } : undefined);
  return r.ok;
}

// Liste uç noktalarından gelen öğeleri ortak biçime getirir
export function norm(it, forcedType) {
  const type = forcedType || it.media_type || (it.first_air_date !== undefined || it.name !== undefined && it.title === undefined ? 'tv' : 'movie');
  return {
    key: `${type}_${it.id}`,
    id: it.id,
    type,
    title: it.title || it.name || '',
    original: it.original_title || it.original_name || '',
    poster: it.poster_path,
    backdrop: it.backdrop_path,
    date: it.release_date || it.first_air_date || '',
    vote: it.vote_average || 0,
    votes: it.vote_count || 0,
    genres: it.genre_ids || (it.genres || []).map((g) => g.id),
    overview: it.overview || '',
    lang: it.original_language,
    countries: it.origin_country || [],
    popularity: it.popularity || 0,
    adult: !!it.adult,
  };
}

export async function list(path, params = {}, type) {
  const d = await tmdb(path, { page: 1, include_adult: false, ...params });
  return {
    items: (d.results || []).filter((x) => x.media_type !== 'person').map((x) => norm(x, type || (x.media_type ? undefined : guessType(path)))),
    page: d.page, totalPages: d.total_pages, total: d.total_results,
  };
}
function guessType(path) {
  if (path.includes('/tv')) return 'tv';
  if (path.includes('/movie')) return 'movie';
  return undefined;
}

export const details = (type, id) => tmdb(`/${type}/${id}`, {
  append_to_response: type === 'movie'
    ? 'credits,videos,images,release_dates,external_ids,recommendations,similar,watch/providers,keywords'
    : 'aggregate_credits,credits,videos,images,content_ratings,external_ids,recommendations,similar,watch/providers,keywords',
  include_image_language: 'tr,en,null',
  include_video_language: 'tr,en',
});

export const season = (id, n) => tmdb(`/tv/${id}/season/${n}`);
export const person = (id) => tmdb(`/person/${id}`, { append_to_response: 'combined_credits,images,external_ids' });

// Fragmanlar: Türkçe ve orijinal dildeki resmi YouTube videoları
export async function videos(type, id) {
  const [tr, en] = await Promise.all([
    tmdb(`/${type}/${id}/videos`, {}, { lang: 'tr-TR' }).catch(() => ({ results: [] })),
    tmdb(`/${type}/${id}/videos`, {}, { lang: 'en-US' }).catch(() => ({ results: [] })),
  ]);
  const seen = new Set();
  const all = [...(tr.results || []), ...(en.results || [])].filter((v) => v.site === 'YouTube' && !seen.has(v.key) && seen.add(v.key));
  return all.map((v) => ({
    key: v.key, name: v.name, type: v.type, official: v.official, lang: v.iso_639_1, published: v.published_at,
    dub: v.iso_639_1 === 'tr' && /dubla[jy]|türkçe dublaj/i.test(v.name),
    subbed: v.iso_639_1 === 'tr' && /altyaz/i.test(v.name),
  })).sort((a, b) => score(b) - score(a));
  function score(v) {
    return (v.type === 'Trailer' ? 10 : v.type === 'Teaser' ? 6 : 0) + (v.official ? 3 : 0) + (v.lang === 'tr' ? 1 : 0);
  }
}

let genreCache;
export async function genres() {
  if (genreCache) return genreCache;
  const [m, t] = await Promise.all([tmdb('/genre/movie/list'), tmdb('/genre/tv/list')]);
  const map = new Map();
  for (const g of [...m.genres, ...t.genres]) map.set(g.id, g.name);
  genreCache = { movie: m.genres, tv: t.genres, map };
  return genreCache;
}
export function genreNames(ids = [], max = 3) {
  if (!genreCache) return [];
  return ids.map((id) => genreCache.map.get(id)).filter(Boolean).slice(0, max);
}

// Sertifika / yaş sınırı yardımcıları (TR öncelikli, yoksa US)
export function certification(d, type) {
  if (type === 'movie') {
    const rs = d.release_dates?.results || [];
    const pick = (c) => rs.find((r) => r.iso_3166_1 === c)?.release_dates?.find((x) => x.certification)?.certification;
    return { tr: pick('TR') || '', us: pick('US') || '' };
  }
  const rs = d.content_ratings?.results || [];
  const pick = (c) => rs.find((r) => r.iso_3166_1 === c)?.rating;
  return { tr: pick('TR') || '', us: pick('US') || '' };
}
// Sertifikayı yaklaşık bir minimum yaşa çevirir
export function certAge(c) {
  const { tr, us } = c;
  const t = (tr || '').toUpperCase();
  const m = t.match(/(\d+)/);
  if (m) return Number(m[1]);
  if (/GENEL/.test(t)) return 0;
  const U = { G: 0, 'TV-Y': 0, 'TV-G': 0, 'TV-Y7': 7, PG: 7, 'TV-PG': 7, 'PG-13': 13, 'TV-14': 14, R: 17, 'TV-MA': 17, 'NC-17': 18 };
  return us in U ? U[us] : null;
}

// Türkiye için vizyon tarihi (yoksa genel)
export function trReleaseDate(d) {
  const rs = d.release_dates?.results || [];
  const tr = rs.find((r) => r.iso_3166_1 === 'TR')?.release_dates?.filter((x) => x.type === 3 || x.type === 2)?.[0];
  return tr ? tr.release_date.slice(0, 10) : d.release_date;
}
