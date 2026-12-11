// CATFLIX — uygulama çekirdeği: yönlendirme, üst menü, alt menü, bildirimler
import { store } from './core/store.js';
import { settings } from './core/config.js';
import { hasKey, genres, tmdb, trReleaseDate } from './core/tmdb.js';
import { $, esc, icon, html, avatarSrc, toast, daysUntil, fmtDate, closeAllModals } from './core/utils.js';

const view = $('#view');
const topbar = $('#topbar');
const tabbar = $('#tabbar');
const footer = $('#footer');

// ---------- Yönlendirme tablosu ----------
const routes = [
  [/^\/?$/, 'home'],
  [/^\/filmler$/, 'library', () => ({ kind: 'films' })],
  [/^\/diziler$/, 'library', () => ({ kind: 'series' })],
  [/^\/belgesel$/, 'library', () => ({ kind: 'docs' })],
  [/^\/kesfet\/filmler$/, 'browse', () => ({ kind: 'movie' })],
  [/^\/kesfet\/diziler$/, 'browse', () => ({ kind: 'tv' })],
  [/^\/f\/([^/]+)$/, 'vod', (m) => ({ id: decodeURIComponent(m[1]) })],
  [/^\/oynat\/(vod|media|live)\/([^/]+)(?:\/(\d+)(?:\/(\d+))?)?$/, 'play', (m) => ({ kind: m[1], id: decodeURIComponent(m[2]), ep: m[3], season: m[4] })],
  [/^\/kategori\/([\w-]+)$/, 'browse', (m) => ({ row: m[1] })],
  [/^\/tur\/(movie|tv)\/(\d+)$/, 'browse', (m) => ({ kind: m[1], genre: m[2] })],
  [/^\/turk$/, 'turkish'],
  [/^\/vizyon$/, 'upcoming'],
  [/^\/sinema$/, 'cinema'],
  [/^\/sinema\/(\d+)$/, 'cinema', (m) => ({ id: m[1] })],
  [/^\/canli-tv$/, 'live'],
  [/^\/cizgi-film$/, 'cartoons'],
  [/^\/listem$/, 'mylist'],
  [/^\/ara$/, 'search'],
  [/^\/film\/(\d+)$/, 'title', (m) => ({ type: 'movie', id: m[1] })],
  [/^\/dizi\/(\d+)$/, 'title', (m) => ({ type: 'tv', id: m[1] })],
  [/^\/icerik\/([\w-]+)$/, 'title', (m) => ({ type: 'custom', id: m[1] })],
  [/^\/kisi\/(\d+)$/, 'person', (m) => ({ id: m[1] })],
  [/^\/izle\/(movie|tv|custom)\/([\w-]+)(?:\/(\d+)\/(\d+))?$/, 'watch', (m) => ({ type: m[1], id: m[2], season: m[3] && +m[3], episode: m[4] && +m[4] })],
  [/^\/izle\/yerel$/, 'watch', () => ({ type: 'local' })],
  [/^\/giris$/, 'auth', () => ({ mode: 'login' })],
  [/^\/kayit$/, 'auth', () => ({ mode: 'register' })],
  [/^\/sifre$/, 'auth', () => ({ mode: 'reset' })],
  [/^\/profiller$/, 'profiles'],
  [/^\/profiller\/yonet$/, 'profiles', () => ({ manage: true })],
  [/^\/hesap$/, 'account'],
  [/^\/admin(?:\/(\w+))?$/, 'admin', (m) => ({ tab: m[1] || 'dashboard' })],
  [/^\/kurulum$/, 'setup'],
  [/^\/ucretsiz(?:\/([\w-]+))?$/, 'free', (m) => ({ cat: m[1] })],
  [/^\/yt\/([\w-]+)\/([\w-]+)$/, 'ytwatch', (m) => ({ col: m[1], vid: m[2] })],
];
const NEEDS_KEY = new Set(['browse', 'turkish', 'upcoming', 'person']);
const NO_CHROME = new Set(['profiles', 'watch', 'ytwatch', 'play']);

let cleanup = null;
let navToken = 0;

