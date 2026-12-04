// CATFLIX — ortak yardımcılar, ikonlar, modal ve bildirim (toast)

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

export function debounce(fn, ms = 300) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function html(str) {
  const t = document.createElement('template');
  t.innerHTML = str.trim();
  return t.content.firstElementChild;
}

export const isMobile = () => window.matchMedia('(max-width: 899px)').matches;

// ---------- Biçimlendirme ----------
const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const DAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
export const monthName = (i) => MONTHS[i];
export const dayName = (i) => DAYS[i];

export function parseDate(s) {
  if (!s) return null;
  const [y, m, d] = String(s).slice(0, 10).split('-').map(Number);
  if (!y) return null;
  return new Date(y, (m || 1) - 1, d || 1);
}
export function fmtDate(s) {
  const d = s instanceof Date ? s : parseDate(s);
  if (!d || isNaN(d)) return '';
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}
export function fmtRuntime(min) {
  if (!min) return '';
  const h = Math.floor(min / 60), m = min % 60;
  return h ? `${h} sa ${m ? m + ' dk' : ''}`.trim() : `${m} dk`;
}
export function fmtTime(sec) {
  if (!isFinite(sec) || sec < 0) sec = 0;
  sec = Math.floor(sec);
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  const p = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(s)}` : `${m}:${p(s)}`;
}
export function timeAgo(ts) {
  const diff = (Date.now() - ts) / 1000;
  if (diff < 60) return 'az önce';
  if (diff < 3600) return `${Math.floor(diff / 60)} dk önce`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} sa önce`;
  if (diff < 86400 * 30) return `${Math.floor(diff / 86400)} gün önce`;
  return fmtDate(new Date(ts));
}
export const year = (s) => (s ? String(s).slice(0, 4) : '');
export function daysUntil(s) {
  const d = parseDate(s);
  if (!d) return null;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return Math.round((d - today) / 86400000);
}
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export const LANGS = {
  tr: 'Türkçe', en: 'İngilizce', fr: 'Fransızca', de: 'Almanca', es: 'İspanyolca', it: 'İtalyanca', ja: 'Japonca', ko: 'Korece',
  zh: 'Çince', cn: 'Kantonca', ru: 'Rusça', ar: 'Arapça', hi: 'Hintçe', pt: 'Portekizce', sv: 'İsveççe', da: 'Danca', no: 'Norveççe',
  fa: 'Farsça', pl: 'Lehçe', nl: 'Felemenkçe', el: 'Yunanca', th: 'Tayca', id: 'Endonezce', uk: 'Ukraynaca', he: 'İbranice', fi: 'Fince',
  cs: 'Çekçe', hu: 'Macarca', ro: 'Rumence', ta: 'Tamilce', te: 'Telugu dili', ml: 'Malayalam dili', tl: 'Tagalog', ms: 'Malayca',
};
export const langName = (c) => LANGS[c] || (c ? c.toUpperCase() : '');

let regionNames;
export function countryName(code) {
  try {
    regionNames ||= new Intl.DisplayNames(['tr'], { type: 'region' });
    return regionNames.of(code);
  } catch { return code; }
}

