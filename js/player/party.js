// Birlikte izleme odası ve uyku zamanlayıcısı (HTML5/HLS ve YouTube oynatıcıları için ortak)
// Mesajlar js/tv/relay.js köprüsünden geçer; yalnızca video kimliği, konum, takma ad ve sohbet yazısı taşınır.
import { esc, icon, html, toast } from '../core/utils.js';

const NAME = 'catflix.odaAd';
const ID = Math.random().toString(36).slice(2, 10);
const st = { code: '', rel: null, ad: null, media: null, people: new Map(), chat: [], unread: 0, remoteUntil: 0, hb: 0, lastTold: 0 };
const listeners = new Set();
const emit = () => listeners.forEach((f) => { try { f(); } catch {} });
export const partyOn = () => !!st.code;
export const myName = () => { try { return localStorage.getItem(NAME) || ''; } catch { return ''; } };
const newCode = () => { const a = 'ABCDEFGHJKLMNPRSTUVYZ23456789', r = crypto.getRandomValues(new Uint8Array(8)); return [...r].map((x) => a[x % a.length]).join(''); };
const link = () => location.origin + location.pathname + '#/oda/' + st.code;

function relay() {
  if (window.CFRelay) return Promise.resolve(window.CFRelay);
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'js/tv/relay.js'; s.onload = () => res(window.CFRelay); s.onerror = rej; document.head.append(s); });
}
const send = (o) => st.rel?.send('oda', { ...o, id: ID, name: myName() || 'Misafir' });

export async function join(code, name) {
  try { localStorage.setItem(NAME, name.trim().slice(0, 20) || 'Misafir'); } catch {}
  leave(true);
  const R = await relay();
  st.code = (code || newCode()).toUpperCase(); st.people = new Map(); st.chat = []; st.media = null;
  let hi = false;
  st.rel = R.connect({ code: st.code, role: 'party', onState: (on) => { if (on && !hi) { hi = true; send({ k: 'hello' }); if (st.ad) told(); } emit(); }, onMessage: (_, o) => take(o) });
  clearInterval(st.hb);
  st.hb = setInterval(() => { send({ k: 'ping', ...(st.ad && lead() ? now() : {}) }); for (const [i, p] of st.people) if (Date.now() - p.t > 15000) { st.people.delete(i); emit(); } }, 4000);
  emit(); return st.code;
}
export function leave(quiet) {
  if (!st.code) return;
  send({ k: 'bye' }); const r = st.rel; setTimeout(() => r?.close(), 400);
  clearInterval(st.hb); st.code = ''; st.rel = null; st.people.clear(); st.media = null; emit();
  if (!quiet) toast('Odadan ayrıldın');
}
// Odadaki en küçük kimlik "saat" olur; herkes onun konumuna göre düzeltir. Oynat/duraklat/sar komutunu herkes verebilir.
const lead = () => ![...st.people].some(([i, p]) => p.key && p.key === keyOf(st.ad?.media()) && i < ID);
const keyOf = (m) => (m ? m.yt || m.url || m.title : '');
const now = () => ({ t: st.ad.time(), p: st.ad.paused(), key: keyOf(st.ad.media()) });
function told() { const m = st.ad?.media(); if (!m) return; st.media = m; send({ k: 'media', m, ...now() }); }