async function router() {
  const raw = location.hash.slice(1) || '/';
  const [path, qs] = raw.split('?');
  const query = Object.fromEntries(new URLSearchParams(qs || ''));
  let page = 'notfound', params = {};
  for (const [re, name, fn] of routes) {
    const m = path.match(re);
    if (!m) continue;
    try { params = fn ? fn(m) : {}; page = name; } catch { /* Geçersiz kodlanmış bağlantı */ }
    break;
  }
  // Giriş yapılmış ama profil seçilmemişse "Kim izliyor?" ekranı
  if (store.user && !store.profile && !['profiles', 'auth', 'setup', 'account'].includes(page)) {
    location.replace('#/profiller'); return;
  }
  const token = ++navToken;
  try { cleanup?.(); } catch {}
  cleanup = null;
  closeAllModals();
  document.body.style.overflow = '';
  const chrome = !NO_CHROME.has(page) || params.type === 'local';
  topbar.classList.toggle('hidden', !chrome);
  tabbar.classList.toggle('hidden', !chrome);
  footer.classList.toggle('hidden', !chrome || page === 'auth');
  updateNav(path);
  if (page === 'setup' && !store.user?.isAdmin) page = 'notfound';
  if (NEEDS_KEY.has(page) && !hasKey()) page = store.user?.isAdmin ? 'setup' : 'unavailable';
  view.innerHTML = '';
  view.style.animation = 'none'; void view.offsetWidth; view.style.animation = '';
  if (!query.keepScroll) window.scrollTo(0, 0);
  try {
    const mod = await import(`./pages/${page}.js`);
    if (token !== navToken) return;
    cleanup = (await mod.render(view, params, query)) || null;
  } catch (e) {
    console.error(e);
    if (token !== navToken) return;
    view.innerHTML = `<div class="page"><div class="empty">${icon('warn')}<h3>Sayfa yüklenemedi</h3><p>${esc(e.message === 'BAD_KEY' || e.message === 'NO_KEY' ? 'İçerikler şu anda yüklenemiyor. Lütfen biraz sonra tekrar deneyin.' : e.message || 'Beklenmeyen bir hata oluştu.')}</p>
      <div class="filters" style="justify-content:center;margin-top:14px"><a class="btn btn-outline btn-sm" href="#/">Ana sayfa</a>${e.message === 'BAD_KEY' && store.user?.isAdmin ? '<a class="btn btn-red btn-sm" href="#/kurulum">Kurulum</a>' : ''}</div></div></div>`;
  }
  view.focus({ preventScroll: true });
}

