// Yönetim Paneli — yalnızca yetkili yöneticiler (Firestore kurallarıyla da korunur)
import { store, snap } from '../core/store.js';
import { settings } from '../core/config.js';
import { tmdb, norm, poster, details, genres, season as loadSeason, hasKey, validateKey } from '../core/tmdb.js';
import { ROWS, HOME_ORDER } from '../core/rows.js';
import { hasStream } from '../core/catalog.js';
import { esc, icon, html, openModal, toast, confirmDialog, debounce, uid, fmtDate, langName, year } from '../core/utils.js';
import { emptyState } from '../ui/components.js';
import { FREE_COLLECTIONS, FREE_CATEGORIES } from '../data/free-catalog.js';

const TABS = [['dashboard', 'Genel Bakış', 'grid'], ['content', 'Film ve Diziler', 'film'], ['featured', 'Öne Çıkanlar', 'sparkle'], ['categories', 'Tür ve Kategoriler', 'list'], ['release', 'Vizyon Tarihleri', 'calendar'], ['users', 'Kullanıcılar', 'users'], ['free', 'Ücretsiz Kanallar', 'play'], ['live', 'Canlı TV Listeleri', 'live'], ['api', 'API Ayarları', 'key']];

export async function render(view, { tab }) {
  if (!store.user) { location.hash = '#/giris?r=%23%2Fadmin'; return; }
  if (!store.user.isAdmin) {
    view.innerHTML = `<div class="page">${emptyState('shield', 'Yetkisiz erişim', 'Yönetim paneline yalnızca yetkili yöneticiler erişebilir.', '<a class="btn btn-outline btn-sm" href="#/" style="margin-top:12px">Ana sayfa</a>')}</div>`;
    return;
  }
  view.innerHTML = `<div class="page"><h1 class="page-title">${icon('shield').replace('<svg', '<svg style="width:34px;height:34px;vertical-align:-5px;color:var(--red-2)"')} Yönetim Paneli</h1>
    <p class="page-sub">${store.mode === 'firebase' ? 'Değişiklikler Firestore\'a kaydedilir ve tüm kullanıcılara yansır.' : 'Yerel mod: değişiklikler yalnızca bu tarayıcıda geçerlidir. Tüm kullanıcılar için Firebase\'i bağlayın.'}</p>
    <div class="admin-layout"><nav class="admin-nav">${TABS.map(([k, l, i]) => `<button data-t="${k}" class="${k === tab ? 'active' : ''}">${icon(i)} ${l}</button>`).join('')}</nav><section data-pane></section></div></div>`;
  view.querySelector('.admin-nav').onclick = (e) => { const b = e.target.closest('[data-t]'); if (b) location.hash = `#/admin/${b.dataset.t}`; };
  const pane = view.querySelector('[data-pane]');
  const fn = { dashboard, content, featured, categories, release, users, live, api, free }[tab] || dashboard;
  await fn(pane);
}

// ---------------- Genel bakış ----------------
async function dashboard(el) {
  const cat = Object.values(store.catalog);
  let userCount = '–';
  try { userCount = (await store.listUsers()).length; } catch {}
  el.innerHTML = `<div class="stat-grid">
    <div class="stat"><b>${cat.length}</b><span>Katalog kaydı</span></div>
    <div class="stat"><b>${cat.filter(hasStream).length}</b><span>İzlenebilir içerik</span></div>
    <div class="stat"><b>${cat.filter((c) => c.type === 'custom').length}</b><span>Özel içerik</span></div>
    <div class="stat"><b>${userCount}</b><span>Kullanıcı</span></div>
    <div class="stat"><b>${(store.config.featured || []).length}</b><span>Öne çıkan</span></div>
    <div class="stat"><b>${(store.config.playlists || []).length}</b><span>Genel M3U listesi</span></div>
  </div>
  <div class="info-card"><h3>${icon('sparkle')} Hızlı işlemler</h3><div class="filters" style="margin:0">
    <button class="btn btn-red btn-sm" data-q="tmdb">${icon('plus')} TMDB'den içerik ekle</button>
    <button class="btn btn-outline btn-sm" data-q="custom">${icon('upload')} Özel içerik ekle</button>
    <a class="btn btn-outline btn-sm" href="#/admin/featured">${icon('sparkle')} Öne çıkanları düzenle</a>
    <a class="btn btn-outline btn-sm" href="#/admin/users">${icon('users')} Kullanıcıları yönet</a></div></div>
  <div class="info-card"><h3>${icon('info')} Sistem durumu</h3><dl class="kv">
    <dt>Veri arka ucu</dt><dd>${store.mode === 'firebase' ? '<span class="pill green">Firebase</span>' : '<span class="pill gold">Yerel mod</span>'}</dd>
    <dt>TMDB</dt><dd>${hasKey() ? '<span class="pill green">Bağlı</span>' : '<span class="pill red">Anahtar yok</span>'} ${store.config.tmdbKey ? '(genel anahtar)' : settings.tmdbKey ? '(yalnızca bu tarayıcı)' : ''}</dd>
    <dt>IMDb (OMDb)</dt><dd>${settings.omdbKey ? '<span class="pill green">Bağlı</span>' : '<span class="pill">Kapalı</span>'}</dd>
  </dl></div>`;
  el.querySelector('[data-q="tmdb"]').onclick = () => pickTmdb((it) => editEntry(fromTmdb(it), () => location.hash = '#/admin/content'));
  el.querySelector('[data-q="custom"]').onclick = () => editEntry(null, () => location.hash = '#/admin/content');
}

// ---------------- İçerik yönetimi ----------------
const fromTmdb = (it) => store.catalogEntry(it.key) || { ...snap(it), overview: it.overview, original: it.original, _new: true };

