// Profil seçimi ve yönetimi (çoklu profil, çocuk profili, yaş sınırı, tercihler)
import { store } from '../core/store.js';
import { esc, icon, html, openModal, toast, avatarSrc, avatarSVG, AVATAR_COUNT, confirmDialog, langName } from '../core/utils.js';

export async function render(view, { manage }) {
  if (!store.user) { location.hash = '#/giris'; return; }
  const draw = () => {
    view.innerHTML = `<div class="profiles-screen"><div>
      <a class="logo" href="#/" style="justify-content:center;margin-bottom:40px"><img src="assets/logo-mark.png" alt="" width="48" height="48"><span class="brand-word" style="font-size:30px"><b>CAT</b><i>FLIX</i></span></a>
      <h1>${manage ? 'Profilleri Yönet' : 'Kim izliyor?'}</h1>
      <div class="profile-list">
        ${store.profiles.map((p) => `<div class="profile-tile" data-id="${p.id}" tabindex="0" role="button" aria-label="${esc(p.name)}">
          <div class="pimg"><img src="${esc(avatarSrc(p.avatar))}" alt="">${p.kids ? '<span class="pill blue kids">Çocuk</span>' : ''}${manage ? `<div class="edit-ov">${icon('edit')}</div>` : ''}</div><span>${esc(p.name)}</span></div>`).join('')}
        ${store.profiles.length < 5 ? `<div class="profile-tile add" data-add tabindex="0" role="button"><div class="pimg">${icon('plus')}</div><span>Profil ekle</span></div>` : ''}
      </div>
      ${manage ? `<a class="btn btn-primary" href="${store.profile ? '#/' : '#/profiller'}">Bitti</a>` : `<a class="btn btn-outline" href="#/profiller/yonet">Profilleri Yönet</a>`}
    </div></div>`;
    view.querySelectorAll('[data-id]').forEach((t) => {
      const go = () => { if (manage) editDialog(store.profiles.find((p) => p.id === t.dataset.id)); else { store.selectProfile(t.dataset.id); location.hash = '#/'; } };
      t.onclick = go; t.onkeydown = (e) => e.key === 'Enter' && go();
    });
    view.querySelector('[data-add]')?.addEventListener('click', () => editDialog(null));
  };

  function editDialog(p) {
    const isNew = !p;
    const d = p ? { ...p, prefs: { ...p.prefs } } : { name: '', avatar: 'av:' + store.profiles.length % AVATAR_COUNT, kids: false, maxAge: 18, prefs: { audio: 'tr', subtitle: 'tr', autoplayNext: true } };
    const m = openModal(`<h2>${isNew ? 'Profil ekle' : 'Profili düzenle'}</h2>
      <div style="display:flex;gap:18px;align-items:center;margin-bottom:16px"><img class="avatar avatar-lg" data-prev src="${esc(avatarSrc(d.avatar))}" alt="">
        <div style="flex:1"><div class="field"><label>Profil adı</label><input class="input" data-name maxlength="20" value="${esc(d.name)}"></div>
        <label class="btn btn-outline btn-sm" style="cursor:pointer">${icon('upload')} Fotoğraf yükle<input type="file" accept="image/*" data-up hidden></label></div></div>
      <div class="field"><label>Avatar seç</label><div class="avatar-pick">${Array.from({ length: AVATAR_COUNT }, (_, i) => `<button data-av="av:${i}" class="${d.avatar === 'av:' + i ? 'on' : ''}"><img src="${avatarSVG(i)}" alt=""></button>`).join('')}</div></div>
      <label class="switch" style="margin:8px 0 14px"><input type="checkbox" data-kids ${d.kids ? 'checked' : ''}><span class="sl"></span>Çocuk profili (yalnızca çocuklara uygun içerikler)</label>
      <div class="form-row">
        <div class="field"><label>Yaş sınırı</label><select class="select" style="width:100%" data-age>${[[7, '7 yaş ve altı'], [13, '13 yaşa kadar'], [16, '16 yaşa kadar'], [18, 'Tüm içerikler (18+)']].map(([v, l]) => `<option value="${v}" ${+d.maxAge === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="field"><label>Tercih edilen ses</label><select class="select" style="width:100%" data-audio>${['tr', 'en', 'orig'].map((v) => `<option value="${v}" ${d.prefs.audio === v ? 'selected' : ''}>${v === 'orig' ? 'Orijinal dil' : langName(v) + (v === 'tr' ? ' (dublaj)' : '')}</option>`).join('')}</select></div>
      </div>
      <div class="form-row">
        <div class="field"><label>Tercih edilen altyazı</label><select class="select" style="width:100%" data-sub>${['tr', 'en', 'off'].map((v) => `<option value="${v}" ${d.prefs.subtitle === v ? 'selected' : ''}>${v === 'off' ? 'Kapalı' : langName(v)}</option>`).join('')}</select></div>
        <div class="field"><label>&nbsp;</label><label class="switch"><input type="checkbox" data-next ${d.prefs.autoplayNext !== false ? 'checked' : ''}><span class="sl"></span>Sonraki bölümü otomatik oynat</label></div>
      </div>
      <div class="form-error" data-err></div>
      <div class="modal-actions">${!isNew && store.profiles.length > 1 ? `<button class="btn btn-danger btn-sm" data-del style="margin-right:auto">${icon('trash')} Profili sil</button>` : ''}<button class="btn btn-outline btn-sm" data-cancel>Vazgeç</button><button class="btn btn-red btn-sm" data-save>Kaydet</button></div>`);
    const el = m.el;
    const prev = el.querySelector('[data-prev]');
    el.querySelector('.avatar-pick').onclick = (e) => { const b = e.target.closest('[data-av]'); if (!b) return; d.avatar = b.dataset.av; prev.src = avatarSrc(d.avatar); el.querySelectorAll('[data-av]').forEach((x) => x.classList.toggle('on', x === b)); };
    el.querySelector('[data-up]').onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try { d.avatar = await store.upload(f, `avatars/${store.user.uid}/${Date.now()}.jpg`, 256); prev.src = avatarSrc(d.avatar); el.querySelectorAll('[data-av]').forEach((x) => x.classList.remove('on')); }
      catch (er) { toast('Fotoğraf yüklenemedi: ' + er.message, 'err'); }
    };
    el.querySelector('[data-kids]').onchange = (e) => { if (e.target.checked) el.querySelector('[data-age]').value = '7'; };
    el.querySelector('[data-cancel]').onclick = () => m.close();
    el.querySelector('[data-del]')?.addEventListener('click', async () => {
      if (!(await confirmDialog('Profili sil', `"${p.name}" profili, listesi ve izleme geçmişiyle birlikte silinecek.`, 'Sil'))) return;
      try { await store.deleteProfile(p.id); m.close(); toast('Profil silindi'); draw(); } catch (er) { toast(er.message, 'err'); }
    });
    el.querySelector('[data-save]').onclick = async (e) => {
      const name = el.querySelector('[data-name]').value.trim();
      if (!name) return (el.querySelector('[data-err]').textContent = 'Profil adı gerekli.');
      const kids = el.querySelector('[data-kids]').checked;
      const patch = { name, avatar: d.avatar, kids, maxAge: kids ? Math.min(7, +el.querySelector('[data-age]').value) : +el.querySelector('[data-age]').value,
        prefs: { ...(p?.prefs || {}), audio: el.querySelector('[data-audio]').value, subtitle: el.querySelector('[data-sub]').value, autoplayNext: el.querySelector('[data-next]').checked } };
      e.target.disabled = true;
      try { if (isNew) await store.createProfile(patch); else await store.updateProfile(p.id, patch); m.close(); toast('Profil kaydedildi', 'ok'); draw(); }
      catch (er) { el.querySelector('[data-err]').textContent = er.message; e.target.disabled = false; }
    };
  }
  draw();
}
