// "Ana ekrana ekle": CATFLIX'i uygulama gibi (tam ekran, adres çubuğu olmadan) açmak için yönlendirme.
// iPhone/iPad Safari'de otomatik yükleme penceresi yoktur; adımlar gösterilir. Android/Chrome'da yükleme penceresi açılır.
import { icon } from '../core/utils.js';

const KEY = 'catflix.install';
let deferred = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; });

export const APK_URL = 'https://github.com/duygusalbilal-cyber/CATFLIX/releases/download/android/CATFLIX.apk';
export const inApp = () => /CatflixApp\//.test(navigator.userAgent);
export const isStandalone = () => inApp() || matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isAndroid = () => /android/i.test(navigator.userAgent);
const isDesktop = () => !isIOS() && !isAndroid() && !/mobile/i.test(navigator.userAgent);
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const state = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
const save = (s) => { try { localStorage.setItem(KEY, JSON.stringify({ ...state(), ...s })); } catch {} };

export const canInstall = () => !isStandalone();

export function showInstall(force = false) {
  if (isStandalone() || document.querySelector('.cf-install')) return;
  if (!force && !isIOS() && !isAndroid() && !deferred) return;
  const ios = isIOS(), android = isAndroid(), desktop = isDesktop();
  const el = document.createElement('div');
  el.className = 'cf-install';
  el.innerHTML = `<div class="cf-ins-card" role="dialog" aria-label="CATFLIX'i ana ekrana ekle">
    <button class="cf-ins-x" aria-label="Kapat">${icon('close')}</button>
    <div class="cf-ins-head"><img src="assets/icon.png" alt=""><div><b>${desktop ? 'CATFLIX\'i bilgisayarına yükle' : android ? 'CATFLIX Android uygulaması' : 'CATFLIX\'i uygulama gibi kullan'}</b><small>${desktop ? 'Kendi penceresinde, masaüstü ve Başlat menüsü simgesiyle açılır.' : android ? 'Tam ekran, adres çubuğu olmadan; tek dokunuşla gir.' : 'Ana ekranına ekle: tam ekran açılır, adres çubuğu olmaz, tek dokunuşla girersin.'}</small></div></div>
    ${ios ? `<ol class="cf-ins-steps">
      <li>Safari'nin altındaki <span class="cf-ins-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg></span> <b>Paylaş</b> düğmesine dokun.</li>
      <li>Açılan listede aşağı kaydırıp <b>Ana Ekrana Ekle</b>'yi seç.</li>
      <li>Sağ üstteki <b>Ekle</b>'ye dokun. CATFLIX kedisi ana ekranında!</li></ol>
      <p class="cf-ins-note">Paylaş düğmesi Safari'nin adres çubuğundadır; Chrome kullanıyorsan aynı adımlar adres çubuğundaki paylaş simgesindedir.</p>`
      : android ? `<a class="btn btn-red cf-ins-go" href="${APK_URL}" download>${icon('down')} APK'yı indir (0,7 MB)</a>
        <p class="cf-ins-note">İndirdikten sonra dosyaya dokun. "Bilinmeyen uygulamalar" izni sorulursa tarayıcına izin ver. ${deferred ? 'İstersen <a href="#" class="link" data-pwa>ana ekrana kısayol olarak da ekleyebilirsin</a>.' : ''}</p>`
      : deferred ? `<button class="btn btn-red cf-ins-go">${icon('plus')} ${desktop ? 'Bilgisayara yükle' : 'Ana ekrana ekle'}</button>`
      : `<ol class="cf-ins-steps"><li><b>Chrome</b> ya da <b>Edge</b> ile bu sayfayı aç.</li><li>Adres çubuğunun sağındaki <b>Yükle</b> simgesine (⊕ / bilgisayar ekranı simgesi) tıkla.</li><li><b>Yükle</b>'ye bas. CATFLIX masaüstünde ve Başlat menüsünde görünür.</li></ol>`}
  </div>`;
  document.body.appendChild(el);
  const close = () => { el.classList.add('out'); setTimeout(() => el.remove(), 300); save({ dismissed: Date.now() }); };
  el.querySelector('.cf-ins-x').onclick = close;
  el.addEventListener('click', (e) => { if (e.target === el) close(); });
  el.querySelector('[data-pwa]')?.addEventListener('click', (e) => { e.preventDefault(); deferred?.prompt(); });
  el.querySelector('button.cf-ins-go')?.addEventListener('click', async () => {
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