// ---------- Üst menü ----------
const NAV = [
  ['#/', 'Ana Sayfa', /^\/?$/],
  ['#/filmler', 'Filmler', /^\/filmler|^\/f\//],
  ['#/diziler', 'Diziler', /^\/diziler$/],
  ['#/ucretsiz', 'Türk Yapımları', /^\/ucretsiz|^\/yt/],
  ['#/cizgi-film', 'Çizgi Film', /^\/cizgi-film/],
  ['#/sinema', 'Sinema', /^\/sinema/],
  ['#/belgesel', 'Belgeseller', /^\/belgesel/],
  ['#/canli-tv', 'Canlı TV', /^\/canli-tv/],
  ['#/listem', 'Listem', /^\/listem/],
  ['#/kesfet/filmler', 'Keşfet', /^\/kesfet|^\/vizyon|^\/film\/|^\/dizi\//, 'key'],
];
const TABS = [
  ['#/', 'Ana Sayfa', 'home', /^\/?$/],
  ['#/filmler', 'Filmler', 'tv', /^\/filmler|^\/f\//],
  ['#/sinema', 'Sinema', 'film', /^\/sinema/],
  ['#/ucretsiz', 'Türkçe', 'play', /^\/ucretsiz|^\/yt/],
  ['#/cizgi-film', 'Çizgi', 'kid', /^\/cizgi-film/],
  ['#/canli-tv', 'Canlı TV', 'live', /^\/canli-tv/],
  ['#/listem', 'Listem', 'bookmark', /^\/listem/],
];

function renderChrome() {
  const p = store.profile;
  const kids = p?.kids;
  const keyless = !hasKey();
  let nav = NAV.filter((n) => n[3] !== 'key' || !keyless);
  if (kids) nav = nav.filter(([h]) => ['#/', '#/cizgi-film', '#/ucretsiz', '#/filmler', '#/listem'].includes(h));
  topbar.innerHTML = `
    <a class="logo" href="#/" aria-label="CATFLIX ana sayfa"><img src="assets/logo-mark.png" alt=""><span class="brand-word"><b>CAT</b><i>FLIX</i></span></a>
    <nav class="nav-links" aria-label="Ana menü">${nav.map(([h, t]) => `<a href="${h}">${t}</a>`).join('')}</nav>
    <div class="topbar-right">
      <button class="icon-btn cast-btn" data-cast aria-label="TV'ye Bağlan" title="TV'ye Bağlan">${icon('cast')}</button>
      <a class="icon-btn" href="#/ara" aria-label="Ara">${icon('search')}</a>
      ${store.user ? `<div style="position:relative"><button class="icon-btn" data-bell aria-label="Bildirimler">${icon('bell')}<span class="badge-dot hidden" data-count></span></button></div>` : ''}
      ${store.user && p ? `<div style="position:relative"><button class="profile-btn" data-prof aria-label="Profil menüsü"><img class="avatar" src="${esc(avatarSrc(p.avatar))}" alt=""><span class="desk-only">${icon('chevD').replace('<svg', '<svg style="width:16px;height:16px"')}</span></button></div>`
        : store.user ? '' : `<a class="btn btn-red btn-sm" href="#/giris">Giriş Yap</a>`}
    </div>`;
  tabbar.innerHTML = (kids ? TABS.filter(([h]) => h !== '#/canli-tv') : TABS).map(([h, t, ic]) => `<a href="${h}">${icon(ic)}<span>${t}</span></a>`).join('');
  tabbar.style.gridTemplateColumns = `repeat(${tabbar.children.length}, 1fr)`;
  footer.innerHTML = `<div class="footer-grid">
      <div><span class="brand-word"><b>CAT</b><i>FLIX</i></span><p class="slogan">Sinemanın ve Dizilerin Yeni Adresi</p></div>
      <div class="footer-links"><a href="#/filmler">Filmler</a><a href="#/diziler">Diziler</a><a href="#/ucretsiz">Türk Yapımları</a><a href="#/belgesel">Belgeseller</a>${keyless ? '' : '<a href="#/vizyon">Vizyon Takvimi</a>'}<a href="#/canli-tv">Canlı TV</a><a href="#/hesap">Hesabım</a><a href="#" data-install>Uygulamayı yükle</a><a href="https://github.com/duygusalbilal-cyber/CATFLIX/releases/download/android/CATFLIX.apk">Android APK</a>${store.user?.isAdmin ? '<a href="#/admin">Yönetim Paneli</a><a href="#/kurulum">Kurulum</a>' : ''}</div>
    </div>
    <div class="attrib"><img class="tmdb-logo" src="https://www.themoviedb.org/assets/2/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg" alt="TMDB" onerror="this.remove()"><span>Filmler ve belgeseller: yapımcıların ve hak sahiplerinin resmî YouTube kanalları; Türkçe dublaj yabancı filmler: Yabancı Sinema kanalının kendi yayınları. Canlı TV: yayıncıların ücretsiz yayınları (IPTV Nexus, Nexonic IPTV, iptv-org listeleri). CATFLIX video barındırmaz. Film bilgileri için TMDB API kullanılır; TMDB tarafından onaylanmamıştır.</span></div>
    <p style="margin-top:12px">© ${new Date().getFullYear()} CATFLIX · Tüm hakları saklıdır</p>`;
  bindChrome();
  updateNav((location.hash.slice(1) || '/').split('?')[0]);
  refreshNotifs();
}

function updateNav(path) {
  topbar.querySelectorAll('.nav-links a').forEach((a) => { const n = NAV.find(([h]) => h === a.getAttribute('href')); a.classList.toggle('active', !!n && n[2].test(path)); });
  tabbar.querySelectorAll('a').forEach((a) => { const n = TABS.find(([h]) => h === a.getAttribute('href')); a.classList.toggle('active', !!n && n[3].test(path)); });
}

let openDD = null;
function dropdown(anchor, inner) {
  openDD?.remove();
  if (openDD?._anchor === anchor) { openDD = null; return; }
  const dd = html(`<div class="dropdown">${inner}</div>`);
  dd._anchor = anchor;
  anchor.parentElement.appendChild(dd);
  openDD = dd;
  setTimeout(() => document.addEventListener('click', function off(e) { if (!dd.contains(e.target)) { dd.remove(); if (openDD === dd) openDD = null; document.removeEventListener('click', off); } }), 0);
  return dd;
}

function bindChrome() {
  const prof = topbar.querySelector('[data-prof]');
  prof && (prof.onclick = () => {
    const others = store.profiles.filter((p) => p.id !== store.profile?.id);
    const dd = dropdown(prof, `
      ${others.map((p) => `<button data-switch="${esc(p.id)}"><img class="avatar" style="width:28px;height:28px" src="${esc(avatarSrc(p.avatar))}" alt="">${esc(p.name)}${p.kids ? ' <span class="pill blue">Çocuk</span>' : ''}</button>`).join('')}
      <a href="#/profiller/yonet">${icon('users')} Profilleri Yönet</a>
      <hr>
      <a href="#/listem">${icon('bookmark')} Listem</a>
      <a href="#/hesap">${icon('user')} Hesabım</a>
      ${store.user?.isAdmin ? `<a href="#/admin">${icon('shield')} Yönetim Paneli</a><a href="#/kurulum">${icon('gear')} Kurulum</a>` : ''}
      <hr>
      <button data-logout>${icon('logout')} Çıkış Yap</button>`);
    if (!dd) return;
    dd.querySelectorAll('[data-switch]').forEach((b) => (b.onclick = () => { store.selectProfile(b.dataset.switch); dd.remove(); openDD = null; location.hash = '#/'; router(); }));
    dd.querySelector('[data-logout]').onclick = async () => { await store.logout(); toast('Çıkış yapıldı'); location.hash = '#/'; };
    dd.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => { dd.remove(); openDD = null; }));
  });
  const bell = topbar.querySelector('[data-bell]');
  bell && (bell.onclick = () => {
    const dd = dropdown(bell, `<div class="dd-title">Bildirimler</div>${notifs.length ? notifs.map((n) => `<a class="notif-item" href="${n.href}" data-nid="${esc(n.id)}"><b>${esc(n.title)}</b><small>${esc(n.text)}</small></a>`).join('') : '<div style="padding:12px;color:var(--text-3);font-size:14px">Yeni bildirim yok. Dizileri ve yakında çıkacak filmleri takip ederek bildirim alabilirsin.</div>'}
      ${'Notification' in window && Notification.permission === 'default' ? `<hr><button data-perm>${icon('bell')} Tarayıcı bildirimlerini aç</button>` : ''}`);
    if (!dd) return;
    if (store.profile && notifs.length) { store.profile.seenNotifs = [...new Set([...(store.profile.seenNotifs || []), ...notifs.map((n) => n.id)])].slice(-300); store.touch(); setCount(0); }
    dd.querySelector('[data-perm]')?.addEventListener('click', () => Notification.requestPermission().then((r) => toast(r === 'granted' ? 'Bildirimler açıldı' : 'Bildirim izni verilmedi')));
  });
}

// ---------- Satırların kaydırırken belirmesi ----------
const revealIO = 'IntersectionObserver' in window ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); revealIO.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' }) : null;
if (revealIO && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => {
    if (n.nodeType !== 1) return;
    (n.matches?.('.row') ? [n] : [...n.querySelectorAll?.('.row') || []]).forEach((r) => {
      if (r.getBoundingClientRect().top < innerHeight) return; // ilk ekrandakiler hemen görünür
      r.classList.add('reveal'); revealIO.observe(r);
    });
  }))).observe(view, { childList: true, subtree: true });
}