async function content(el) {
  const draw = (q = '') => {
    const list = Object.values(store.catalog).filter((e) => !q || e.title.toLocaleLowerCase('tr').includes(q)).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    el.querySelector('[data-tb]').innerHTML = list.length ? list.map((e) => `<tr>
      <td><img src="${poster(e.poster, 'w92') || ''}" alt=""></td>
      <td><b>${esc(e.title)}</b><br><small class="note">${e.type === 'custom' ? 'Özel' : 'TMDB #' + e.id} · ${year(e.date)}</small></td>
      <td>${e.type === 'tv' || e.kind === 'tv' ? 'Dizi' : 'Film'}</td>
      <td>${hasStream(e) ? '<span class="pill green">Var</span>' : '<span class="pill">Yok</span>'}</td>
      <td>${(store.config.featured || []).includes(e.key) ? '<span class="pill gold">Öne çıkan</span>' : ''} ${e.hidden ? '<span class="pill">Gizli</span>' : ''}</td>
      <td><div class="row-actions"><a class="icon-btn" href="#/${e.type === 'tv' ? 'dizi' : e.type === 'custom' ? 'icerik' : 'film'}/${e.id}" title="Görüntüle">${icon('eye')}</a><button class="icon-btn" data-edit="${esc(e.key)}" title="Düzenle">${icon('edit')}</button><button class="icon-btn" data-del="${esc(e.key)}" title="Sil">${icon('trash')}</button></div></td></tr>`).join('')
      : `<tr><td colspan="6"><div class="empty" style="border:0">Katalog boş. TMDB'den bir film/dizi seçip lisanslı yayın kaynağını ekleyin ya da özel içerik oluşturun.</div></td></tr>`;
  };
  el.innerHTML = `<div class="filters"><button class="btn btn-red btn-sm" data-add-tmdb>${icon('plus')} TMDB'den ekle</button><button class="btn btn-outline btn-sm" data-add-custom>${icon('upload')} Özel içerik ekle</button>
    <input class="input" style="max-width:280px;margin-left:auto" placeholder="Katalogda ara…" data-q></div>
    <div class="table-wrap"><table class="table"><thead><tr><th></th><th>Başlık</th><th>Tür</th><th>Yayın</th><th>Durum</th><th></th></tr></thead><tbody data-tb></tbody></table></div>
    <p class="note">Film/dizi bilgileri TMDB'den gelir. "Yayın" sütunu, sizin eklediğiniz lisanslı video kaynağının olup olmadığını gösterir.</p>`;
  draw();
  el.querySelector('[data-q]').oninput = debounce((e) => draw(e.target.value.trim().toLocaleLowerCase('tr')), 200);
  el.querySelector('[data-add-tmdb]').onclick = () => pickTmdb((it) => editEntry(fromTmdb(it), () => draw()));
  el.querySelector('[data-add-custom]').onclick = () => editEntry(null, () => draw());
  el.onclick = async (e) => {
    const ed = e.target.closest('[data-edit]'), dl = e.target.closest('[data-del]');
    if (ed) editEntry(store.catalog[ed.dataset.edit], () => draw());
    if (dl && (await confirmDialog('Kaydı sil', 'Bu katalog kaydı, yayın kaynakları ve özel ayarlarıyla birlikte silinecek. (TMDB bilgileri etkilenmez.)', 'Sil'))) {
      try { await store.deleteCatalog(dl.dataset.del); await store.saveConfig({ featured: (store.config.featured || []).filter((k) => k !== dl.dataset.del) }); toast('Silindi'); draw(); } catch (er) { toast(er.message, 'err'); }
    }
  };
}

// TMDB arama seçici
function pickTmdb(onPick, { types = ['movie', 'tv'] } = {}) {
  if (!hasKey()) return toast('Önce TMDB anahtarını ayarlayın', 'err');
  const m = openModal(`<h2>TMDB'de ara</h2><div class="search-bar">${icon('search')}<input type="search" placeholder="Film veya dizi adı ya da TMDB kimliği…" data-q></div><div data-r style="display:grid;gap:8px"></div>`, { wide: true });
  const r = m.el.querySelector('[data-r]');
  const run = debounce(async (q) => {
    if (!q) { r.innerHTML = ''; return; }
    let items = [];
    if (/^\d+$/.test(q)) {
      const res = await Promise.allSettled(types.map((t) => tmdb(`/${t}/${q}`)));
      items = res.map((x, i) => (x.status === 'fulfilled' ? norm(x.value, types[i]) : null)).filter(Boolean);
    } else {
      const d = await tmdb('/search/multi', { query: q }).catch(() => ({ results: [] }));
      items = d.results.filter((x) => types.includes(x.media_type)).map((x) => norm(x));
    }
    r.innerHTML = items.map((it, i) => `<button class="person-result" data-i="${i}" style="text-align:left"><img src="${poster(it.poster, 'w92')}" alt="" style="border-radius:8px;width:46px;height:69px"><div><b>${esc(it.title)}</b><br><small class="note">${it.type === 'tv' ? 'Dizi' : 'Film'} · ${year(it.date)} · TMDB #${it.id} ${store.catalog[it.key] ? '· <span class="pill green">Katalogda</span>' : ''}</small></div></button>`).join('') || '<p class="note">Sonuç yok.</p>';
    r.querySelectorAll('[data-i]').forEach((b) => (b.onclick = () => { m.close(); onPick(items[+b.dataset.i]); }));
  }, 300);
  m.el.querySelector('[data-q]').oninput = (e) => run(e.target.value.trim());
  m.el.querySelector('[data-q]').focus();
}

