// CATFLIX — veri katmanı
// İki arka uç: Firebase (Authentication + Firestore + Storage) ya da Firebase
// yapılandırılmamışsa "Yerel mod" (veriler yalnızca bu tarayıcıda saklanır).
import { settings } from './config.js';
import { uid as makeId, sha256, resizeImage, dataURLtoBlob, debounce } from './utils.js';

const FB_VER = '10.12.2';
const FB = (m) => `https://www.gstatic.com/firebasejs/${FB_VER}/firebase-${m}.js`;
const MAX_PROFILES = 5;

async function withDeadline(request) {
  let timer;
  try {
    return await Promise.race([request, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Bulut bağlantısı zaman aşımına uğradı.')), 8000);
    })]);
  } finally { clearTimeout(timer); }
}

const listeners = new Map();
const emit = (e, d) => (listeners.get(e) || []).forEach((f) => f(d));

// ---------------- Yerel arka uç ----------------
const L = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('catflix.local.' + k)) ?? d; } catch { return d; } },
  set(k, v) { localStorage.setItem('catflix.local.' + k, JSON.stringify(v)); },
};

function blankProfile(name, extra = {}) {
  return {
    id: makeId(), name, avatar: 'av:' + Math.floor(Math.random() * 8), kids: false, maxAge: 18,
    prefs: { audio: 'tr', subtitle: 'tr', autoplayNext: true, autoplayPreviews: true, quality: 'auto' },
    watchlist: [], favorites: [], history: [], progress: {}, ratings: {}, follows: [], playlists: [], favChannels: [], seenNotifs: [],
    createdAt: Date.now(), ...extra,
  };
}

const localBackend = {
  async init() {
    const sid = L.get('session', null);
    const users = L.get('users', {});
    return sid && users[sid] && !users[sid].disabled ? this._u(users[sid]) : null;
  },
  _u(u) { return { uid: u.uid, email: u.email, displayName: u.name, isAdmin: !!u.isAdmin, createdAt: u.createdAt }; },
  async register(name, email, pass) {
    email = email.trim().toLowerCase();
    const passHash = await sha256(email + ':' + pass);
    const users = L.get('users', {});
    if (Object.values(users).some((u) => u.email === email)) throw new Error('Bu e-posta ile kayıtlı bir hesap zaten var.');
    const id = makeId();
    const first = Object.keys(users).length === 0;
    users[id] = { uid: id, email, name, passHash, createdAt: Date.now(), isAdmin: first, disabled: false };
    L.set('users', users); L.set('session', id);
    L.set('profiles.' + id, [blankProfile(name)]);
    return this._u(users[id]);
  },
  async login(email, pass) {
    const users = L.get('users', {});
    email = email.trim().toLowerCase();
    const u = Object.values(users).find((x) => x.email === email);
    if (!u || u.passHash !== (await sha256(email + ':' + pass))) throw new Error('E-posta veya şifre hatalı.');
    if (u.disabled) throw new Error('Bu hesap yönetici tarafından askıya alınmış.');
    L.set('session', u.uid);
    return this._u(u);
  },
  async logout() { L.set('session', null); },
  async resetPassword(email, newPass, currentPass) {
    email = email.trim().toLowerCase();
    if (typeof newPass !== 'string' || newPass.length < 6) throw new Error('Yeni şifre en az 6 karakter olmalı.');
    if (!currentPass) throw new Error('Mevcut şifreni gir.');
    const [oldHash, newHash] = await Promise.all([
      sha256(email + ':' + currentPass), sha256(email + ':' + newPass),
    ]);
    const users = L.get('users', {});
    const user = Object.values(users).find((u) => u.email === email);
    if (!user || user.disabled || user.passHash !== oldHash) throw new Error('E-posta veya mevcut şifre hatalı.');
    user.passHash = newHash;
    L.set('users', users);
    return 'OK';
  },
  async loadProfiles(user) { return L.get('profiles.' + user.uid, []); },
  async saveProfile(user, p) {
    const list = L.get('profiles.' + user.uid, []);
    const i = list.findIndex((x) => x.id === p.id);
    if (i >= 0) list[i] = p; else list.push(p);
    L.set('profiles.' + user.uid, list);
  },
  async deleteProfile(user, id) { L.set('profiles.' + user.uid, L.get('profiles.' + user.uid, []).filter((x) => x.id !== id)); },
  async listComments(key) { return L.get('comments', []).filter((c) => c.key === key).sort((a, b) => b.createdAt - a.createdAt); },
  async addComment(c) { const all = L.get('comments', []); c.id = makeId(); all.push(c); L.set('comments', all); return c; },
  async deleteComment(id) { L.set('comments', L.get('comments', []).filter((c) => c.id !== id)); },
  async loadCatalog() { return L.get('catalog', {}); },
  async saveCatalog(e) { const c = L.get('catalog', {}); c[e.key] = e; L.set('catalog', c); },
  async deleteCatalog(key) { const c = L.get('catalog', {}); delete c[key]; L.set('catalog', c); },
  async loadConfig() { return L.get('config', {}); },
  async saveConfig(cfg) { L.set('config', cfg); },
  async listUsers() {
    return Object.values(L.get('users', {})).map((u) => ({ uid: u.uid, email: u.email, displayName: u.name, createdAt: u.createdAt, disabled: !!u.disabled, isAdmin: !!u.isAdmin }));
  },
  async setUserFlag(id, patch) {
    const users = L.get('users', {});
    if (!users[id]) return;
    if ('disabled' in patch) users[id].disabled = patch.disabled;
    if ('isAdmin' in patch) users[id].isAdmin = patch.isAdmin;
    L.set('users', users);
  },
  async upload(file, _path, max = 600) { return resizeImage(file, max); },
};