// ---------- Bildirimler (takip edilen diziler, vizyona girenler, yeni eklenenler) ----------
let notifs = [];
const setCount = (n) => { const c = topbar.querySelector('[data-count]'); if (!c) return; c.textContent = n; c.classList.toggle('hidden', !n); };
async function refreshNotifs() {
  const p = store.profile;
  if (!p) return;
  const out = [];
  const seen = new Set(p.seenNotifs || []);
  if (hasKey()) {
    await Promise.all((p.follows || []).slice(0, 30).map(async (f) => {
      try {
        if (f.type === 'tv') {
          const d = await tmdb(`/tv/${f.id}`, {}, { ttl: 1000 * 60 * 60 });
          const e = d.last_episode_to_air;
          if (e?.air_date && new Date(e.air_date).getTime() >= f.since - 86400000 * 7) {
            out.push({ id: `ep_${f.id}_${e.season_number}_${e.episode_number}`, title: `Yeni bölüm: ${d.name}`, text: `${e.season_number}. Sezon ${e.episode_number}. Bölüm · ${fmtDate(e.air_date)}`, href: `#/dizi/${f.id}`, at: new Date(e.air_date).getTime() });
          }
          const n = d.next_episode_to_air;
          if (n?.air_date && daysUntil(n.air_date) <= 3 && daysUntil(n.air_date) >= 0) {
            out.push({ id: `next_${f.id}_${n.season_number}_${n.episode_number}`, title: `Yakında: ${d.name}`, text: `${n.season_number}. Sezon ${n.episode_number}. Bölüm ${fmtDate(n.air_date)} tarihinde`, href: `#/dizi/${f.id}`, at: Date.now() });
          }
        } else if (f.type === 'movie') {
          const d = await tmdb(`/movie/${f.id}`, { append_to_response: 'release_dates' }, { ttl: 1000 * 60 * 60 });
          const rd = trReleaseDate(d);
          const left = daysUntil(rd);
          if (left !== null && left <= 0 && left > -30) out.push({ id: `rel_${f.id}`, title: `Vizyona girdi: ${d.title}`, text: `${fmtDate(rd)} itibarıyla sinemalarda`, href: `#/film/${f.id}`, at: Date.now() + left * 86400000 });
          else if (left !== null && left > 0 && left <= 7) out.push({ id: `soon_${f.id}`, title: `${left} gün kaldı: ${d.title}`, text: `Vizyon tarihi ${fmtDate(rd)}`, href: `#/film/${f.id}`, at: Date.now() });
        }
      } catch {}
    }));
  }
  for (const e of Object.values(store.catalog)) {
    if (e.createdAt && Date.now() - e.createdAt < 86400000 * 14 && !e.hidden && (e.stream?.url || e.seasons?.length)) {
      out.push({ id: `new_${e.key}_${e.createdAt}`, title: `Yeni eklendi: ${e.title}`, text: e.kind === 'tv' || e.type === 'tv' ? 'Yeni dizi CATFLIX\'te' : 'Yeni film CATFLIX\'te', href: e.type === 'custom' ? `#/icerik/${e.id}` : `#/${e.type === 'tv' ? 'dizi' : 'film'}/${e.id}`, at: e.createdAt });
    }
  }
  notifs = out.sort((a, b) => b.at - a.at).slice(0, 20);
  const fresh = notifs.filter((n) => !seen.has(n.id));
  setCount(fresh.length);
  if ('Notification' in window && Notification.permission === 'granted') {
    const shown = new Set(JSON.parse(localStorage.getItem('catflix.shownNotifs') || '[]'));
    fresh.filter((n) => !shown.has(n.id)).slice(0, 3).forEach((n) => { try { new Notification(n.title, { body: n.text, icon: 'assets/icon.png', tag: n.id }); } catch {} shown.add(n.id); });
    localStorage.setItem('catflix.shownNotifs', JSON.stringify([...shown].slice(-300)));
  }
}