function take(o) {
  if (!o || o.id === ID || !st.code) return;
  const nm = String(o.name || 'Misafir').slice(0, 20);
  if (o.k === 'bye') { if (st.people.delete(o.id)) note(nm + ' ayrıldı'); emit(); return; }
  if (!st.people.has(o.id)) { note(nm + ' katıldı'); if (o.k !== 'hello') send({ k: 'ping' }); }
  st.people.set(o.id, { name: nm, t: Date.now(), key: o.key || st.people.get(o.id)?.key });
  if (o.k === 'hello') { send({ k: 'ping' }); if (st.ad && lead()) setTimeout(told, 300); }
  if (o.k === 'chat') { st.chat.push({ name: nm, x: String(o.x || '').slice(0, 300) }); st.chat = st.chat.slice(-60); st.unread++; bubble(nm, o.x); }
  if (o.k === 'media' && o.m) { if (keyOf(o.m) !== keyOf(st.ad?.media())) openRemote(o.m, o.t, nm); st.media = o.m; }
  if (o.k === 'act' || (o.k === 'ping' && o.key && o.id < ID)) follow(o);
  emit();
}
function follow(o) {
  const a = st.ad; if (!a || o.key !== keyOf(a.media())) return;
  if (o.k === 'ping' && Date.now() - st.lastTold < 3000) return; // kendi komutumuz yeni gitti, eski konum onu ezmesin
  if (o.p === a.paused() && (a.live() || Math.abs(a.time() - o.t) <= (o.k === 'act' ? 1 : 2.5))) return; // zaten uyumlu
  if (o.k === 'ping' && !o.p && a.paused() && !st.want && Date.now() - (a.stopAt || 0) < 1500) return; // az önce burada duraklatıldı
  st.remoteUntil = Date.now() + 900; st.want = !o.p; a.exp = { p: o.p, t: o.t, z: performance.now() };
  if (!a.live() && Math.abs(a.time() - o.t) > (o.k === 'act' ? 1 : 2.5)) a.seek(o.t);
  if (o.p !== a.paused()) {
    if (o.p) a.pause(); else { a.play(); setTimeout(() => { if (st.ad === a && a.paused() && !o.p) toast('Başlatmak için oynat düğmesine dokun'); }, 1500); }
    if (o.k === 'act') note(`${o.name} ${o.p ? 'duraklattı' : 'oynattı'}`);
  } else if (o.k === 'act') note(`${o.name} videoyu sardı`);
}
async function openRemote(m, t, nm) {
  if (m.local) { note(`${nm} kendi cihazından “${m.title}” oynatıyor. Aynı dosyayı “Kendi videonu oynat”tan aç.`); return; }
  if (!(m.yt && /^[\w-]{6,20}$/.test(m.yt)) && !/^https:\/\//.test(m.url || '')) return;
  st.remoteOpen = true; st.ad?.close();
  try {
    if (m.yt) (await import('./ytplayer.js')).openYouTube({ id: m.yt, title: m.title, channel: m.sub || '', startAt: t || 0, noCast: true });
    else (await import('./player.js')).openPlayer({ src: { url: m.url, format: m.format || 'auto' }, title: m.title, subtitle: m.sub || '', live: m.live ? 'auto' : false, startAt: t || 0, noCast: true });
    note(`${nm} “${m.title}” açtı`);
  } finally { setTimeout(() => { st.remoteOpen = false; }, 0); }
}

/* ---------- Ekran bildirimleri ---------- */
const host = () => st.ad?.root || document.body;
function note(x) { if (!st.code) return; const n = html(`<div class="oda-not">${esc(x)}</div>`); host().append(n); setTimeout(() => n.remove(), 3500); }
function bubble(nm, x) { if (document.querySelector('.oda-panel')) return; const n = html(`<div class="oda-not soz"><b>${esc(nm)}</b> ${esc(x)}</div>`); host().append(n); setTimeout(() => n.remove(), 6000); }

/* ---------- Uyku ---------- */
const sl = { at: 0, end: false, iv: 0 };
export const sleepAtEnd = () => { if (!sl.end) return false; sl.end = false; dark(); return true; };
function dark() {
  const a = st.ad; sl.at = 0; clearInterval(sl.iv); sl.iv = 0; if (!a) return;
  if (st.code) st.remoteUntil = Date.now() + 1500;
  a.pause(); const d = html(`<div class="uyku-ek"><div><b>İyi geceler</b><p>Video durduruldu.</p><button class="btn btn-red">Devam et</button></div></div>`);
  d.querySelector('button').onclick = () => { d.remove(); a.play(); }; a.root.append(d); emit();
}
function setSleep(v) {
  sl.end = v === 'end'; sl.at = +v ? Date.now() + v * 6e4 : 0; clearInterval(sl.iv);
  if (sl.at) sl.iv = setInterval(() => { const k = sl.at - Date.now(); if (k <= 12000 && k > 0) st.ad?.volume?.(k / 12000); if (k <= 0) { dark(); st.ad?.volume?.(1); } }, 1000);
  toast(v === 'end' ? 'Bu video bitince duracak' : +v ? `${v} dakika sonra duracak` : 'Uyku zamanlayıcısı kapandı'); emit();
}

/* ---------- Panel ---------- */
function panel(root, kind) {
  const old = root.querySelector('.oda-panel'); if (old) { const k = old.dataset.k; old._off(); old.remove(); if (k === kind) return; }
  const p = html(`<div class="oda-panel p-menu" data-k="${kind}"></div>`); root.append(p); ['click', 'pointerdown', 'dblclick', 'keydown', 'touchstart', 'touchend'].forEach((e) => p.addEventListener(e, (x) => x.stopPropagation()));
  const draw = () => {
    if (kind === 'uyku') {
      p.innerHTML = `<h4>Uyku zamanlayıcısı</h4>${sl.at ? `<p class="oda-s">${Math.max(1, Math.ceil((sl.at - Date.now()) / 6e4))} dakika kaldı</p>` : ''}<div class="oda-b">${[[15, '15 dk'], [30, '30 dk'], [45, '45 dk'], [60, '60 dk'], [90, '90 dk'], ['end', 'Bitince dur'], [0, 'Kapat']].map(([v, t]) => `<button data-u="${v}" class="${v === 'end' && sl.end ? 'on' : ''}">${t}</button>`).join('')}</div>`;
      p.querySelectorAll('[data-u]').forEach((b) => (b.onclick = () => { setSleep(b.dataset.u); p._off(); p.remove(); })); return;
    }
    if (!st.code) {
      p.innerHTML = `<h4>Birlikte izle</h4><p class="oda-s">Oda kur, bağlantıyı gönder. Oynatma, duraklatma ve sarma herkeste aynı anda olur.</p><form><input class="input" name="n" maxlength="20" placeholder="Adın" value="${esc(myName())}" required><button class="btn btn-red btn-sm">Oda kur</button></form>`;
      p.querySelector('form').onsubmit = async (e) => { e.preventDefault(); const b = e.target.querySelector('button'); b.disabled = true; try { await join('', e.target.n.value); told(); draw(); } catch { b.disabled = false; toast('Odaya bağlanılamadı', 'err'); } }; return;
    }
    st.unread = 0; const v = p.querySelector('[name=x]')?.value || '', foc = document.activeElement?.name === 'x';
    p.innerHTML = `<h4>Oda ${esc(st.code)}</h4><p class="oda-s">${st.rel?.online() ? `Sen${[...st.people.values()].map((x) => ', ' + esc(x.name)).join('')}` : 'Bağlanıyor…'}</p><div class="oda-b"><button data-pay>Bağlantıyı paylaş</button><button data-out>Odadan ayrıl</button></div>
      <div class="oda-c">${st.chat.map((c) => `<p><b>${esc(c.name)}</b> ${esc(c.x)}</p>`).join('') || '<p class="oda-s">Henüz mesaj yok.</p>'}</div><form><input class="input" name="x" maxlength="300" placeholder="Mesaj yaz" autocomplete="off"><button class="btn btn-red btn-sm">Gönder</button></form>`;
    const x = p.querySelector('[name=x]'); x.value = v; if (foc) x.focus(); const c = p.querySelector('.oda-c'); c.scrollTop = 1e6;
    p.querySelector('form').onsubmit = (e) => { e.preventDefault(); const t = x.value.trim(); if (!t) return; send({ k: 'chat', x: t }); st.chat.push({ name: 'Sen', x: t }); x.value = ''; draw(); p.querySelector('[name=x]').focus(); };
    p.querySelector('[data-out]').onclick = () => { leave(); draw(); };
    p.querySelector('[data-pay]').onclick = async () => { try { if (navigator.share) await navigator.share({ title: 'CATFLIX', text: 'Birlikte izleyelim:', url: link() }); else { await navigator.clipboard.writeText(link()); toast('Bağlantı kopyalandı'); } } catch {} };
  };
  let son = ''; const f = () => { const k = [st.code, st.chat.length, st.rel?.online(), [...st.people.values()].map((x) => x.name)].join(); if (k !== son) { son = k; if (kind === 'oda') draw(); } };
  listeners.add(f); p._off = () => listeners.delete(f); f(); if (kind === 'uyku') draw();
}

/* ---------- Oynatıcıya bağlama ---------- */
const AY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.500 10.500z"/></svg>';
const KISI = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="9" cy="8" r="3.500"/><path d="M2.500 20a6.500 6.500 0 0 1 13 0M16 4.800a3.500 3.500 0 0 1 0 6.400M18.500 14.500a6.500 6.500 0 0 1 3 5.500"/></svg>';
/** a: { root, before, media(), time(), paused(), live(), play(), pause(), seek(t), volume?(0..1), close() } */
export function attachExtras(a) {
  const u = html(`<button class="pc icon-btn oda-i" aria-label="Uyku zamanlayıcısı" title="Uyku zamanlayıcısı">${AY}</button>`), k = html(`<button class="pc icon-btn oda-i" aria-label="Birlikte izle" title="Birlikte izle">${KISI}<i hidden></i></button>`);
  a.before.before(u, k);
  u.onclick = (e) => { e.stopPropagation(); panel(a.root, 'uyku'); }; k.onclick = (e) => { e.stopPropagation(); panel(a.root, 'oda'); };
  const f = () => { u.classList.toggle('on', !!(sl.at || sl.end)); k.classList.toggle('on', !!st.code); const i = k.querySelector('i'); i.hidden = !st.unread; }; listeners.add(f); f();
  st.ad = a; if (st.code && !st.remoteOpen) setTimeout(told, 600);
  let pt = 0, pp = null, pk = '', pz = performance.now();
  const iv = setInterval(() => { // yerel oynat/duraklat/sarma algılama
    const z = performance.now(), dt = (z - pz) / 1000, t = a.time(), p = a.paused(), key = keyOf(a.media()); pz = z;
    if (st.code && st.ad === a) {
      if (pk && key !== pk) told();
      if (!p) { st.want = false; a.stopAt = 0; } else if (!a.stopAt) a.stopAt = Date.now();
      if (Date.now() < st.remoteUntil) { pz = z; pk = key; return; }
      if (a.exp) { pp = a.exp.p; pt = a.exp.t + (pp ? 0 : (z - dt * 1000 - a.exp.z) / 1000); a.exp = null; }
      if (key === pk && pp !== null && t > 0 && !(st.want && p) && (p !== pp || (!a.live() && pt > 0 && Math.abs(t - pt - (p ? 0 : dt)) > 2.2))) { st.lastTold = Date.now(); send({ k: 'act', ...now() }); }
    }
    pt = t; pp = p; pk = key;
  }, 500);
  return () => { clearInterval(iv); listeners.delete(f); a.root.querySelector('.oda-panel')?._off(); if (st.ad === a) { st.ad = null; sl.at = 0; sl.end = false; clearInterval(sl.iv); } };
}
export const partyInfo = () => ({ code: st.code, people: [...st.people.values()].map((p) => p.name), media: st.media });
export const onParty = (f) => { listeners.add(f); return () => listeners.delete(f); };
export const rejoinMedia = () => st.media && openRemote(st.media, 0, 'Oda');