// ---------------- Firebase arka ucu ----------------
let fb = null; // { auth, db, st, m: modüller }
async function loadFirebase() {
  const cfg = settings.firebase;
  const [app, auth, fs, st] = await Promise.all([import(FB('app')), import(FB('auth')), import(FB('firestore')), import(FB('storage'))]);
  const a = app.getApps().length ? app.getApp() : app.initializeApp(cfg);
  fb = { app: a, auth: auth.getAuth(a), db: fs.getFirestore(a), st: st.getStorage(a), A: auth, F: fs, S: st };
  auth.setPersistence(fb.auth, auth.browserLocalPersistence).catch(() => {});
}

const fbErr = (e) => {
  const c = e?.code || '';
  const map = {
    'auth/email-already-in-use': 'Bu e-posta ile kayıtlı bir hesap zaten var.',
    'auth/invalid-email': 'Geçersiz e-posta adresi.',
    'auth/weak-password': 'Şifre en az 6 karakter olmalı.',
    'auth/invalid-credential': 'E-posta veya şifre hatalı.',
    'auth/wrong-password': 'E-posta veya şifre hatalı.',
    'auth/user-not-found': 'Bu e-posta ile kayıtlı hesap bulunamadı.',
    'auth/too-many-requests': 'Çok fazla deneme yapıldı. Lütfen biraz sonra tekrar deneyin.',
    'auth/network-request-failed': 'Ağ bağlantısı kurulamadı.',
    'permission-denied': 'Bu işlem için yetkiniz yok.',
  };
  return new Error(map[c] || e?.message || 'Beklenmeyen bir hata oluştu.');
};

