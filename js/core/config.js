// CATFLIX — çalışma zamanı ayarları
// API anahtarları GitHub koduna YAZILMAZ. Kullanıcı/yönetici tarafından
// tarayıcıda (localStorage) veya Firestore'daki config/site belgesinde saklanır.
import { FIREBASE_CONFIG } from '../firebase-config.js';
import { ENCODED, decode } from '../keys.js';

const BUILTIN = { tmdbKey: decode(ENCODED.tmdb), omdbKey: decode(ENCODED.omdb) };

const LS = 'catflix.settings';

function load() {
  try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch { return {}; }
}

const local = load();
const remote = {}; // Firestore config/site'tan gelen genel ayarlar

export const settings = {
  get tmdbKey() { return local.tmdbKey || remote.tmdbKey || BUILTIN.tmdbKey || ''; },
  get omdbKey() { return local.omdbKey || remote.omdbKey || BUILTIN.omdbKey || ''; },
  get firebase() {
    const c = local.firebase || FIREBASE_CONFIG;
    return c && c.apiKey && c.projectId ? c : null;
  },
  get region() { return local.region || 'TR'; },
  get raw() { return { ...local }; },
  set(patch) {
    Object.assign(local, patch);
    for (const k of Object.keys(local)) if (local[k] === '' || local[k] == null) delete local[k];
    localStorage.setItem(LS, JSON.stringify(local));
    window.dispatchEvent(new CustomEvent('catflix:settings'));
  },
  applyRemote(r = {}) {
    Object.assign(remote, r);
    window.dispatchEvent(new CustomEvent('catflix:settings'));
  },
};
