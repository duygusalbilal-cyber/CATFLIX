// Kurulum ve ayarlar: TMDB / OMDb anahtarları, Firebase yapılandırması
import { settings } from '../core/config.js';
import { validateKey, genres } from '../core/tmdb.js';
import { store } from '../core/store.js';
import { esc, icon, toast } from '../core/utils.js';

export async function render(view) {
  const s = settings.raw;
  const fbc = settings.firebase;
  const remoteKey = !!store.config.tmdbKey;
  view.innerHTML = `<div class="page"><div class="setup">
    <h1 class="page-title">Kurulum ve Ayarlar</h1>
    <p class="page-sub">CATFLIX'in film bilgileri, kullanıcı hesapları ve yayın özellikleri buradan bağlanır. API anahtarları GitHub koduna yazılmaz; yalnızca bu tarayıcıda${store.user?.isAdmin ? ' veya yönetici panelinden tüm kullanıcılar için Firestore\'da' : ''} saklanır.</p>

    <div class="info-card">
      <h3>${icon('film')} 1. TMDB film ve dizi verisi ${settings.tmdbKey ? '<span class="pill green">Bağlı</span>' : '<span class="pill red">Gerekli</span>'}</h3>
      <ol class="steps">
        <li><a class="link" href="https://www.themoviedb.org/signup" target="_blank" rel="noopener">themoviedb.org</a> üzerinde ücretsiz hesap açın.</li>
        <li>Hesap Ayarları → <b>API</b> bölümünden "API Anahtarı (v3)" ya da "API Okuma Erişim Jetonu" alın.</li>
        <li>Anahtarı aşağıya yapıştırıp kaydedin. ${remoteKey ? '<br><span class="pill green">Yönetici tarafından genel anahtar tanımlı — kendi anahtarınızı girmeniz gerekmez.</span>' : ''}</li>
      </ol>
      <div class="field"><label>TMDB API anahtarı veya okuma jetonu</label><input class="input" data-tmdb type="password" autocomplete="off" placeholder="ör. 8f3c…" value="${esc(s.tmdbKey || '')}"></div>
      <div class="filters"><button class="btn btn-red btn-sm" data-save-tmdb>${icon('check')} Kaydet ve doğrula</button>${s.tmdbKey ? '<button class="btn btn-outline btn-sm" data-clear-tmdb>Anahtarı sil</button>' : ''}<button class="btn btn-outline btn-sm" data-show>${icon('eye')} Göster</button></div>
      <p class="note">TMDB yalnızca film/dizi bilgisi ve görselleri sağlar; filmlerin tamamını yayınlama hakkı vermez. Video içerikleri için lisanslı kaynak veya yetkili sağlayıcı gerekir.</p>
    </div>

    <div class="info-card">
      <h3>${icon('star')} 2. Gerçek IMDb puanı (isteğe bağlı) ${settings.omdbKey ? '<span class="pill green">Bağlı</span>' : '<span class="pill">Kapalı</span>'}</h3>
      <p class="note" style="margin:0 0 12px">TMDB, IMDb puanı vermez. <a class="link" href="https://www.omdbapi.com/apikey.aspx" target="_blank" rel="noopener">OMDb API</a> anahtarı girerseniz detay sayfalarında gerçek IMDb puanı gösterilir; girilmezse puanlar "TMDB" etiketiyle gösterilir.</p>
      <div class="field"><label>OMDb API anahtarı</label><input class="input" data-omdb type="password" autocomplete="off" value="${esc(s.omdbKey || '')}"></div>
      <button class="btn btn-outline btn-sm" data-save-omdb>${icon('check')} Kaydet</button>
    </div>

    <div class="info-card">
      <h3>${icon('database')} 3. Firebase (bulut hesaplar) ${store.mode === 'firebase' ? '<span class="pill green">Etkin</span>' : '<span class="pill gold">Yerel mod</span>'}</h3>
      <p class="note" style="margin:0 0 12px">Firebase bağlanmadan CATFLIX <b>Yerel mod</b>da çalışır: hesaplar, profiller ve listeler yalnızca bu tarayıcıda saklanır, şifre sıfırlama e-postası gönderilemez. Gerçek çok kullanıcılı sistem için Firebase projenizin web yapılandırmasını yapıştırın (veya <span class="code">js/firebase-config.js</span> dosyasına yazın). Kurulum adımları README dosyasındadır.</p>
      <div class="field"><label>Firebase web yapılandırması (JSON veya firebaseConfig nesnesi)</label><textarea class="textarea" data-fb rows="7" placeholder='{"apiKey":"…","authDomain":"…","projectId":"…","storageBucket":"…","messagingSenderId":"…","appId":"…"}'>${s.firebase ? esc(JSON.stringify(s.firebase, null, 2)) : ''}</textarea></div>
      <div class="filters"><button class="btn btn-outline btn-sm" data-save-fb>${icon('check')} Kaydet ve yeniden başlat</button>${s.firebase ? '<button class="btn btn-danger btn-sm" data-clear-fb>Firebase\'i kaldır (yerel moda dön)</button>' : ''}</div>
      ${fbc && store.mode !== 'firebase' ? `<p class="note" style="color:#ff8a94">Firebase yapılandırması var ancak bağlanılamadı: ${esc(store.backendError || 'bilinmeyen hata')}</p>` : ''}
    </div>
  </div></div>`;

  const inp = view.querySelector('[data-tmdb]');
  view.querySelector('[data-show]').onclick = () => { inp.type = inp.type === 'password' ? 'text' : 'password'; };
  view.querySelector('[data-save-tmdb]').onclick = async (e) => {
    const key = inp.value.trim();
    if (!key) return toast('Anahtar boş olamaz', 'err');
    e.target.disabled = true;
    try {
      if (!(await validateKey(key))) throw new Error('Anahtar doğrulanamadı');
      settings.set({ tmdbKey: key });
      sessionStorage.clear();
      await genres().catch(() => {});
      toast('TMDB bağlandı', 'ok');
      location.hash = '#/';
    } catch (err) { toast('TMDB anahtarı geçersiz veya bağlantı kurulamadı', 'err'); }
    e.target.disabled = false;
  };
  view.querySelector('[data-clear-tmdb]')?.addEventListener('click', () => { settings.set({ tmdbKey: '' }); toast('Anahtar silindi'); render(view); });
  view.querySelector('[data-save-omdb]').onclick = () => { settings.set({ omdbKey: view.querySelector('[data-omdb]').value.trim() }); toast('Kaydedildi', 'ok'); render(view); };
  view.querySelector('[data-save-fb]').onclick = () => {
    const raw = view.querySelector('[data-fb]').value.trim();
    if (!raw) return toast('Yapılandırma boş', 'err');
    let cfg;
    try {
      const body = raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)
        .replace(/([{,]\s*)([A-Za-z_]\w*)\s*:/g, '$1"$2":').replace(/'/g, '"').replace(/,\s*}/g, '}');
      cfg = JSON.parse(body);
    } catch { return toast('Yapılandırma okunamadı. JSON biçiminde yapıştırın.', 'err'); }
    if (!cfg.apiKey || !cfg.projectId) return toast('apiKey ve projectId zorunludur', 'err');
    settings.set({ firebase: cfg });
    toast('Kaydedildi, yeniden başlatılıyor…', 'ok');
    setTimeout(() => location.reload(), 700);
  };
  view.querySelector('[data-clear-fb]')?.addEventListener('click', () => { settings.set({ firebase: null }); location.reload(); });
}
