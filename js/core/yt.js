// YouTube yardımcıları — API anahtarı gerektirmez.
// Resmî IFrame API ile bir kanalın/oynatma listesinin video kimliklerini alır,
// başlıkları noembed.com (oEmbed) üzerinden çeker ve tarayıcıda önbelleğe alır.
import { FREE_COLLECTIONS, FREE_CATEGORIES, listIdFor, excludeRe } from '../data/free-catalog.js';
import { store } from './store.js';

let apiP;
export function loadYT() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  apiP ||= new Promise((res, rej) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev?.(); res(window.YT); };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { apiP = null; rej(new Error('YouTube oynatıcısı yüklenemedi')); };
    document.head.appendChild(s);
    setTimeout(() => rej(new Error('YouTube zaman aşımı')), 15000);
  });
  return apiP;
}

export const thumb = (id, q = 'hqdefault') => `https://i.ytimg.com/vi/${id}/${q}.jpg`;

// Tüm koleksiyonlar: yerleşik + yöneticinin eklediği
export function collections() {
  const extra = (store.config.freeCollections || []).map((c) => ({
    ...c, include: c.include ? new RegExp(c.include, 'i') : undefined, exclude: c.exclude ? new RegExp(c.exclude, 'i') : undefined, custom: true,
  }));
  const hidden = new Set(store.config.hiddenCollections || []);
  return [...FREE_COLLECTIONS, ...extra].filter((c) => !hidden.has(c.id));
}
export function categories() {
  const extraCats = (store.config.freeCategories || []);
  return [...FREE_CATEGORIES, ...extraCats];
}
export const collectionById = (id) => collections().find((c) => c.id === id);

// ---------- Önbellek ----------
const LS_LIST = 'catflix.yt.list.';
const LS_TITLES = 'catflix.yt.titles';
const LIST_TTL = 1000 * 60 * 60 * 12;
let titles;
const titleStore = () => (titles ||= (() => { try { return JSON.parse(localStorage.getItem(LS_TITLES)) || {}; } catch { return {}; } })());
const saveTitles = () => { try { const t = titleStore(); const k = Object.keys(t); if (k.length > 3000) k.slice(0, k.length - 3000).forEach((x) => delete t[x]); localStorage.setItem(LS_TITLES, JSON.stringify(t)); } catch {} };

// ---------- Oynatma listesinden video kimlikleri (tek gizli oynatıcı, sırayla) ----------
let hidden, queue = Promise.resolve();
function hiddenPlayer(YT) {
  if (hidden) return hidden;
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;width:2px;height:2px;left:-10px;top:-10px;opacity:0;pointer-events:none';
  host.setAttribute('aria-hidden', 'true');
  const el = document.createElement('div'); host.appendChild(el); document.body.appendChild(host);
  hidden = new Promise((res) => {
    const p = new YT.Player(el, { host: 'https://www.youtube-nocookie.com', width: 2, height: 2, playerVars: { autoplay: 0, controls: 0, mute: 1 }, events: { onReady: () => res(p) } });
  });
  return hidden;
}

export function playlistIds(listId) {
  const cacheKey = LS_LIST + listId;
  try {
    const c = JSON.parse(localStorage.getItem(cacheKey));
    if (c && Date.now() - c.t < LIST_TTL && c.ids?.length) return Promise.resolve(c.ids);
  } catch {}
  const job = queue.then(async () => {
    const YT = await loadYT();
    const p = await hiddenPlayer(YT);
    const ids = await new Promise((res) => {
      let done = false;
      const finish = (v) => { if (!done) { done = true; p.removeEventListener?.('onStateChange', on); res(v); } };
      const tryGet = () => { const l = p.getPlaylist?.(); if (l?.length) finish(l); };
      const on = () => tryGet();
      p.addEventListener('onStateChange', on);
      p.cuePlaylist({ listType: 'playlist', list: listId, index: 0 });
      const iv = setInterval(tryGet, 400);
      setTimeout(() => { clearInterval(iv); finish(null); }, 9000);
    });
    if (ids?.length) { try { localStorage.setItem(cacheKey, JSON.stringify({ t: Date.now(), ids })); } catch {} }
    return ids || [];
  });
  queue = job.catch(() => {});
  return job;
}

// Başlık (oEmbed / noembed — CORS destekli, anahtar gerektirmez)
const inflight = new Map();
export function videoTitle(id) {
  const t = titleStore();
  if (t[id] !== undefined) return Promise.resolve(t[id]);
  if (inflight.has(id)) return inflight.get(id);
  const p = fetch(`https://noembed.com/embed?url=${encodeURIComponent('https://www.youtube.com/watch?v=' + id)}`)
    .then((r) => r.json()).then((d) => { t[id] = d.error ? null : (d.title || ''); saveTitles(); return t[id]; })
    .catch(() => '');
  inflight.set(id, p);
  return p;
}

export function cleanTitle(s, col) {
  if (!s) return '';
  return s.replace(/\s*[|\-–]\s*(full hd|hd|tek parça|full film|türk filmi|yerli film|restorasyonlu|tamamı)\b.*$/i, '')
    .replace(/\((full hd|hd|tek parça|restorasyonlu|1080p)\)/ig, '').replace(new RegExp(`\\s*[|\\-–]\\s*${(col?.name || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i'), '').trim();
}

// Koleksiyondaki videoları kart öğelerine çevirir
export async function collectionItems(col, limit = 40) {
  const ids = await playlistIds(listIdFor(col));
  return ids.slice(0, limit).map((id) => ({
    key: `yt_${id}`, id, type: 'yt', col: col.id, title: titleStore()[id] ? cleanTitle(titleStore()[id], col) : col.name,
    backdrop: thumb(id), poster: null, date: '', vote: 0, genres: [], overview: col.desc, badge: col.name, kind: col.kind,
  }));
}

// Görünür kartların başlıklarını doldurur, uygun olmayanları (fragman vb.) gizler
export function hydrateTitles(root) {
  root.querySelectorAll('.card[data-key^="yt_"]:not([data-h])').forEach((card) => {
    card.dataset.h = '1';
    const id = card.dataset.key.slice(3);
    const col = collectionById(card.dataset.col);
    videoTitle(id).then((t) => {
      if (t === null) { card.remove(); return; } // silinmiş/özel video
      if (!t) return;
      if (col && ((col.include && !col.include.test(t)) || excludeRe(col).test(t))) { card.remove(); return; }
      const ct = cleanTitle(t, col);
      card.setAttribute('aria-label', ct);
      card.querySelectorAll('.card-title, .hp-title').forEach((e) => (e.textContent = ct));
      const img = card.querySelector('img.poster'); if (img) img.alt = ct;
    });
  });
}