// ---------- Başlatma ----------
window.addEventListener('scroll', () => topbar.classList.toggle('solid', window.scrollY > 30), { passive: true });
window.addEventListener('hashchange', router);
store.on('auth', () => { renderChrome(); });
store.on('profile', () => { renderChrome(); });
store.on('profiles', () => renderChrome());
store.on('catalog', () => refreshNotifs());
window.addEventListener('catflix:settings', () => { if (hasKey()) genres().catch(() => {}); });

(async function boot() {
  try { await store.init(); } catch (e) { console.error(e); }
  if (store.backendError) toast(store.backendError, 'err');
  renderChrome();
  if (hasKey()) genres().catch(() => {});
  router();
  setTimeout(() => $('#splash').classList.add('out'), 250);
  setTimeout(() => $('#splash')?.remove(), 900);
  // Uygulama kapanırken profil verisini kaydet
  window.addEventListener('pagehide', () => store.flush());
  document.addEventListener('visibilitychange', () => { if (document.hidden) store.flush(); });
})();

export { router, refreshNotifs };
export const appSettings = settings;

footer.addEventListener('click', (e) => { if (e.target.closest('[data-install]')) { e.preventDefault(); import('./ui/install.js').then((m) => m.showInstall(true)); } });

// TV'ye Bağlan (LG webOS): düğme, bağlantı ve kumanda
import('./ui/tvcast.js').then((m) => m.initCast(topbar)).catch(() => {});

// Ana ekrana ekleme önerisi
import('./ui/install.js').then((m) => { m.autoSuggest(); window.__catflixInstall = m; }).catch(() => {});

// Güncellemelerin tarayıcı önbelleğine takılmadan hemen görünmesi için
if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
}