// Katalog kaydı düzenleyici (film, dizi, özel içerik; yayın kaynağı, diller, bölümler)
async function editEntry(entry, done) {
  const isNew = !entry || entry._new;
  const e = entry ? JSON.parse(JSON.stringify(entry)) : { key: '', type: 'custom', kind: 'movie', id: uid(), title: '', genres: [] };
  delete e._new;
  if (e.type === 'custom' && !e.key) e.key = `custom_${e.id}`;
  e.stream ||= { url: '', format: 'auto', audio: [], subtitles: [] };
  e.stream.audio ||= []; e.stream.subtitles ||= [];
  e.episodes ||= {}; e.seasons ||= [];
  const kind = e.type === 'custom' ? e.kind : e.type;
  const g = hasKey() ? await genres().catch(() => null) : null;
  const glist = g ? (kind === 'tv' ? g.tv : g.movie) : [];
  let tmdbSeasons = [];
  if (e.type === 'tv' && hasKey()) { try { tmdbSeasons = (await details('tv', e.id)).seasons.filter((s) => s.season_number > 0); } catch {} }
  const custom = e.type === 'custom';
  const featured = (store.config.featured || []).includes(e.key);

  const trackRows = (arr, kindT) => arr.map((t, i) => `<div class="ep-line" data-track="${kindT}" data-i="${i}" style="grid-template-columns:90px 1fr ${kindT === 'subtitles' ? '1.6fr' : ''} 40px">
    <input class="input" data-k="lang" placeholder="tr" value="${esc(t.lang || '')}"><input class="input" data-k="label" placeholder="${kindT === 'audio' ? 'Türkçe Dublaj' : 'Türkçe'}" value="${esc(t.label || '')}">
    ${kindT === 'subtitles' ? `<input class="input" data-k="url" placeholder="https://…/tr.vtt (veya .srt)" value="${esc(t.url || '')}">` : ''}<button class="icon-btn" data-rm-track="${kindT}:${i}">${icon('trash')}</button></div>`).join('');

  const m = openModal(`<h2>${isNew ? 'İçerik ekle' : 'İçeriği düzenle'} <small class="note">${custom ? 'Özel içerik' : `TMDB #${e.id}`}</small></h2>
    <div class="form-row">
      <div class="field"><label>Başlık *</label><input class="input" data-f="title" value="${esc(e.title)}"></div>
      <div class="field"><label>Orijinal ad</label><input class="input" data-f="original" value="${esc(e.original || '')}"></div>
    </div>
    ${custom ? `<div class="form-row"><div class="field"><label>Tür</label><select class="select" style="width:100%" data-f="kind"><option value="movie" ${e.kind === 'movie' ? 'selected' : ''}>Film</option><option value="tv" ${e.kind === 'tv' ? 'selected' : ''}>Dizi</option></select></div>
      <div class="field"><label>Yapım / yayın tarihi</label><input class="input" type="date" data-f="date" value="${esc(e.date || '')}"></div></div>
      <div class="form-row"><div class="field"><label>Yönetmen</label><input class="input" data-f="director" value="${esc(e.director || '')}"></div><div class="field"><label>Süre (dk)</label><input class="input" type="number" data-f="runtime" value="${esc(e.runtime || '')}"></div></div>
      <div class="field"><label>Oyuncular (virgülle)</label><input class="input" data-f="cast" value="${esc((e.cast || []).join(', '))}"></div>
      <div class="form-row"><div class="field"><label>Ülke kodları (virgülle, ör. TR)</label><input class="input" data-f="countries" value="${esc((e.countries || []).join(', '))}"></div><div class="field"><label>IMDb/TMDB puanı</label><input class="input" type="number" step="0.1" min="0" max="10" data-f="vote" value="${esc(e.vote || '')}"></div></div>` : ''}
    <div class="field"><label>Konu</label><textarea class="textarea" data-f="overview">${esc(e.overview || '')}</textarea></div>
    ${glist.length ? `<div class="field"><label>Türler</label><div class="chips-scroll" style="flex-wrap:wrap" data-genres>${glist.map((x) => `<button type="button" class="chip ${(e.genres || []).includes(x.id) ? 'active' : ''}" data-g="${x.id}">${esc(x.name)}</button>`).join('')}</div></div>` : ''}
    <div class="form-row">
      <div class="field"><label>Afiş (URL veya yükle)</label><div style="display:flex;gap:8px"><input class="input" data-f="poster" value="${esc(e.poster || '')}" placeholder="https://… ya da TMDB yolu"><label class="btn btn-outline btn-sm" style="cursor:pointer;height:46px">${icon('upload')}<input type="file" accept="image/*" hidden data-up="poster"></label></div></div>
      <div class="field"><label>Arka plan görseli</label><div style="display:flex;gap:8px"><input class="input" data-f="backdrop" value="${esc(e.backdrop || '')}"><label class="btn btn-outline btn-sm" style="cursor:pointer;height:46px">${icon('upload')}<input type="file" accept="image/*" hidden data-up="backdrop"></label></div></div>
    </div>
    <div class="form-row">
      <div class="field"><label>Resmî fragman (YouTube bağlantısı)</label><input class="input" data-f="trailer" value="${esc(e.trailer || '')}" placeholder="https://www.youtube.com/watch?v=…"></div>
      <div class="field"><label>Vizyon tarihi (TR) — elle güncelle</label><input class="input" type="date" data-f="releaseDate" value="${esc(e.releaseDate || '')}"></div>
    </div>
    <div class="filters">
      <label class="switch"><input type="checkbox" data-c="featured" ${featured ? 'checked' : ''}><span class="sl"></span>Öne çıkan</label>
      <label class="switch"><input type="checkbox" data-c="hidden" ${e.hidden ? 'checked' : ''}><span class="sl"></span>Gizle</label>
      <label class="switch"><input type="checkbox" data-c="kidsSafe" ${e.kidsSafe ? 'checked' : ''}><span class="sl"></span>Çocuklara uygun</label>
    </div>

    <h3 class="section-title">${icon('play').replace('<svg', '<svg style="width:18px;height:18px;vertical-align:-3px"')} Lisanslı yayın kaynağı</h3>
    <p class="note" style="margin-top:-6px">Yalnızca yayın hakkına sahip olduğunuz veya yetkili sağlayıcıdan aldığınız video bağlantılarını ekleyin (HLS .m3u8, MP4, WebM). Dil seçenekleri yalnızca burada tanımladığınız gerçek parçalara göre gösterilir.</p>
    <div data-kindbox></div>
    <div class="form-error" data-err></div>
    <div class="modal-actions"><button class="btn btn-outline btn-sm" data-cancel>Vazgeç</button><button class="btn btn-red btn-sm" data-save>Kaydet</button></div>`, { wide: true });
  const el = m.el;
  const kb = el.querySelector('[data-kindbox]');

  const drawKind = () => {
    const k = custom ? el.querySelector('[data-f="kind"]').value : kind;
    const movieBox = `<div class="ep-editor">
      <div class="form-row"><div class="field"><label>Video adresi</label><input class="input" data-s="url" value="${esc(e.stream.url || '')}" placeholder="https://…/film.m3u8"></div>
      <div class="field"><label>Biçim</label><select class="select" style="width:100%" data-s="format">${[['auto', 'Otomatik'], ['hls', 'HLS (m3u8)'], ['mp4', 'MP4 / WebM']].map(([v, l]) => `<option value="${v}" ${e.stream.format === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>
      <div class="field"><label>Kaynak / lisans notu</label><input class="input" data-s="license" value="${esc(e.stream.license || '')}" placeholder="ör. Yapımcı izniyle, sözleşme no…"></div>
      <label class="note">Ses parçaları (videonun içinde gerçekten bulunan diller)</label><div data-audio>${trackRows(e.stream.audio, 'audio')}</div><button class="btn btn-outline btn-sm" data-add-track="audio">${icon('plus')} Ses dili ekle</button>
      <br><br><label class="note">Altyazılar (WebVTT/SRT dosya adresleri)</label><div data-subs>${trackRows(e.stream.subtitles, 'subtitles')}</div><button class="btn btn-outline btn-sm" data-add-track="subtitles">${icon('plus')} Altyazı ekle</button>
    </div>`;
    if (k !== 'tv') { kb.innerHTML = movieBox; return; }
    // Dizi: sezon/bölüm kaynakları
    const seasons = custom ? e.seasons : tmdbSeasons.map((s) => ({ n: s.season_number, name: s.name, count: s.episode_count }));
    kb.innerHTML = `<p class="note">Varsayılan ses/altyazı (tüm bölümler için):</p>${movieBox.replace('Video adresi', 'Fragman yerine tek video (isteğe bağlı)')}
      <div data-seasons>${seasons.map((s) => `<details class="ep-editor" data-season="${s.n}"><summary style="cursor:pointer;font-weight:600">${esc(s.name || s.n + '. Sezon')} ${custom ? '' : `<small class="note">(${s.count} bölüm)</small>`}</summary><div data-eps style="margin-top:10px"></div>
        ${custom ? `<button class="btn btn-outline btn-sm" data-add-ep="${s.n}">${icon('plus')} Bölüm ekle</button> <button class="btn btn-danger btn-sm" data-rm-season="${s.n}">Sezonu sil</button>` : ''}</details>`).join('')}</div>
      ${custom ? `<button class="btn btn-outline btn-sm" data-add-season>${icon('plus')} Sezon ekle</button>` : ''}`;
    kb.querySelectorAll('details[data-season]').forEach((d) => d.addEventListener('toggle', () => d.open && drawEps(d), { once: true }));
  };
  const drawEps = async (d) => {
    const n = +d.dataset.season; const box = d.querySelector('[data-eps]');
    let eps;
    if (custom) eps = e.seasons.find((s) => +s.n === n).episodes ||= [];
    else {
      box.innerHTML = '<p class="note">Bölümler yükleniyor…</p>';
      const s = await loadSeason(e.id, n).catch(() => ({ episodes: [] }));
      eps = s.episodes.map((x) => ({ n: x.episode_number, title: x.name, runtime: x.runtime, url: e.episodes[`${n}x${x.episode_number}`]?.url || '' }));
    }
    box.innerHTML = `<div class="ep-line" style="font-size:12px;color:var(--text-3)"><span>No</span><span>Başlık</span><span class="m-hide">Süre</span><span class="m-hide">Video adresi</span><span></span></div>` + eps.map((x, i) => `<div class="ep-line" data-ep="${n}:${i}">
      <input class="input" data-e="n" type="number" value="${esc(x.n)}" ${custom ? '' : 'readonly'}><input class="input" data-e="title" value="${esc(x.title || '')}" ${custom ? '' : 'readonly'}>
      <input class="input m-hide" data-e="runtime" type="number" value="${esc(x.runtime || '')}" ${custom ? '' : 'readonly'}><input class="input m-hide" data-e="url" value="${esc(x.url || '')}" placeholder="https://…/bolum.m3u8">
      ${custom ? `<button class="icon-btn" data-rm-ep="${n}:${i}">${icon('trash')}</button>` : '<span></span>'}</div>`).join('');
    box._eps = eps;
    if (window.matchMedia('(max-width: 899px)').matches) box.querySelectorAll('.m-hide[data-e="url"]').forEach((i) => { i.classList.remove('m-hide'); i.style.gridColumn = '1 / -1'; });
  };
  const collectTracks = () => {
    for (const kindT of ['audio', 'subtitles']) {
      e.stream[kindT] = [...kb.querySelectorAll(`[data-track="${kindT}"]`)].map((r) => Object.fromEntries([...r.querySelectorAll('[data-k]')].map((i) => [i.dataset.k, i.value.trim()]))).filter((t) => t.lang);
    }
  };
  const collectEps = () => {
    kb.querySelectorAll('details[data-season]').forEach((d) => {
      const n = +d.dataset.season; const box = d.querySelector('[data-eps]'); if (!box._eps) return;
      box.querySelectorAll('[data-ep]').forEach((row, i) => {
        const vals = Object.fromEntries([...row.querySelectorAll('[data-e]')].map((x) => [x.dataset.e, x.value.trim()]));
        if (custom) Object.assign(box._eps[i], { n: +vals.n, title: vals.title, runtime: +vals.runtime || null, url: vals.url });
        else { const k = `${n}x${box._eps[i].n}`; if (vals.url) e.episodes[k] = { url: vals.url }; else delete e.episodes[k]; }
      });
    });
  };
  drawKind();
  el.querySelector('[data-f="kind"]')?.addEventListener('change', (ev) => { e.kind = ev.target.value; drawKind(); });
  el.querySelector('[data-genres]')?.addEventListener('click', (ev) => { const b = ev.target.closest('[data-g]'); if (b) b.classList.toggle('active'); });
  el.querySelectorAll('[data-up]').forEach((inp) => (inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return;
    toast('Görsel yükleniyor…');
    try { const url = await store.upload(f, `catalog/${e.key || e.id}/${inp.dataset.up}_${Date.now()}.jpg`, inp.dataset.up === 'poster' ? 780 : 1600); el.querySelector(`[data-f="${inp.dataset.up}"]`).value = url; toast('Görsel yüklendi', 'ok'); }
    catch (er) { toast(er.message, 'err'); }
  }));
  kb.addEventListener('click', (ev) => {
    const at = ev.target.closest('[data-add-track]'), rt = ev.target.closest('[data-rm-track]');
    const as = ev.target.closest('[data-add-season]'), rs = ev.target.closest('[data-rm-season]');
    const ae = ev.target.closest('[data-add-ep]'), re = ev.target.closest('[data-rm-ep]');
    if (at || rt || as || rs || ae || re) { ev.preventDefault(); collectTracks(); collectEps(); e.stream.url = kb.querySelector('[data-s="url"]')?.value.trim() || ''; }
    if (at) { e.stream[at.dataset.addTrack].push({ lang: '', label: '' }); drawKind(); }
    if (rt) { const [k, i] = rt.dataset.rmTrack.split(':'); e.stream[k].splice(+i, 1); drawKind(); }
    if (as) { const n = Math.max(0, ...e.seasons.map((s) => +s.n)) + 1; e.seasons.push({ n, name: `${n}. Sezon`, episodes: [] }); drawKind(); }
    if (rs) { e.seasons = e.seasons.filter((s) => +s.n !== +rs.dataset.rmSeason); drawKind(); }
    if (ae) { const s = e.seasons.find((x) => +x.n === +ae.dataset.addEp); s.episodes.push({ n: (s.episodes.length ? Math.max(...s.episodes.map((x) => +x.n)) : 0) + 1, title: '', url: '' }); drawKind(); const d = kb.querySelector(`details[data-season="${s.n}"]`); d.open = true; drawEps(d); }
    if (re) { const [n, i] = re.dataset.rmEp.split(':').map(Number); e.seasons.find((x) => +x.n === n).episodes.splice(i, 1); drawKind(); const d = kb.querySelector(`details[data-season="${n}"]`); d.open = true; drawEps(d); }
  });
  el.querySelector('[data-cancel]').onclick = () => m.close();
  el.querySelector('[data-save]').onclick = async (ev) => {
    const err = el.querySelector('[data-err]'); err.textContent = '';
    const val = (k) => el.querySelector(`[data-f="${k}"]`)?.value.trim();
    e.title = val('title');
    if (!e.title) return (err.textContent = 'Başlık gerekli.');
    e.original = val('original'); e.overview = val('overview'); e.poster = val('poster') || null; e.backdrop = val('backdrop') || null;
    e.trailer = val('trailer'); e.releaseDate = val('releaseDate') || '';
    if (custom) {
      e.kind = val('kind'); e.date = val('date') || ''; e.director = val('director'); e.runtime = +val('runtime') || null; e.vote = +val('vote') || 0;
      e.cast = val('cast').split(',').map((s) => s.trim()).filter(Boolean); e.countries = val('countries').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
    }
    const gs = [...el.querySelectorAll('[data-g].active')].map((b) => +b.dataset.g);
    if (glist.length) { e.genres = gs; e.genreNames = glist.filter((x) => gs.includes(x.id)).map((x) => x.name); }
    e.hidden = el.querySelector('[data-c="hidden"]').checked;
    e.kidsSafe = el.querySelector('[data-c="kidsSafe"]').checked;
    collectTracks(); collectEps();
    e.stream.url = kb.querySelector('[data-s="url"]')?.value.trim() || '';
    e.stream.format = kb.querySelector('[data-s="format"]')?.value || 'auto';
    e.stream.license = kb.querySelector('[data-s="license"]')?.value.trim() || '';
    if (e.stream.url && !/^https?:\/\//.test(e.stream.url)) return (err.textContent = 'Video adresi http(s):// ile başlamalı.');
    const feat = el.querySelector('[data-c="featured"]').checked;
    ev.target.disabled = true;
    try {
      await store.saveCatalog(e);
      const f = new Set(store.config.featured || []);
      if (feat) f.add(e.key); else f.delete(e.key);
      if (feat !== featured) await store.saveConfig({ featured: [...f] });
      toast('Kaydedildi', 'ok'); m.close(); done?.();
    } catch (er) { err.textContent = er.message; ev.target.disabled = false; }
  };
}

// ---------------- Öne çıkanlar, haftanın filmi, günün önerisi ----------------
async function featured(el) {
  const draw = () => {
    const f = (store.config.featured || []).map((k) => store.catalog[k]).filter(Boolean);
    const pick = (x) => (x ? `<div class="drag-item"><img src="${poster(x.poster, 'w92')}" alt="" style="width:36px;border-radius:6px"><span class="grow">${esc(x.title)}</span></div>` : '<p class="note">TMDB\'den otomatik seçiliyor.</p>');
    el.innerHTML = `<div class="info-card"><h3>${icon('sparkle')} Ana sayfa banner'ı</h3><p class="note" style="margin:0 0 12px">Seçtiğiniz içerikler ana sayfadaki sinematik banner'da ilk sırada gösterilir. Liste boşsa haftanın trend filmleri kullanılır.</p>
      <div class="drag-list">${f.map((x, i) => `<div class="drag-item"><img src="${poster(x.poster, 'w92')}" alt="" style="width:36px;border-radius:6px"><span class="grow">${esc(x.title)}</span>
        <div class="ord"><button class="icon-btn" data-up="${i}">${icon('up')}</button><button class="icon-btn" data-down="${i}">${icon('down')}</button></div><button class="icon-btn" data-rm="${i}">${icon('trash')}</button></div>`).join('') || '<p class="note">Henüz öne çıkan içerik yok.</p>'}</div>
      <button class="btn btn-red btn-sm" style="margin-top:12px" data-add>${icon('plus')} İçerik ekle</button></div>
      <div class="form-row">
        <div class="info-card"><h3>Haftanın Filmi</h3>${pick(store.config.weekPick)}<div class="filters" style="margin:10px 0 0"><button class="btn btn-outline btn-sm" data-pick="weekPick">Seç</button>${store.config.weekPick ? '<button class="btn btn-outline btn-sm" data-clear="weekPick">Otomatik</button>' : ''}</div></div>
        <div class="info-card"><h3>Günün Önerisi</h3>${pick(store.config.dayPick)}<div class="filters" style="margin:10px 0 0"><button class="btn btn-outline btn-sm" data-pick="dayPick">Seç</button>${store.config.dayPick ? '<button class="btn btn-outline btn-sm" data-clear="dayPick">Otomatik</button>' : ''}</div></div>
      </div>`;
  };
  draw();
  el.onclick = async (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    const f = [...(store.config.featured || [])].filter((k) => store.catalog[k]);
    try {
      if (b.dataset.add !== undefined) return pickTmdb(async (it) => {
        if (!store.catalog[it.key]) await store.saveCatalog({ ...snap(it), overview: it.overview, original: it.original });
        await store.saveConfig({ featured: [...new Set([...f, it.key])] }); toast('Öne çıkanlara eklendi', 'ok'); draw();
      });
      if (b.dataset.up) { const i = +b.dataset.up; if (i > 0) [f[i - 1], f[i]] = [f[i], f[i - 1]]; await store.saveConfig({ featured: f }); draw(); }
      if (b.dataset.down) { const i = +b.dataset.down; if (i < f.length - 1) [f[i + 1], f[i]] = [f[i], f[i + 1]]; await store.saveConfig({ featured: f }); draw(); }
      if (b.dataset.rm) { f.splice(+b.dataset.rm, 1); await store.saveConfig({ featured: f }); draw(); }
      if (b.dataset.pick) { const k = b.dataset.pick; pickTmdb(async (it) => { await store.saveConfig({ [k]: { ...snap(it), overview: it.overview } }); toast('Kaydedildi', 'ok'); draw(); }); }
      if (b.dataset.clear) { await store.saveConfig({ [b.dataset.clear]: null }); draw(); }
    } catch (er) { toast(er.message, 'err'); }
  };
}

// ---------------- Kategoriler ----------------
async function categories(el) {
  const cfg = () => store.config;
  const order = () => {
    const base = cfg().rowOrder?.length ? cfg().rowOrder : HOME_ORDER;
    const customKeys = (cfg().customRows || []).map((r) => `custom:${r.id}`);
    return [...new Set([...base.filter((k) => ROWS[k] || customKeys.includes(k)), ...HOME_ORDER, ...customKeys])];
  };
  const label = (k) => (k.startsWith('custom:') ? `★ ${(cfg().customRows || []).find((r) => `custom:${r.id}` === k)?.title}` : ROWS[k]?.label);
  const draw = () => {
    const o = order(), hid = new Set(cfg().hiddenRows || []);
    el.innerHTML = `<div class="info-card"><h3>${icon('list')} Ana sayfa kategorileri</h3><p class="note" style="margin:0 0 12px">Sıralamayı oklarla değiştirin, göz simgesiyle gizleyin/gösterin.</p>
      <div class="drag-list">${o.map((k, i) => `<div class="drag-item" style="${hid.has(k) ? 'opacity:.45' : ''}"><span class="note" style="width:24px">${i + 1}</span><span class="grow">${esc(label(k))}</span>
        <div class="ord"><button class="icon-btn" data-up="${i}">${icon('up')}</button><button class="icon-btn" data-down="${i}">${icon('down')}</button></div>
        <button class="icon-btn" data-vis="${esc(k)}" title="Göster/gizle">${icon(hid.has(k) ? 'eyeOff' : 'eye')}</button>
        ${k.startsWith('custom:') ? `<button class="icon-btn" data-edit-row="${esc(k.slice(7))}">${icon('edit')}</button><button class="icon-btn" data-del-row="${esc(k.slice(7))}">${icon('trash')}</button>` : ''}</div>`).join('')}</div>
      <div class="filters" style="margin:14px 0 0"><button class="btn btn-red btn-sm" data-new-row>${icon('plus')} Özel kategori oluştur</button><button class="btn btn-outline btn-sm" data-reset>Varsayılana döndür</button></div></div>`;
  };
  draw();
  el.onclick = async (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    const o = order();
    try {
      if (b.dataset.up) { const i = +b.dataset.up; if (i > 0) [o[i - 1], o[i]] = [o[i], o[i - 1]]; await store.saveConfig({ rowOrder: o }); }
      if (b.dataset.down) { const i = +b.dataset.down; if (i < o.length - 1) [o[i + 1], o[i]] = [o[i], o[i + 1]]; await store.saveConfig({ rowOrder: o }); }
      if (b.dataset.vis) { const h = new Set(cfg().hiddenRows || []); h.has(b.dataset.vis) ? h.delete(b.dataset.vis) : h.add(b.dataset.vis); await store.saveConfig({ hiddenRows: [...h] }); }
      if (b.dataset.reset !== undefined) await store.saveConfig({ rowOrder: [], hiddenRows: [] });
      if (b.dataset.newRow !== undefined) return rowEditor(null, draw);
      if (b.dataset.editRow) return rowEditor((cfg().customRows || []).find((r) => r.id === b.dataset.editRow), draw);
      if (b.dataset.delRow && (await confirmDialog('Kategoriyi sil', 'Bu özel kategori silinecek.', 'Sil'))) await store.saveConfig({ customRows: (cfg().customRows || []).filter((r) => r.id !== b.dataset.delRow), rowOrder: o.filter((k) => k !== `custom:${b.dataset.delRow}`) });
      draw();
    } catch (er) { toast(er.message, 'err'); }
  };
}
function rowEditor(row, done) {
  const r = row ? JSON.parse(JSON.stringify(row)) : { id: uid(), title: '', items: [] };
  const m = openModal(`<h2>${row ? 'Kategoriyi düzenle' : 'Özel kategori'}</h2><div class="field"><label>Kategori adı</label><input class="input" data-t value="${esc(r.title)}" placeholder="ör. Yönetmenin Seçimi"></div>
    <div class="drag-list" data-items></div><button class="btn btn-outline btn-sm" style="margin-top:10px" data-add>${icon('plus')} İçerik ekle</button>
    <div class="modal-actions"><button class="btn btn-outline btn-sm" data-cancel>Vazgeç</button><button class="btn btn-red btn-sm" data-save>Kaydet</button></div>`);
  const drawItems = () => { m.el.querySelector('[data-items]').innerHTML = r.items.map((x, i) => `<div class="drag-item"><img src="${poster(x.poster, 'w92')}" alt="" style="width:32px;border-radius:5px"><span class="grow">${esc(x.title)}</span><button class="icon-btn" data-rm="${i}">${icon('trash')}</button></div>`).join('') || '<p class="note">Henüz içerik yok.</p>'; };
  drawItems();
  m.el.onclick = async (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.rm) { r.items.splice(+b.dataset.rm, 1); drawItems(); }
    if (b.dataset.add !== undefined) pickTmdb((it) => { r.items.push({ ...snap(it), overview: it.overview }); drawItems(); });
    if (b.dataset.cancel !== undefined) m.close();
    if (b.dataset.save !== undefined) {
      r.title = m.el.querySelector('[data-t]').value.trim();
      if (!r.title) return toast('Kategori adı gerekli', 'err');
      const rows = (store.config.customRows || []).filter((x) => x.id !== r.id);
      await store.saveConfig({ customRows: [...rows, r] }); m.close(); toast('Kategori kaydedildi', 'ok'); done();
    }
  };
}

// ---------------- Vizyon tarihleri ----------------
async function release(el) {
  el.innerHTML = '<div class="skeleton" style="height:200px"></div>';
  const today = new Date().toISOString().slice(0, 10);
  let up = [];
  try { up = (await tmdb('/discover/movie', { region: 'TR', with_release_type: '2|3', 'release_date.gte': today, sort_by: 'popularity.desc' })).results.map((x) => norm(x, 'movie')); } catch {}
  const overrides = Object.values(store.catalog).filter((e) => e.releaseDate);
  el.innerHTML = `<div class="info-card"><h3>${icon('calendar')} Elle güncellenen vizyon tarihleri</h3><p class="note" style="margin:0 0 12px">Vizyon takvimi tarihleri TMDB'den otomatik gelir. Bir tarih hatalıysa buradan Türkiye vizyon tarihini düzeltebilirsiniz.</p>
    <div class="drag-list">${overrides.map((e) => `<div class="drag-item"><span class="grow">${esc(e.title)}</span><input class="input" type="date" style="max-width:180px" data-rd="${esc(e.key)}" value="${esc(e.releaseDate)}"><button class="icon-btn" data-clr="${esc(e.key)}">${icon('trash')}</button></div>`).join('') || '<p class="note">Elle düzeltilmiş tarih yok.</p>'}</div></div>
    <div class="info-card"><h3>Yakında vizyona girecekler (TMDB)</h3><div class="drag-list">${up.map((x) => `<div class="drag-item"><img src="${poster(x.poster, 'w92')}" alt="" style="width:32px;border-radius:5px"><span class="grow">${esc(x.title)}<br><small class="note">TMDB: ${fmtDate(x.date)}</small></span><button class="btn btn-outline btn-sm" data-ov="${x.id}">Tarihi düzelt</button></div>`).join('')}</div></div>`;
  el.querySelectorAll('[data-rd]').forEach((i) => (i.onchange = async () => { const e = store.catalog[i.dataset.rd]; e.releaseDate = i.value; await store.saveCatalog(e); toast('Tarih güncellendi', 'ok'); }));
  el.querySelectorAll('[data-clr]').forEach((b) => (b.onclick = async () => { const e = store.catalog[b.dataset.clr]; e.releaseDate = ''; await store.saveCatalog(e); release(el); }));
  el.querySelectorAll('[data-ov]').forEach((b) => (b.onclick = async () => {
    const it = up.find((x) => x.id === +b.dataset.ov);
    const e = store.catalog[it.key] || { ...snap(it), overview: it.overview };
    e.releaseDate = e.releaseDate || it.date;
    await store.saveCatalog(e); release(el); toast('Düzenlemek için tarih alanını kullanın', 'ok');
  }));
}

// ---------------- Kullanıcılar ----------------
async function users(el) {
  el.innerHTML = '<div class="skeleton" style="height:200px"></div>';
  let list = [];
  try { list = await store.listUsers(); } catch (e) { el.innerHTML = `<div class="empty">Kullanıcılar yüklenemedi: ${esc(e.message)}</div>`; return; }
  const draw = (q = '') => {
    el.querySelector('[data-tb]').innerHTML = list.filter((u) => !q || (u.email + u.displayName).toLowerCase().includes(q)).map((u) => `<tr>
      <td><b>${esc(u.displayName || '—')}</b><br><small class="note">${esc(u.email || u.uid)}</small></td>
      <td>${u.createdAt ? fmtDate(new Date(u.createdAt)) : '—'}</td>
      <td>${u.isAdmin ? '<span class="pill red">Yönetici</span>' : 'Üye'}</td>
      <td>${u.disabled ? '<span class="pill">Askıda</span>' : '<span class="pill green">Aktif</span>'}</td>
      <td><div class="row-actions">${u.uid === store.user.uid ? '<small class="note">Siz</small>' : `<button class="btn btn-outline btn-sm" data-admin="${u.uid}">${u.isAdmin ? 'Yetkiyi al' : 'Yönetici yap'}</button><button class="btn ${u.disabled ? 'btn-outline' : 'btn-danger'} btn-sm" data-dis="${u.uid}">${u.disabled ? 'Etkinleştir' : 'Askıya al'}</button>`}</div></td></tr>`).join('');
  };
  el.innerHTML = `<div class="filters"><input class="input" style="max-width:320px" placeholder="E-posta veya ad ara…" data-q><span class="note" style="margin:0">${list.length} kullanıcı</span></div>
    <div class="table-wrap"><table class="table"><thead><tr><th>Kullanıcı</th><th>Kayıt</th><th>Rol</th><th>Durum</th><th></th></tr></thead><tbody data-tb></tbody></table></div>
    <p class="note">Askıya alınan kullanıcılar giriş yapamaz ve yorum yazamaz. ${store.mode === 'firebase' ? 'Firebase Authentication hesabını tamamen silmek için Firebase Console kullanılmalıdır.' : ''}</p>`;
  draw();
  el.querySelector('[data-q]').oninput = (e) => draw(e.target.value.toLowerCase());
  el.querySelector('table').onclick = async (ev) => {
    const a = ev.target.closest('[data-admin]'), d = ev.target.closest('[data-dis]');
    const u = list.find((x) => x.uid === (a || d)?.dataset[a ? 'admin' : 'dis']); if (!u) return;
    try {
      if (a) { if (!(await confirmDialog(u.isAdmin ? 'Yönetici yetkisini al' : 'Yönetici yap', `${u.email} için yönetici yetkisi ${u.isAdmin ? 'kaldırılacak' : 'verilecek'}.`, 'Onayla', false))) return; await store.setUserFlag(u.uid, { isAdmin: !u.isAdmin }); u.isAdmin = !u.isAdmin; }
      if (d) { await store.setUserFlag(u.uid, { disabled: !u.disabled }); u.disabled = !u.disabled; }
      toast('Güncellendi', 'ok'); draw(el.querySelector('[data-q]').value.toLowerCase());
    } catch (er) { toast(er.message, 'err'); }
  };
}

// ---------------- Genel canlı TV listeleri ----------------
async function live(el) {
  const draw = () => {
    const pls = store.config.playlists || [];
    el.innerHTML = `<div class="info-card"><h3>${icon('live')} Tüm kullanıcılara açık M3U listeleri</h3><p class="note" style="margin:0 0 12px">Burada eklenen listeler herkesin Canlı TV sayfasında görünür. Yalnızca yayın hakkı olan kaynakları ekleyin.</p>
      ${pls.map((p, i) => `<div class="playlist-card"><div class="pl-info"><b>${esc(p.name)}</b><small>${esc(p.url)}</small></div><button class="icon-btn" data-rm="${i}">${icon('trash')}</button></div>`).join('') || '<p class="note">Genel liste yok.</p>'}
      <div class="form-row" style="margin-top:12px"><input class="input" placeholder="Liste adı" data-n><input class="input" placeholder="https://…/liste.m3u" data-u></div>
      <button class="btn btn-red btn-sm" style="margin-top:10px" data-add>${icon('plus')} Ekle</button></div>`;
    el.querySelectorAll('[data-rm]').forEach((b) => (b.onclick = async () => { const p = [...pls]; p.splice(+b.dataset.rm, 1); await store.saveConfig({ playlists: p }); draw(); }));
    el.querySelector('[data-add]').onclick = async () => {
      const n = el.querySelector('[data-n]').value.trim(), u = el.querySelector('[data-u]').value.trim();
      if (!n || !/^https?:\/\//.test(u)) return toast('Ad ve geçerli bağlantı gerekli', 'err');
      await store.saveConfig({ playlists: [...pls, { id: uid(), name: n, url: u }] }); toast('Liste eklendi', 'ok'); draw();
    };
  };
  draw();
}

// ---------------- API ayarları (genel) ----------------
async function api(el) {
  el.innerHTML = `<div class="info-card"><h3>${icon('key')} Genel API anahtarları</h3>
    <p class="note" style="margin:0 0 12px">Buraya girilen anahtarlar ${store.mode === 'firebase' ? 'Firestore\'daki <span class="code">config/site</span> belgesinde saklanır ve tüm ziyaretçilerin tarayıcısında kullanılır' : 'bu tarayıcıda saklanır'}. GitHub koduna yazılmaz. TMDB anahtarları istemci tarafında kullanılmak üzere tasarlanmıştır; yine de anahtarınızı TMDB panelinden yenileyebilirsiniz.</p>
    <div class="field"><label>TMDB API anahtarı / okuma jetonu</label><input class="input" type="password" data-t value="${esc(store.config.tmdbKey || '')}"></div>
    <div class="field"><label>OMDb API anahtarı (IMDb puanları)</label><input class="input" type="password" data-o value="${esc(store.config.omdbKey || '')}"></div>
    <button class="btn btn-red btn-sm" data-save>Kaydet</button></div>`;
  el.querySelector('[data-save]').onclick = async (ev) => {
    const t = el.querySelector('[data-t]').value.trim(), o = el.querySelector('[data-o]').value.trim();
    ev.target.disabled = true;
    try {
      if (t && !(await validateKey(t))) throw new Error('TMDB anahtarı doğrulanamadı');
      await store.saveConfig({ tmdbKey: t, omdbKey: o }); toast('Kaydedildi', 'ok');
    } catch (er) { toast(er.message, 'err'); }
    ev.target.disabled = false;
  };
}

// ---------------- Ücretsiz kanallar (resmî YouTube kanalları / oynatma listeleri) ----------------
async function free(el) {
  const cats = [...FREE_CATEGORIES, ...(store.config.freeCategories || [])];
  const catName = (k) => cats.find((c) => c.key === k)?.label || k;
  const draw = () => {
    const hidden = new Set(store.config.hiddenCollections || []);
    const custom = store.config.freeCollections || [];
    const all = [...FREE_COLLECTIONS.map((c) => ({ ...c, builtin: true })), ...custom];
    el.innerHTML = `<div class="info-card"><h3>${icon('play')} Ücretsiz içerik kaynakları</h3>
      <p class="note" style="margin:0 0 12px">Bu kanallardaki videolar, API anahtarı gerekmeden "Ücretsiz İzle" kategorilerinde listelenir ve YouTube'un resmî oynatıcısıyla CATFLIX içinde oynatılır. Yalnızca hak sahibinin <b>resmî</b> kanallarını ekleyin.</p>
      <div class="table-wrap"><table class="table"><thead><tr><th>Kaynak</th><th>Kategori</th><th>Tür</th><th>Durum</th><th></th></tr></thead><tbody>
      ${all.map((c) => `<tr><td><b>${esc(c.name)}</b><br><small class="note">${esc(c.channel || c.playlist)}</small></td><td>${esc(catName(c.cat))}</td><td>${c.kids ? '<span class="pill blue">Çocuk</span>' : ''} ${esc(c.kind || '')}</td>
        <td>${hidden.has(c.id) ? '<span class="pill">Gizli</span>' : '<span class="pill green">Yayında</span>'}</td>
        <td><div class="row-actions"><a class="icon-btn" href="https://www.youtube.com/${c.channel ? 'channel/' + esc(c.channel) : 'playlist?list=' + esc(c.playlist)}" target="_blank" rel="noopener" title="YouTube'da aç">${icon('link')}</a>
        <button class="icon-btn" data-vis="${esc(c.id)}" title="Göster/gizle">${icon(hidden.has(c.id) ? 'eyeOff' : 'eye')}</button>${c.builtin ? '' : `<button class="icon-btn" data-del="${esc(c.id)}">${icon('trash')}</button>`}</div></td></tr>`).join('')}
      </tbody></table></div></div>
      <div class="info-card"><h3>${icon('plus')} Yeni kaynak ekle</h3>
        <div class="form-row"><div class="field"><label>Ad</label><input class="input" data-n placeholder="ör. Kanal adı veya dizi adı"></div>
        <div class="field"><label>YouTube kanal veya oynatma listesi bağlantısı / kimliği</label><input class="input" data-u placeholder="https://www.youtube.com/channel/UC… veya …playlist?list=PL…"></div></div>
        <div class="form-row"><div class="field"><label>Kategori</label><select class="select" style="width:100%" data-c>${cats.map((c) => `<option value="${esc(c.key)}">${esc(c.label)}</option>`).join('')}<option value="__new">+ Yeni kategori…</option></select></div>
        <div class="field"><label>İçerik türü</label><select class="select" style="width:100%" data-k><option value="film">Film</option><option value="dizi">Dizi</option><option value="cizgi">Çizgi film</option><option value="belgesel">Belgesel</option></select></div></div>
        <div class="field hidden" data-newcat><label>Yeni kategori adı</label><input class="input" data-nc placeholder="ör. Aksiyon ve Macera"></div>
        <div class="form-row"><div class="field"><label>Yalnızca başlığında geçenler (isteğe bağlı)</label><input class="input" data-inc placeholder="ör. Bölüm"></div><div class="field"><label>Hariç tutulacaklar (isteğe bağlı)</label><input class="input" data-exc placeholder="ör. fragman|sahne"></div></div>
        <div class="field"><label>Açıklama</label><input class="input" data-d></div>
        <label class="switch" style="margin-bottom:12px"><input type="checkbox" data-kids><span class="sl"></span>Çocuklara uygun</label><br>
        <button class="btn btn-red btn-sm" data-add>${icon('plus')} Ekle</button>
        <p class="note">Kanal bağlantısı "@kullanici" biçimindeyse kanal sayfasında Paylaş → "Kanal kimliğini kopyala" ile UC… kimliğini alın.</p></div>`;
    el.querySelector('[data-c]').onchange = (e) => el.querySelector('[data-newcat]').classList.toggle('hidden', e.target.value !== '__new');
    el.querySelectorAll('[data-vis]').forEach((b) => (b.onclick = async () => { const h = new Set(store.config.hiddenCollections || []); h.has(b.dataset.vis) ? h.delete(b.dataset.vis) : h.add(b.dataset.vis); await store.saveConfig({ hiddenCollections: [...h] }); draw(); }));
    el.querySelectorAll('[data-del]').forEach((b) => (b.onclick = async () => { if (await confirmDialog('Kaynağı sil', 'Bu kaynak ücretsiz kategorilerden kaldırılacak.', 'Sil')) { await store.saveConfig({ freeCollections: custom.filter((c) => c.id !== b.dataset.del) }); draw(); } }));
    el.querySelector('[data-add]').onclick = async () => {
      const name = el.querySelector('[data-n]').value.trim(), raw = el.querySelector('[data-u]').value.trim();
      const pl = raw.match(/[?&]list=([\w-]+)/)?.[1] || (/^(PL|UU|OL)[\w-]{10,}$/.test(raw) ? raw : null);
      const ch = raw.match(/channel\/(UC[\w-]{22})/)?.[1] || (/^UC[\w-]{22}$/.test(raw) ? raw : null);
      if (!name || (!pl && !ch)) return toast('Ad ve geçerli kanal (UC…) veya oynatma listesi (PL…) gerekli', 'err');
      let cat = el.querySelector('[data-c]').value;
      const patch = {};
      if (cat === '__new') {
        const label = el.querySelector('[data-nc]').value.trim(); if (!label) return toast('Kategori adı gerekli', 'err');
        cat = 'k-' + uid(); patch.freeCategories = [...(store.config.freeCategories || []), { key: cat, label, icon: '🎬' }];
      }
      const c = { id: 'c-' + uid(), name, cat, kind: el.querySelector('[data-k]').value, kids: el.querySelector('[data-kids]').checked, desc: el.querySelector('[data-d]').value.trim(),
        include: el.querySelector('[data-inc]').value.trim() || undefined, exclude: el.querySelector('[data-exc]').value.trim() || undefined, ...(pl ? { playlist: pl } : { channel: ch }) };
      try { new RegExp(c.include || ''); new RegExp(c.exclude || ''); } catch { return toast('Filtre ifadesi geçersiz', 'err'); }
      await store.saveConfig({ ...patch, freeCollections: [...custom, JSON.parse(JSON.stringify(c))] });
      toast('Kaynak eklendi', 'ok'); draw();
    };
  };
  draw();
}