const firebaseBackend = {
  async init() {
    await loadFirebase();
    await fb.auth.authStateReady();
    const user = fb.auth.currentUser;
    if (!user) return null;
    return this._u(user);
  },
  async _u(u) {
    const { F, db } = fb;
    let isAdmin = false, disabled = false;
    try { isAdmin = (await F.getDoc(F.doc(db, 'admins', u.uid))).exists(); } catch {}
    try {
      const ud = await F.getDoc(F.doc(db, 'users', u.uid));
      disabled = ud.exists() && ud.data().disabled === true;
      if (!ud.exists()) await F.setDoc(F.doc(db, 'users', u.uid), { email: u.email, displayName: u.displayName || '', createdAt: Date.now(), disabled: false });
    } catch {}
    if (disabled) { await fb.A.signOut(fb.auth); throw new Error('Bu hesap yönetici tarafından askıya alınmış.'); }
    return { uid: u.uid, email: u.email, displayName: u.displayName || u.email.split('@')[0], isAdmin, emailVerified: u.emailVerified };
  },
  async register(name, email, pass) {
    try {
      const { A, F, db } = fb;
      const cred = await A.createUserWithEmailAndPassword(fb.auth, email.trim(), pass);
      await A.updateProfile(cred.user, { displayName: name });
      await F.setDoc(F.doc(db, 'users', cred.user.uid), { email: email.trim().toLowerCase(), displayName: name, createdAt: Date.now(), disabled: false });
      const p = blankProfile(name);
      await F.setDoc(F.doc(db, 'users', cred.user.uid, 'profiles', p.id), p);
      A.sendEmailVerification(cred.user).catch(() => {});
      return this._u(cred.user);
    } catch (e) { throw fbErr(e); }
  },
  async login(email, pass) {
    try { const c = await fb.A.signInWithEmailAndPassword(fb.auth, email.trim(), pass); return await this._u(c.user); } catch (e) { throw e.code ? fbErr(e) : e; }
  },
  async logout() { await fb.A.signOut(fb.auth); },
  async resetPassword(email) {
    try { await fb.A.sendPasswordResetEmail(fb.auth, email.trim()); return 'SENT'; } catch (e) { throw fbErr(e); }
  },
  async loadProfiles(user) {
    const { F, db } = fb;
    const s = await F.getDocs(F.collection(db, 'users', user.uid, 'profiles'));
    return s.docs.map((d) => ({ ...d.data(), id: d.id })).sort((a, b) => a.createdAt - b.createdAt);
  },
  async saveProfile(user, p) { const { F, db } = fb; await F.setDoc(F.doc(db, 'users', user.uid, 'profiles', p.id), JSON.parse(JSON.stringify(p))); },
  async deleteProfile(user, id) { const { F, db } = fb; await F.deleteDoc(F.doc(db, 'users', user.uid, 'profiles', id)); },
  async listComments(key) {
    const { F, db } = fb;
    const s = await F.getDocs(F.query(F.collection(db, 'comments'), F.where('key', '==', key), F.limit(200)));
    return s.docs.map((d) => ({ ...d.data(), id: d.id })).sort((a, b) => b.createdAt - a.createdAt);
  },
  async addComment(c) { const { F, db } = fb; const r = await F.addDoc(F.collection(db, 'comments'), c); return { ...c, id: r.id }; },
  async deleteComment(id) { const { F, db } = fb; await F.deleteDoc(F.doc(db, 'comments', id)); },
  async loadCatalog() {
    const { F, db } = fb;
    const s = await F.getDocs(F.collection(db, 'catalog'));
    const o = {}; s.docs.forEach((d) => { o[d.id] = { ...d.data(), key: d.id }; }); return o;
  },
  async saveCatalog(e) { const { F, db } = fb; await F.setDoc(F.doc(db, 'catalog', e.key), JSON.parse(JSON.stringify(e))); },
  async deleteCatalog(key) { const { F, db } = fb; await F.deleteDoc(F.doc(db, 'catalog', key)); },
  async loadConfig() { const { F, db } = fb; const d = await F.getDoc(F.doc(db, 'config', 'site')); return d.exists() ? d.data() : {}; },
  async saveConfig(cfg) { const { F, db } = fb; await F.setDoc(F.doc(db, 'config', 'site'), JSON.parse(JSON.stringify(cfg))); },
  async listUsers() {
    const { F, db } = fb;
    const [us, ad] = await Promise.all([F.getDocs(F.collection(db, 'users')), F.getDocs(F.collection(db, 'admins'))]);
    const admins = new Set(ad.docs.map((d) => d.id));
    return us.docs.map((d) => ({ uid: d.id, ...d.data(), isAdmin: admins.has(d.id) }));
  },
  async setUserFlag(id, patch) {
    const { F, db } = fb;
    if ('disabled' in patch) await F.updateDoc(F.doc(db, 'users', id), { disabled: patch.disabled });
    if ('isAdmin' in patch) {
      if (patch.isAdmin) await F.setDoc(F.doc(db, 'admins', id), { since: Date.now() });
      else await F.deleteDoc(F.doc(db, 'admins', id));
    }
  },
  async upload(file, path, max = 900) {
    const { S, st } = fb;
    const data = await resizeImage(file, max, 0.88);
    const r = S.ref(st, path);
    await S.uploadBytes(r, dataURLtoBlob(data), { contentType: 'image/jpeg' });
    return S.getDownloadURL(r);
  },
};

