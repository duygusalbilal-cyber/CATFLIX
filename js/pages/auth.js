// Giriş, kayıt ve şifre sıfırlama
import { store } from '../core/store.js';
import { esc, icon, toast } from '../core/utils.js';

export async function render(view, { mode }, query) {
  const destination = /^#\/(?!\/)/.test(query.r || '') ? query.r : '';
  if (store.backendError) {
    view.innerHTML = `<div class="auth-wrap"><section class="auth-card">
      <h1>Bulut hesabı kullanılamıyor</h1><p role="status">${esc(store.backendError)}</p>
      <button class="btn btn-red" data-retry>Yeniden bağlan</button>
      <a class="btn btn-outline" href="#/">Misafir olarak göz at</a>
    </section></div>`;
    view.querySelector('[data-retry]').onclick = () => location.reload();
    return;
  }
  if (store.user && mode !== 'reset') { location.hash = destination ? destination : '#/profiller'; return; }
  const local = store.mode === 'local';
  const banner = local ? `<div class="mode-banner">${icon('warn')}<div><b>Bu tarayıcıya özel hesap</b><br>Profiller ve listeler bu tarayıcıda saklanır. Ortak cihazlarda tarayıcı verilerine erişebilen kişiler bu verilere de erişebilir. E-posta ile şifre kurtarma, Firebase bulut hesaplarında kullanılabilir.</div></div>` : '';
  const T = {
    login: ['Giriş Yap', 'Kaldığın yerden izlemeye devam et.'],
    register: ['Hesap Oluştur', 'CATFLIX\'e katıl, listeni ve profillerini oluştur.'],
    reset: ['Şifre Sıfırlama', local ? 'Bu tarayıcıdaki hesabının mevcut şifresiyle yeni bir şifre belirle.' : 'E-posta adresine şifre sıfırlama bağlantısı gönderelim.'],
  }[mode];
  view.innerHTML = `<div class="auth-wrap"><form class="auth-card" novalidate>
    <a class="logo" href="#/" style="margin-bottom:22px"><img src="assets/logo-mark.png" alt="" width="34" height="34"><span class="brand-word" style="font-size:26px"><b>CAT</b><i>FLIX</i></span></a>
    <h1>${T[0]}</h1><p class="sub">${T[1]}</p>
    ${banner}
    ${mode === 'register' ? '<div class="field"><label for="f-name">Kullanıcı adı</label><input class="input" id="f-name" name="name" autocomplete="nickname" required maxlength="30"></div>' : ''}
    <div class="field"><label for="f-email">E-posta</label><input class="input" id="f-email" name="email" type="email" autocomplete="email" required></div>
    ${mode === 'reset' && local ? '<div class="field"><label for="f-current">Mevcut şifre</label><input class="input" id="f-current" name="current" type="password" autocomplete="current-password" required></div>' : ''}
    ${mode !== 'reset' || local ? `<div class="field"><label for="f-pass">${mode === 'reset' ? 'Yeni şifre' : 'Şifre'}</label><input class="input" id="f-pass" name="pass" type="password" autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}" required minlength="6"></div>` : ''}
    ${mode === 'register' ? '<div class="field"><label for="f-pass2">Şifre (tekrar)</label><input class="input" id="f-pass2" name="pass2" type="password" autocomplete="new-password" required minlength="6"></div>' : ''}
    <div class="form-error" data-err role="alert"></div>
    <button class="btn btn-red" style="width:100%" type="submit">${mode === 'login' ? 'Giriş Yap' : mode === 'register' ? 'Kayıt Ol' : local ? 'Şifreyi Yenile' : 'Sıfırlama bağlantısı gönder'}</button>
    <p style="margin:18px 0 0;color:var(--text-2);font-size:14px;text-align:center">
      ${mode === 'login' ? `<a class="link" href="#/sifre">${local ? 'Şifremi değiştir' : 'Şifremi unuttum'}</a><br><br>CATFLIX'te yeni misin? <a class="link" href="#/kayit${query.r ? '?r=' + encodeURIComponent(query.r) : ''}">Hemen kayıt ol</a>` : mode === 'register' ? `Zaten hesabın var mı? <a class="link" href="#/giris">Giriş yap</a>` : '<a class="link" href="#/giris">Girişe dön</a>'}
    </p>
  </form></div>`;
  const form = view.querySelector('form');
  const err = view.querySelector('[data-err]');
  form.onsubmit = async (e) => {
    e.preventDefault();
    err.textContent = '';
    const f = Object.fromEntries(new FormData(form));
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email || '')) return (err.textContent = 'Geçerli bir e-posta adresi girin.');
    if (f.pass !== undefined && f.pass.length < 6) return (err.textContent = 'Şifre en az 6 karakter olmalı.');
    if (mode === 'register') {
      if (!f.name?.trim()) return (err.textContent = 'Kullanıcı adı gerekli.');
      if (f.pass !== f.pass2) return (err.textContent = 'Şifreler eşleşmiyor.');
    }
    const btn = form.querySelector('[type=submit]'); btn.disabled = true;
    try {
      if (mode === 'login') { await store.login(f.email, f.pass); toast(`Hoş geldin, ${store.user.displayName}`, 'ok'); }
      else if (mode === 'register') { await store.register(f.name.trim(), f.email, f.pass); toast('Hesabın oluşturuldu', 'ok'); }
      else {
        const r = await store.resetPassword(f.email, f.pass, f.current);
        toast(r === 'SENT' ? 'Şifre sıfırlama bağlantısı e-postana gönderildi' : 'Şifren yenilendi, giriş yapabilirsin', 'ok');
        location.hash = '#/giris'; return;
      }
      location.hash = store.profiles.length > 1 ? '#/profiller' : destination ? destination : '#/';
    } catch (ex) { err.textContent = ex.message; }
    btn.disabled = false;
  };
  view.querySelector('input')?.focus();
}
