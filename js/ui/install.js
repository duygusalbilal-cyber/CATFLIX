// "Ana ekrana ekle": CATFLIX'i uygulama gibi (tam ekran, adres çubuğu olmadan) açmak için yönlendirme.
// iPhone/iPad Safari'de otomatik yükleme penceresi yoktur; adımlar gösterilir. Android/Chrome'da yükleme penceresi açılır.
import { icon } from '../core/utils.js';

const KEY = 'catflix.install';
let deferred = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; });

export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const state = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
const save = (s) => { try { localStorage.setItem(KEY, JSON.stringify({ ...state(), ...s })); } catch {} };

export const canInstall = () => !isStandalone() && (isIOS() || !!deferred);

export function showInstall(force = false) {
  if (isStandalone() || document.querySelector('.cf-install')) return;
  if (!force && !isIOS() && !deferred) return;
  const ios = isIOS();
  const el = document.createElement('div');
  el.className = 'cf-install';
  el.innerHTML = `<div class="cf-ins-card" role="dialog" aria-label="CATFLIX'i ana ekrana ekle">
    <button class="cf-ins-x" aria-label="Kapat">${icon('close')}</button>
    <div class="cf-ins-head"><img src="assets/icon.png" alt=""><div><b>CATFLIX'i uygulama gibi kullan</b><small>Ana ekranına ekle: tam ekran açılır, adres çubuğu olmaz, tek dokunuşla girersin.</small></div></div>
    ${ios ? `<ol class="cf-ins-steps">
      <li>Safari'nin altındaki <span class="cf-ins-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg></span> <b>Paylaş</b> düğmesine dokun.</li>
      <li>Açılan listede aşağı kaydırıp <b>Ana Ekrana Ekle</b>'yi seç.</li>
      <li>Sağ üstteki <b>Ekle</b>'ye dokun. CATFLIX kedisi ana ekranında!</li></ol>
      <p class="cf-ins-note">Paylaş düğmesi Safari'nin adres çubuğundadır; Chrome kullanıyorsan aynı adımlar adres çubuğundaki paylaş simgesindedir.</p>`
      : `<button class="btn btn-red cf-ins-go">${icon('plus')} Ana ekrana ekle</button>`}
  </div>`;
  document.body.appendChild(el);
  const close = () => { el.classList.add('out'); setTimeout(() => el.remove(), 300); save({ dismissed: Date.now() }); };
  el.querySelector('.cf-ins-x').onclick = close;
  el.addEventListener('click', (e) => { if (e.target === el) close(); });
  el.querySelector('.cf-ins-go')?.addEventListener('click', async () => {
    if (!deferred) return close();
    deferred.prompt();
    const r = await deferred.userChoice.catch(() => null);
    deferred = null;
    if (r?.outcome === 'accepted') save({ installed: Date.now() });
    close();
  });
}

// Kendiliğinden öneri: ikinci ziyaretten itibaren, biraz gezindikten sonra; kapatılırsa 10 gün sormaz
export function autoSuggest() {
  if (isStandalone()) return;
  const s = state();
  const visits = (s.visits || 0) + 1;
  save({ visits });
  if (visits < 2 || s.installed || (s.dismissed && Date.now() - s.dismissed < 10 * 864e5)) return;
  setTimeout(() => { if (!document.querySelector('.player, .cf-intro, .modal-back')) showInstall(); }, 25000);
}
