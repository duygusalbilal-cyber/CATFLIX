// CATFLIX — tarayıcıya özel çalışma zamanı ayarları.
import { FIREBASE_CONFIG } from '../firebase-config.js';
const LS = 'catflix.settings';

function load() {
  try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch { return {}; }
}

const local = load();

export const settings = {
  get tmdbKey() { return local.tmdbKey || ''; },
  get omdbKey() { return local.omdbKey || ''; },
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
};
