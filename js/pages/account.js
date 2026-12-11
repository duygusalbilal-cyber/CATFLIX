// Hesabım: kullanıcı bilgileri, profil tercihleri, izleme geçmişi, oturum
import { store } from '../core/store.js';
import { esc, icon, avatarSrc, toast, confirmDialog, fmtDate } from '../core/utils.js';
import { introPrefs, playIntro } from '../ui/intro.js';

export async function render(view) {
  if (!store.user) { location.hash = '#/giris?r=%23%2Fhesap'; return; }
  const u = store.user, p = store.profile;
  view.innerHTML = `<div class="page"><div class="setup" style="max-width:860px">
    <h1 class="page-title">Hesabım</h1>
    <p class="page-sub">Üyelik bilgilerin ve profillerin</p>
    <div class="info-card"><h3>${icon('user')} Üyelik</h3><dl class="kv">
      <dt>Kullanıcı adı</dt><dd>${esc(u.displayName)}</dd>
      <dt>E-posta</dt><dd>${esc(u.email)} ${store.mode === 'firebase' ? (u.emailVerified ? '<span class="pill green">Doğrulandı</span>' : '<span class="pill gold">Doğrulanmadı</span>') : ''}</dd>
      <dt>Rol</dt><dd>${u.isAdmin ? '<span class="pill red">Yönetici</span>' : 'Üye'}</dd>
      <dt>Profiller</dt><dd>${store.profiles.length} / 5</dd>
    </dl>
    <div class="filters" style="margin:16px 0 0"><a class="btn btn-outline btn-sm" href="#/profiller/yonet">${icon('users')} Profilleri yönet</a><a class="btn btn-outline btn-sm" href="#/sifre">${icon('key')} Şifre değiştir / sıfırla</a>${u.isAdmin ? `<a class="btn btn-red btn-sm" href="#/admin">${icon('shield')} Yönetim paneli</a>` : ''}<button class="btn btn-outline btn-sm" data-export>Verilerimi indir</button><button class="btn btn-danger btn-sm" data-logout>${icon('logout')} Çıkış yap</button></div></div>
    ${p ? `<div class="info-card"><h3><img class="avatar" src="${esc(avatarSrc(p.avatar))}" alt=""> ${esc(p.name)} profili ${p.kids ? '<span class="pill blue">Çocuk</span>' : ''}</h3><dl class="kv">
      <dt>İzleme listesi</dt><dd>${p.watchlist.length} içerik</dd>
      <dt>Favoriler</dt><dd>${p.favorites.length} içerik</dd>
      <dt>İzleme geçmişi</dt><dd>${p.history.length} kayıt</dd>
      <dt>Puanladıkların</dt><dd>${Object.keys(p.ratings || {}).length} içerik</dd>
      <dt>Yaş sınırı</dt><dd>${p.maxAge >= 18 ? 'Tüm içerikler' : p.maxAge + ' yaş'}</dd>
      <dt>Oluşturulma</dt><dd>${fmtDate(new Date(p.createdAt))}</dd>
    </dl><div class="filters" style="margin:16px 0 0"><a class="btn btn-outline btn-sm" href="#/listem?sekme=history">${icon('clock')} Geçmişi görüntüle</a><button class="btn btn-danger btn-sm" data-clear>${icon('trash')} İzleme geçmişini temizle</button></div></div>` : ''}
    <div class="info-card"><h3>${icon('grid')} CATFLIX uygulaması</h3><p class="note" style="margin:0 0 12px">Ana ekranına ekleyerek CATFLIX'i tam ekran, uygulama gibi kullan.</p><button class="btn btn-outline btn-sm" data-install>${icon('plus')} Ana ekrana ekle</button></div>
    <div class="info-card"><h3>${icon('film')} Film açılış jeneriği</h3><p class="note" style="margin:0 0 12px">Her film başlamadan önce CATFLIX kedisi kükrer.</p>
      <label class="switch"><input type="checkbox" data-intro ${introPrefs.get().on ? 'checked' : ''}><span class="sl"></span>Jeneriği göster</label>
      <label class="switch" style="margin-left:18px"><input type="checkbox" data-introsnd ${introPrefs.get().sound ? 'checked' : ''}><span class="sl"></span>Kükreme sesi</label>
      <p style="margin-top:12px"><button class="btn btn-outline btn-sm" data-introtest>${icon('play')} Şimdi izle</button></p></div>
    <div class="info-card"><h3>${icon('upload')} Kendi videonu oynat</h3><p class="note" style="margin:0 0 12px">Cihazındaki bir videoyu veya izleme hakkına sahip olduğun bir yayın bağlantısını CATFLIX oynatıcısıyla aç.</p><a class="btn btn-outline btn-sm" href="#/izle/yerel">${icon('play')} Oynatıcıyı aç</a></div>
  </div></div>`;
  view.querySelector('[data-export]').onclick = () => {
    const data = { exportedAt: new Date().toISOString(), account: { uid: u.uid, email: u.email, displayName: u.displayName }, profiles: store.profiles };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'catflix-verilerim.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  view.querySelector('[data-install]').onclick = () => import('../ui/install.js').then((m) => m.showInstall(true));
  view.querySelector('[data-intro]').onchange = (e) => { introPrefs.set({ on: e.target.checked }); toast(e.target.checked ? 'Jenerik açıldı' : 'Jenerik kapatıldı', 'ok'); };
  view.querySelector('[data-introsnd]').onchange = (e) => introPrefs.set({ sound: e.target.checked });
  view.querySelector('[data-introtest]').onclick = () => { const on = introPrefs.get().on; introPrefs.set({ on: true }); playIntro().finally(() => introPrefs.set({ on })); };
  view.querySelector('[data-logout]').onclick = async () => { await store.logout(); toast('Çıkış yapıldı'); location.hash = '#/'; };
  view.querySelector('[data-clear]')?.addEventListener('click', async () => { if (await confirmDialog('İzleme geçmişini temizle', 'Bu profilin izleme geçmişi ve kaldığın yer bilgileri silinecek.', 'Temizle')) { store.clearHistory(); toast('Temizlendi', 'ok'); render(view); } });
}