// ---------------- Genel mağaza ----------------
const snap = (it) => ({ key: it.key, id: it.id, type: it.type, title: it.title, poster: it.poster || null, backdrop: it.backdrop || null, date: it.date || '', vote: it.vote || 0, genres: (it.genres || []).slice(0, 4), custom: !!it.custom, ...(it.col ? { col: it.col } : {}), ...(it.kind ? { kind: it.kind } : {}) });

export const store = {
  mode: 'local',
  ready: false,
  user: null,
  profiles: [],
  profile: null,
  catalog: {},
  config: {},
  backendError: null,
  on(e, f) { if (!listeners.has(e)) listeners.set(e, []); listeners.get(e).push(f); return () => listeners.set(e, listeners.get(e).filter((x) => x !== f)); },
  emit,
  get be() {
    if (this.backendError) throw new Error(this.backendError);
    return this.mode === 'firebase' ? firebaseBackend : localBackend;
  },

  async init() {
    this.mode = settings.firebase ? 'firebase' : 'local';
    try {
      this.user = await (this.mode === 'firebase' ? withDeadline(this.be.init()) : this.be.init());
      const catalog = Promise.all([this.loadConfig(), this.loadCatalog()]);
      if (this.mode === 'firebase') await withDeadline(catalog);
      else await catalog;
      if (this.user) await this.loadProfiles();
    } catch (e) {
      if (this.mode === 'local') throw e;
      this.backendError = 'Bulut hesabı şu anda kullanılamıyor. Bağlantıyı kontrol edip yeniden dene.';
      this.user = null;
      this.profiles = [];
      this.profile = null;
    }
    this.ready = true;
    emit('auth', this.user);
  },

  async loadConfig() {
    try {
      const { tmdbKey, omdbKey, ...config } = (await this.be.loadConfig()) || {};
      this.config = config;
    } catch { this.config = {}; }
    emit('config', this.config);
  },
  async saveConfig(patch) {
    const { tmdbKey, omdbKey, ...config } = { ...this.config, ...patch };
    await this.be.saveConfig(config);
    this.config = config;
    emit('config', this.config);
  },
  async loadCatalog() { try { this.catalog = (await this.be.loadCatalog()) || {}; } catch { this.catalog = {}; } emit('catalog', this.catalog); },
  catalogEntry(key) { return this.catalog[key] || null; },
  async saveCatalog(e) { e.updatedAt = Date.now(); e.createdAt ||= Date.now(); await this.be.saveCatalog(e); this.catalog[e.key] = e; emit('catalog', this.catalog); },
  async deleteCatalog(key) { await this.be.deleteCatalog(key); delete this.catalog[key]; emit('catalog', this.catalog); },

  // ----- Kimlik doğrulama -----
  async register(name, email, pass) { this.user = await this.be.register(name, email, pass); await this.loadProfiles(); emit('auth', this.user); return this.user; },
  async login(email, pass) { this.user = await this.be.login(email, pass); await this.loadProfiles(); emit('auth', this.user); return this.user; },
  async logout() { await this.flush(); await this.be.logout(); this.user = null; this.profiles = []; this.profile = null; sessionStorage.removeItem('catflix.profile'); emit('auth', null); },
  async resetPassword(email, newPass, currentPass) { return this.be.resetPassword(email, newPass, currentPass); },

  // ----- Profiller -----
  async loadProfiles() {
    const request = this.be.loadProfiles(this.user);
    this.profiles = await (this.mode === 'firebase' ? withDeadline(request) : request);
    if (!this.profiles.length) { const p = blankProfile(this.user.displayName || 'Profil'); await this.be.saveProfile(this.user, p); this.profiles = [p]; }
    const last = localStorage.getItem('catflix.lastProfile.' + this.user.uid);
    const chosen = sessionStorage.getItem('catflix.profile');
    this.profile = this.profiles.find((p) => p.id === chosen) || null;
    if (!this.profile && this.profiles.length === 1) this.selectProfile(this.profiles[0].id);
    else if (!this.profile && last && this.profiles.find((p) => p.id === last) && this.profiles.length === 1) this.selectProfile(last);
  },
  selectProfile(id) {
    this.profile = this.profiles.find((p) => p.id === id) || null;
    if (this.profile) {
      sessionStorage.setItem('catflix.profile', id);
      localStorage.setItem('catflix.lastProfile.' + this.user.uid, id);
      // eski profillerde eksik alanları tamamla
      const b = blankProfile('');
      for (const k of Object.keys(b)) if (this.profile[k] === undefined) this.profile[k] = b[k];
    }
    emit('profile', this.profile);
  },
  async createProfile(data) {
    if (this.profiles.length >= MAX_PROFILES) throw new Error(`En fazla ${MAX_PROFILES} profil oluşturabilirsiniz.`);
    const p = blankProfile(data.name, data);
    await this.be.saveProfile(this.user, p);
    this.profiles.push(p);
    emit('profiles', this.profiles);
    return p;
  },
  async updateProfile(id, patch) {
    const p = this.profiles.find((x) => x.id === id);
    await this.be.saveProfile(this.user, { ...p, ...patch });
    Object.assign(p, patch);
    emit('profiles', this.profiles);
    if (this.profile?.id === id) emit('profile', this.profile);
  },
  async deleteProfile(id) {
    if (this.profiles.length <= 1) throw new Error('En az bir profil bulunmalıdır.');
    clearTimeout(this._profileWrites.get(id));
    this._profileWrites.delete(id);
    await this.be.deleteProfile(this.user, id);
    this.profiles = this.profiles.filter((p) => p.id !== id);
    if (this.profile?.id === id) { this.profile = null; sessionStorage.removeItem('catflix.profile'); }
    emit('profiles', this.profiles);
  },
  _profileWrites: new Map(),
  touch() {
    if (!this.user || !this.profile) return;
    const { user, profile, be } = this;
    clearTimeout(this._profileWrites.get(profile.id));
    this._profileWrites.set(profile.id, setTimeout(() => {
      this._profileWrites.delete(profile.id);
      if (this.user?.uid === user.uid && this.profiles.includes(profile)) {
        be.saveProfile(user, profile).catch(() => {});
      }
    }, 800));
    emit('data', this.profile);
  },
  async flush() { if (this.user && this.profile) await this.be.saveProfile(this.user, this.profile).catch(() => {}); },

  // ----- Liste işlemleri -----
  inList(kind, key) { return !!this.profile?.[kind]?.some((x) => x.key === key); },
  toggle(kind, item) {
    const p = this.profile; if (!p) return null;
    const i = p[kind].findIndex((x) => x.key === item.key);
    if (i >= 0) p[kind].splice(i, 1); else p[kind].unshift({ ...snap(item), addedAt: Date.now() });
    this.touch();
    return i < 0;
  },
  addHistory(item, extra = {}) {
    const p = this._target();
    p.history = (p.history || []).filter((x) => x.key !== item.key);
    p.history.unshift({ ...snap(item), ...extra, at: Date.now() });
    p.history = p.history.slice(0, 80);
    if (this.profile) this.touch(); else this._saveGuest();
  },
  clearHistory() { if (!this.profile) return; this.profile.history = []; this.profile.progress = {}; this.touch(); },
  removeHistory(key) { if (!this.profile) return; this.profile.history = this.profile.history.filter((x) => x.key !== key); delete this.profile.progress[key]; this.touch(); },
  // Giriş yapmamış kullanıcılar için ilerleme ve geçmiş cihazda (localStorage) tutulur
  _guestData: null,
  _guest() {
    if (!this._guestData) { try { this._guestData = { progress: {}, history: [], ...JSON.parse(localStorage.getItem('catflix.guest') || '{}') }; } catch { this._guestData = { progress: {}, history: [] }; } }
    return this._guestData;
  },
  _saveGuest: debounce(function () { try { localStorage.setItem('catflix.guest', JSON.stringify(store._guestData)); } catch {} }, 600),
  _target() { return this.profile || this._guest(); },
  setProgress(key, data) {
    const p = this._target();
    p.progress ||= {};
    p.progress[key] = { ...data, at: Date.now() };
    const keys = Object.keys(p.progress);
    if (keys.length > 200) keys.sort((a, b) => p.progress[a].at - p.progress[b].at).slice(0, keys.length - 200).forEach((k) => delete p.progress[k]);
    if (this.profile) this.touch(); else this._saveGuest();
  },
  getProgress(key) { return this._target()?.progress?.[key] || null; },
  continueWatching() {
    const p = this._target(); if (!p?.history) return [];
    return p.history.filter((h) => { const pr = p.progress?.[h.key]; return pr && pr.d > 0 && pr.t / pr.d < 0.95 && pr.t > 10; })
      .sort((a, b) => (p.progress[b.key].at || 0) - (p.progress[a.key].at || 0))
      .map((h) => ({ ...h, progress: p.progress[h.key] }));
  },
  rate(key, v) { if (!this.profile) return; if (v) this.profile.ratings[key] = v; else delete this.profile.ratings[key]; this.touch(); },
  isFollowing(key) { return !!this.profile?.follows?.some((f) => f.key === key); },
  toggleFollow(item, meta = {}) {
    const p = this.profile; if (!p) return null;
    const i = p.follows.findIndex((f) => f.key === item.key);
    if (i >= 0) { p.follows.splice(i, 1); this.touch(); return false; }
    p.follows.push({ ...snap(item), ...meta, since: Date.now() });
    this.touch(); return true;
  },

  // ----- Yorumlar -----
  listComments(key) { return this.be.listComments(key); },
  async addComment(key, text, rating) {
    if (!this.user || !this.profile) throw new Error('Yorum yapmak için giriş yapın.');
    return this.be.addComment({ key, uid: this.user.uid, name: this.profile.name, avatar: this.profile.avatar?.startsWith('data:') ? '' : this.profile.avatar, text: text.slice(0, 1500), rating: rating || 0, createdAt: Date.now() });
  },
  deleteComment(id) { return this.be.deleteComment(id); },

  // ----- Yönetim -----
  listUsers() { return this.be.listUsers(); },
  setUserFlag(id, patch) { return this.be.setUserFlag(id, patch); },
  upload(file, path, max) { return this.be.upload(file, path, max); },
};

export { snap };