// ---------- İkonlar (özgün çizgi ikon seti) ----------
const P = {
  play: '<path d="M7 4.5v15l13-7.5z" fill="currentColor" stroke="none"/>',
  pause: '<path d="M7 4h3.5v16H7zM13.5 4H17v16h-3.5z" fill="currentColor" stroke="none"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  heart: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20z"/>',
  heartFill: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20z" fill="currentColor"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
  home: '<path d="M4 10.5L12 4l8 6.5V20h-5.5v-6h-5v6H4z"/>',
  film: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/>',
  tv: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M8 21h8M9 2.5l3 3.5 3-3.5"/>',
  live: '<circle cx="12" cy="12" r="2.5" fill="currentColor"/><path d="M7.8 16.2a6 6 0 0 1 0-8.4M16.2 7.8a6 6 0 0 1 0 8.4M5 19a10 10 0 0 1 0-14M19 5a10 10 0 0 1 0 14"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  user: '<circle cx="12" cy="8.5" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  bookmark: '<path d="M6.5 3.5h11v17l-5.5-4-5.5 4z"/>',
  star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z" fill="currentColor" stroke="none"/>',
  chevL: '<path d="M15 5l-7 7 7 7"/>',
  chevR: '<path d="M9 5l7 7-7 7"/>',
  chevD: '<path d="M6 9l6 6 6-6"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  volume: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  mute: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
  full: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
  exitFull: '<path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/>',
  rew: '<path d="M11.5 7.5L4 12l7.5 4.5zM20 7.5L12.5 12l7.5 4.5z" fill="currentColor"/>',
  fwd: '<path d="M12.5 7.5L20 12l-7.5 4.5zM4 7.5L11.5 12 4 16.5z" fill="currentColor"/>',
  back10: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4 3.5v4h4"/><text x="12" y="15.2" font-size="7.5" text-anchor="middle" fill="currentColor" stroke="none" font-family="Outfit,sans-serif" font-weight="700">10</text>',
  fwd10: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M20 3.5v4h-4"/><text x="12" y="15.2" font-size="7.5" text-anchor="middle" fill="currentColor" stroke="none" font-family="Outfit,sans-serif" font-weight="700">10</text>',
  sub: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M7 13h4M13 13h4M7 16h7"/>',
  audio: '<path d="M4 14v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="13" width="4" height="7" rx="1.5"/><rect x="17" y="13" width="4" height="7" rx="1.5"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  episodes: '<rect x="3" y="4" width="13" height="10" rx="1.5"/><path d="M19 7v10.5a1.5 1.5 0 0 1-1.5 1.5H6"/>',
  next: '<path d="M5 5l10 7-10 7z" fill="currentColor"/><path d="M18.5 5v14"/>',
  share: '<circle cx="18" cy="5.5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="18.5" r="2.5"/><path d="M8.2 10.8l7.6-4.1M8.2 13.2l7.6 4.1"/>',
  trash: '<path d="M4 7h16M9.5 7V4.5h5V7M6 7l1 13h10l1-13"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  upload: '<path d="M12 16V4M6.5 9.5L12 4l5.5 5.5M4 16v4h16v-4"/>',
  link: '<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/>',
  shield: '<path d="M12 3l7.5 3v6c0 4.5-3.2 7.8-7.5 9-4.3-1.2-7.5-4.5-7.5-9V6z"/>',
  logout: '<path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10"/>',
  warn: '<path d="M12 3.5L2.5 20h19z"/><path d="M12 10v4.5M12 17.2v.3"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5.5l3.5 2"/>',
  cast: '<path d="M2 16.1A5 5 0 0 1 5.9 20M2 12.05A9 9 0 0 1 9.95 20M2 8V6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-6"/><circle cx="2.5" cy="20" r="1" fill="currentColor"/>',
  pip: '<rect x="3" y="5" width="18" height="14" rx="2"/><rect x="12" y="11.5" width="7" height="5.5" rx="1" fill="currentColor"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  users: '<circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 5.2a3.5 3.5 0 0 1 0 6.6M18 14a6.5 6.5 0 0 1 3.5 6"/>',
  sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  key: '<circle cx="8" cy="15" r="4.5"/><path d="M11.2 11.8L20 3M16 7l3 3M14 9l2 2"/>',
  database: '<ellipse cx="12" cy="5.5" rx="7.5" ry="2.8"/><path d="M4.5 5.5v13c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8v-13M4.5 12c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8"/>',
  refresh: '<path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5"/>',
  kid: '<circle cx="12" cy="7" r="3.5"/><path d="M6 21v-3.5a6 6 0 0 1 12 0V21M9.5 13.5L12 16l2.5-2.5"/>',
  folder: '<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H10l2 2.5h7.5A1.5 1.5 0 0 1 21 9v9.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z"/>',
  drag: '<path d="M8 6h.01M8 12h.01M8 18h.01M16 6h.01M16 12h.01M16 18h.01"/>',
  up: '<path d="M6 15l6-6 6 6"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M3 3l18 18M10.6 6.1A9.6 9.6 0 0 1 12 6c6 0 9.5 6 9.5 6a16 16 0 0 1-2.8 3.4M6.6 6.6A16 16 0 0 0 2.5 12s3.5 6 9.5 6a9 9 0 0 0 4.4-1.1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
};
export function icon(name, cls = '') {
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;
}

// ---------- Toast ----------
export function toast(msg, type = '') {
  const root = document.getElementById('toast-root');
  const el = html(`<div class="toast ${type}">${type === 'err' ? icon('warn') : type === 'ok' ? icon('check') : ''}<span>${esc(msg)}</span></div>`);
  el.querySelector('svg')?.setAttribute('style', 'width:18px;height:18px;flex-shrink:0');
  root.appendChild(el);
  setTimeout(() => { el.style.transition = 'opacity .3s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 320); }, 3200);
}

// ---------- Modal ----------
let modalStack = [];
export function openModal(content, { wide = false, center = false, onClose, bare = false } = {}) {
  const root = document.getElementById('modal-root');
  const back = html(`<div class="modal-back ${center ? 'center' : ''}" role="dialog" aria-modal="true"></div>`);
  let box;
  if (bare) {
    box = typeof content === 'string' ? html(content) : content;
  } else {
    box = html(`<div class="modal ${wide ? 'wide' : ''}"><button class="modal-close" aria-label="Kapat">${icon('close')}</button></div>`);
    if (typeof content === 'string') box.insertAdjacentHTML('beforeend', content);
    else box.appendChild(content);
  }
  back.appendChild(box);
  root.appendChild(back);
  document.body.style.overflow = 'hidden';
  const close = () => {
    back.remove();
    modalStack = modalStack.filter((m) => m !== entry);
    if (!modalStack.length && !document.querySelector('.player')) document.body.style.overflow = '';
    document.removeEventListener('keydown', onKey);
    onClose?.();
  };
  const onKey = (e) => { if (e.key === 'Escape' && modalStack[modalStack.length - 1] === entry) close(); };
  document.addEventListener('keydown', onKey);
  back.addEventListener('click', (e) => { if (e.target === back) close(); });
  box.querySelector('.modal-close')?.addEventListener('click', close);
  const entry = { el: box, close };
  modalStack.push(entry);
  return entry;
}
export function closeAllModals() { [...modalStack].forEach((m) => m.close()); }

export function confirmDialog(title, text, okText = 'Onayla', danger = true) {
  return new Promise((resolve) => {
    let done = false;
    const m = openModal(`<h2>${esc(title)}</h2><p style="color:var(--text-2);line-height:1.6">${esc(text)}</p>
      <div class="modal-actions"><button class="btn btn-outline btn-sm" data-no>Vazgeç</button><button class="btn ${danger ? 'btn-red' : 'btn-primary'} btn-sm" data-yes>${esc(okText)}</button></div>`,
      { onClose: () => { if (!done) resolve(false); } });
    m.el.querySelector('[data-no]').onclick = () => m.close();
    m.el.querySelector('[data-yes]').onclick = () => { done = true; resolve(true); m.close(); };
  });
}

// Görseli küçültüp dataURL'e çevirir (yerel mod avatar/afiş yüklemeleri için)
export function resizeImage(file, max = 512, quality = 0.85) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL('image/jpeg', quality));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

export function dataURLtoBlob(d) {
  const [h, b] = d.split(',');
  const mime = h.match(/:(.*?);/)[1];
  const bin = atob(b); const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

export async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Basit lazy-load: data-src içeren görselleri görünür olunca yükler
const io = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    const img = e.target; io.unobserve(img);
    img.src = img.dataset.src; delete img.dataset.src;
  }
}, { rootMargin: '300px 600px' }) : null;
export function lazy(root) {
  $$('img[data-src]', root).forEach((img) => {
    img.addEventListener('load', () => img.classList.add('loaded'), { once: true });
    img.addEventListener('error', () => {
      const w = img.closest('.poster-wrap');
      if (w && !w.querySelector('.noimg')) { const d = document.createElement('div'); d.className = 'noimg'; const sp = document.createElement('span'); sp.textContent = img.alt || ''; d.appendChild(sp); w.prepend(d); }
      img.remove();
    }, { once: true });
    if (io) io.observe(img); else { img.src = img.dataset.src; }
  });
}

// Avatarlar — kullanıcıların seçebileceği özgün, kod ile çizilmiş kedi avatarları
const AV_COLORS = [['#e5182b', '#ff6b6b'], ['#f5b942', '#ff8a3d'], ['#3ccf7a', '#1f9e8f'], ['#4aa3ff', '#6b5bff'], ['#c85bff', '#ff5bb0'], ['#ff7a3d', '#e5182b'], ['#2ad4d4', '#4aa3ff'], ['#9aa0b4', '#4b5063']];
export function avatarSVG(i = 0) {
  const [a, b] = AV_COLORS[i % AV_COLORS.length];
  const eye = ['<circle cx="38" cy="56" r="5"/><circle cx="62" cy="56" r="5"/>', '<path d="M32 56q6-6 12 0M56 56q6-6 12 0" stroke="#111" stroke-width="4" fill="none" stroke-linecap="round"/>', '<rect x="32" y="52" width="12" height="8" rx="3"/><rect x="56" y="52" width="12" height="8" rx="3"/>', '<circle cx="38" cy="56" r="7"/><circle cx="62" cy="56" r="7"/><circle cx="40" cy="54" r="2" fill="#fff"/><circle cx="64" cy="54" r="2" fill="#fff"/>'][i % 4];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="100" height="100" fill="url(#g)"/><path d="M20 44 L26 16 L42 32 Q50 30 58 32 L74 16 L80 44 Q86 60 80 72 Q70 90 50 90 Q30 90 20 72 Q14 60 20 44Z" fill="#fff" opacity=".92"/><g fill="#111">${eye}</g><path d="M46 66 h8 l-4 4z" fill="#ff6b8a"/><path d="M50 70 q-4 5 -9 3 M50 70 q4 5 9 3" stroke="#111" stroke-width="2" fill="none" stroke-linecap="round"/></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
export const AVATAR_COUNT = 8;
export function avatarSrc(av) {
  if (!av) return avatarSVG(0);
  if (String(av).startsWith('av:')) return avatarSVG(Number(av.slice(3)) || 0);
  return av;
}
