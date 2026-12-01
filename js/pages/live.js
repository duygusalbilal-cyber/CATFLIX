// Canlı TV — M3U bağlantılarından kanal çekme, kategoriler, favori kanallar
import { store } from '../core/store.js';
import { fetchM3U, parseM3U, groupLabel } from '../player/m3u.js';
import { openPlayer } from '../player/player.js';
import { idbGet, idbSet, idbDel } from '../core/idb.js';
import { esc, icon, html, openModal, toast, confirmDialog, debounce, lazy, uid } from '../core/utils.js';
import { emptyState } from '../ui/components.js';

const EXAMPLES = [
  { name: 'Türkiye kanalları (iptv-org)', url: 'https://iptv-org.github.io/iptv/countries/tr.m3u' },
  { name: 'Haber kanalları (iptv-org)', url: 'https://iptv-org.github.io/iptv/categories/news.m3u' },
  { name: 'Çocuk kanalları (iptv-org)', url: 'https://iptv-org.github.io/iptv/categories/kids.m3u' },
];
const PAGE = 120;

// Çalma listeleri: profil (girişliyse) veya misafir (bu cihaz) + yöneticinin genel listeleri
const G = 'catflix.guestLive';
const guest = () => { try { return JSON.parse(localStorage.getItem(G)) || { playlists: [], favChannels: [], recent: [] }; } catch { return { playlists: [], favChannels: [], recent: [] }; } };
const saveGuest = (g) => localStorage.setItem(G, JSON.stringify(g));
function bag() {
  if (store.profile) { store.profile.playlists ||= []; store.profile.favChannels ||= []; store.profile.recentChannels ||= []; return { playlists: store.profile.playlists, favChannels: store.profile.favChannels, recent: store.profile.recentChannels, save: () => store.touch() }; }
  const g = guest();
  return { playlists: g.playlists, favChannels: g.favChannels, recent: g.recent, save: () => saveGuest({ playlists: g.playlists, favChannels: g.favChannels, recent: g.recent }) };
}

export async function render(view) {
  if (store.profile?.kids) { view.innerHTML = `<div class="page">${emptyState('kid', 'Canlı TV çocuk profillerinde kapalı', 'Bu bölüm yetişkin profilleri için kullanılabilir.')}</div>`; return; }
  let B = bag();
  const globals = (store.config.playlists || []).map((p) => ({ ...p, global: true }));
  let channels = [];
  let state = { cat: 'all', q: '', shown: PAGE };

  view.innerHTML = `<div class="page">
    <div style="display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:14px;margin-bottom:18px">
      <div><h1 class="page-title"><span class="live-dot" style="vertical-align:middle;margin-right:10px"></span>Canlı TV</h1>
      <p class="page-sub" style="margin:0">M3U / M3U8 bağlantılarını ekle, kanallar kategorilere göre otomatik ayrılsın.</p></div>
      <div class="filters" style="margin:0"><button class="btn btn-red btn-sm" data-add>${icon('plus')} M3U Listesi Ekle</button><button class="btn btn-outline btn-sm" data-manage>${icon('list')} Listelerim</button><button class="btn btn-outline btn-sm" data-refresh aria-label="Yenile">${icon('refresh')}</button></div>
    </div>
    <div data-body></div>
  </div>`;
  const body = view.querySelector('[data-body]');
  view.querySelector('[data-add]').onclick = () => addDialog();
  view.querySelector('[data-manage]').onclick = () => manageDialog();
  view.querySelector('[data-refresh]').onclick = () => loadAll(true);

  async function loadAll(force = false) {
    const all = [...globals, ...B.playlists].filter((p) => p.enabled !== false);
    if (!all.length) { channels = []; return draw(); }
    body.innerHTML = `<div class="grid channels">${'<div class="card channel sk"><div class="poster-wrap"></div></div>'.repeat(18)}</div>`;
    const errs = [];
    const res = await Promise.all(all.map(async (p) => {
      const ck = 'm3u:' + (p.url || p.id);
      try {
        let data = !force && (await idbGet(ck));
        if (!data || (p.url && Date.now() - data.t > 1000 * 60 * 60 * 6)) {
          if (!p.url) return data?.channels?.map((c) => ({ ...c, pl: p.name })) || [];
          const parsed = await fetchM3U(p.url);
          data = { t: Date.now(), channels: parsed.channels };
          await idbSet(ck, data);
        }
        return data.channels.map((c) => ({ ...c, pl: p.name }));
      } catch (e) {
        errs.push(`${p.name}: ${e.message}`);
        const old = await idbGet(ck);
        return old?.channels?.map((c) => ({ ...c, pl: p.name })) || [];
      }
    }));
    const seen = new Set();
    channels = res.flat().filter((c) => (seen.has(c.uid) ? false : seen.add(c.uid)));
    if (errs.length) toast(errs[0], 'err');
    draw();
  }

  function filtered() {
    let list = channels;
    if (state.cat === 'fav') list = list.filter((c) => B.favChannels.includes(c.uid));
    else if (state.cat === 'recent') list = B.recent.map((u) => channels.find((c) => c.uid === u)).filter(Boolean);
    else if (state.cat.startsWith('g:')) list = list.filter((c) => c.group === state.cat.slice(2));
    else if (state.cat.startsWith('p:')) list = list.filter((c) => c.pl === state.cat.slice(2));
    if (state.q) { const q = state.q.toLocaleLowerCase('tr'); list = list.filter((c) => c.name.toLocaleLowerCase('tr').includes(q) || c.group.toLocaleLowerCase('tr').includes(q)); }
    return list;
  }

  function draw() {
    if (!channels.length) {
      body.innerHTML = emptyState('live', 'Henüz kanal yok', 'Bir M3U bağlantısı ekleyerek canlı yayın kanallarını CATFLIX\'e çek. Kanallar, listedeki "group-title" bilgisine göre kategorilere ayrılır.',
        `<div class="filters" style="justify-content:center;margin-top:16px"><button class="btn btn-red btn-sm" data-add2>${icon('plus')} M3U Listesi Ekle</button></div>
        <p class="note" style="max-width:560px;margin:16px auto 0">Yalnızca yayınlama/izleme hakkı bulunan kaynakları ekleyin. Örneğin <a class="link" href="https://github.com/iptv-org/iptv" target="_blank" rel="noopener">iptv-org</a> herkese açık ücretsiz kanalların listesini tutar.</p>`);
      body.querySelector('[data-add2]').onclick = () => addDialog();
      return;
    }
    const groups = {};
    channels.forEach((c) => { groups[c.group] = (groups[c.group] || 0) + 1; });
    const pls = [...new Set(channels.map((c) => c.pl))];
    const cats = [['all', 'Tüm Kanallar', channels.length], ['fav', '★ Favori Kanallar', B.favChannels.filter((u) => channels.some((c) => c.uid === u)).length], ['recent', 'Son İzlenenler', B.recent.length],
      ...Object.entries(groups).sort((a, b) => b[1] - a[1]).map(([g, n]) => [`g:${g}`, groupLabel(g), n]),
      ...(pls.length > 1 ? pls.map((p) => [`p:${p}`, '📁 ' + p, channels.filter((c) => c.pl === p).length]) : [])];
    body.innerHTML = `<div class="live-layout">
      <aside class="live-side"><div class="section-title side-title" style="margin-top:0">Kategoriler</div>
        ${cats.map(([k, l, n]) => `<button class="cat ${state.cat === k ? 'active' : ''}" data-cat="${esc(k)}"><span>${esc(l)}</span><span>${n}</span></button>`).join('')}</aside>
      <div>
        <div class="search-bar">${icon('search')}<input type="search" placeholder="Kanal ara…" value="${esc(state.q)}" data-q aria-label="Kanal ara"></div>
        <div class="grid channels" data-grid></div>
        <div style="text-align:center;margin-top:22px" data-morewrap></div>
      </div></div>`;
    body.querySelector('.live-side').onclick = (e) => { const b = e.target.closest('[data-cat]'); if (!b) return; state.cat = b.dataset.cat; state.shown = PAGE; draw(); };
    body.querySelector('[data-q]').oninput = debounce((e) => { state.q = e.target.value.trim(); state.shown = PAGE; drawGrid(); }, 200);
    drawGrid();
  }

  function drawGrid() {
    const grid = body.querySelector('[data-grid]'); if (!grid) return;
    const list = filtered();
    grid.innerHTML = list.slice(0, state.shown).map((c) => `<article class="card channel" data-uid="${esc(c.uid)}" tabindex="0" role="button" aria-label="${esc(c.name)}">
      <div class="poster-wrap">${c.logo ? `<img class="poster" data-src="${esc(c.logo)}" alt="" referrerpolicy="no-referrer">` : `<div class="noimg">${esc(c.name.slice(0, 12))}</div>`}
        <button class="fav-star ${B.favChannels.includes(c.uid) ? 'on' : ''}" data-fav aria-label="Favori">${icon('star')}</button></div>
      <div class="card-info" style="display:block"><div class="card-title">${esc(c.name)}</div><div class="card-sub">${esc(groupLabel(c.group))}</div></div></article>`).join('') || `<div class="empty" style="grid-column:1/-1">Bu kategoride kanal bulunamadı.</div>`;
    lazy(grid);
    grid.querySelectorAll('img.poster').forEach((im) => im.addEventListener('error', () => { im.replaceWith(Object.assign(document.createElement('div'), { className: 'noimg', textContent: im.closest('.card').querySelector('.card-title').textContent.slice(0, 12) })); }, { once: true }));
    const mw = body.querySelector('[data-morewrap]');
    mw.innerHTML = list.length > state.shown ? `<button class="btn btn-outline btn-sm">Daha fazla göster (${list.length - state.shown})</button>` : '';
    mw.querySelector('button')?.addEventListener('click', () => { state.shown += PAGE; drawGrid(); });
    grid.onclick = (e) => {
      const card = e.target.closest('[data-uid]'); if (!card) return;
      const u = card.dataset.uid;
      if (e.target.closest('[data-fav]')) {
        e.stopPropagation();
        const i = B.favChannels.indexOf(u);
        if (i >= 0) B.favChannels.splice(i, 1); else B.favChannels.push(u);
        B.save();
        e.target.closest('[data-fav]').classList.toggle('on', i < 0);
        toast(i < 0 ? 'Favori kanallara eklendi' : 'Favorilerden çıkarıldı', 'ok');
        return;
      }
      playChannel(list, list.findIndex((c) => c.uid === u));
    };
    grid.onkeydown = (e) => { if (e.key === 'Enter' && e.target.dataset.uid) e.target.click(); };
  }

  function playChannel(list, i) {
    const c = list[i]; if (!c) return;
    const r = B.recent, k = r.indexOf(c.uid);
    if (k >= 0) r.splice(k, 1);
    r.unshift(c.uid); r.splice(30); B.save();
    let p;
    const go = (j) => { p.close(); playChannel(list, (j + list.length) % list.length); };
    p = openPlayer({
      src: { url: c.url, format: /\.m3u8?($|\?)/i.test(c.url) || !/\.(mp4|webm|mkv)($|\?)/i.test(c.url) ? 'hls' : 'auto' },
      title: c.name, subtitle: groupLabel(c.group) + (c.pl ? ' · ' + c.pl : ''), live: true, prefs: store.profile?.prefs || {},
      episodes: list.length <= 400 ? list.map((x, j) => ({ season: 0, episode: j, title: x.name, available: true })) : list.slice(Math.max(0, i - 100), i + 100).map((x) => ({ season: 0, episode: list.indexOf(x), title: x.name, available: true })),
      current: { season: 0, episode: i },
      onEpisode: (_, j) => go(j),
      onNext: list.length > 1 ? () => go(i + 1) : null,
      nextLabel: list[i + 1]?.name,
    });
  }

  function addDialog() {
    const m = openModal(`<h2>M3U Listesi Ekle</h2>
      <div class="tabs"><button class="active" data-t="url">Bağlantı</button><button data-t="file">Dosya yükle</button><button data-t="text">Metin yapıştır</button></div>
      <div class="field"><label>Liste adı</label><input class="input" data-name placeholder="ör. Ulusal Kanallar" maxlength="60"></div>
      <div data-p="url"><div class="field"><label>M3U / M3U8 bağlantısı</label><input class="input" type="url" data-url placeholder="https://…/liste.m3u"></div>
        <p class="note" style="margin:0 0 8px">Hazır herkese açık listeler:</p>
        <div class="chips-scroll" style="flex-wrap:wrap">${EXAMPLES.map((x, i) => `<button class="chip" data-ex="${i}">${esc(x.name)}</button>`).join('')}</div></div>
      <div data-p="file" class="hidden"><div class="field"><label>.m3u / .m3u8 dosyası</label><input class="input" type="file" accept=".m3u,.m3u8,audio/x-mpegurl,application/vnd.apple.mpegurl,text/plain" data-file></div></div>
      <div data-p="text" class="hidden"><div class="field"><label>M3U içeriği</label><textarea class="textarea" rows="7" data-text placeholder="#EXTM3U&#10;#EXTINF:-1 tvg-logo=&quot;…&quot; group-title=&quot;Haber&quot;,Kanal&#10;https://…/index.m3u8"></textarea></div></div>
      ${store.user?.isAdmin ? `<label class="switch" style="margin-top:4px"><input type="checkbox" data-global><span class="sl"></span>Tüm kullanıcılar için ekle (genel liste)</label>` : ''}
      <p class="note">Yalnızca yayın/izleme hakkına sahip olduğunuz kaynakları ekleyin. Bağlantıların https olması ve tarayıcı erişimine (CORS) izin vermesi gerekir.</p>
      <div class="form-error" data-err></div>
      <div class="modal-actions"><button class="btn btn-outline btn-sm" data-cancel>Vazgeç</button><button class="btn btn-red btn-sm" data-ok>Kanalları çek</button></div>`);
    const el = m.el; let tab = 'url';
    el.querySelectorAll('[data-t]').forEach((b) => (b.onclick = () => { tab = b.dataset.t; el.querySelectorAll('[data-t]').forEach((x) => x.classList.toggle('active', x === b)); el.querySelectorAll('[data-p]').forEach((p) => p.classList.toggle('hidden', p.dataset.p !== tab)); }));
    el.querySelectorAll('[data-ex]').forEach((b) => (b.onclick = () => { const x = EXAMPLES[+b.dataset.ex]; el.querySelector('[data-url]').value = x.url; el.querySelector('[data-name]').value ||= x.name; }));
    el.querySelector('[data-cancel]').onclick = () => m.close();
    el.querySelector('[data-ok]').onclick = async (ev) => {
      const err = el.querySelector('[data-err]'); err.textContent = '';
      const name = el.querySelector('[data-name]').value.trim() || 'Listem';
      ev.target.disabled = true; ev.target.textContent = 'Kanallar çekiliyor…';
      try {
        let pl = { id: uid(), name, enabled: true, addedAt: Date.now() }, parsed;
        if (tab === 'url') {
          const url = el.querySelector('[data-url]').value.trim();
          if (!/^https?:\/\//.test(url)) throw new Error('Geçerli bir bağlantı girin.');
          parsed = await fetchM3U(url); pl.url = url;
        } else {
          const text = tab === 'file' ? await el.querySelector('[data-file]').files[0]?.text() : el.querySelector('[data-text]').value;
          if (!text) throw new Error(tab === 'file' ? 'Bir dosya seçin.' : 'İçerik boş.');
          parsed = parseM3U(text);
        }
        if (!parsed.channels.length) throw new Error('Listede kanal bulunamadı.');
        await idbSet('m3u:' + (pl.url || pl.id), { t: Date.now(), channels: parsed.channels });
        if (el.querySelector('[data-global]')?.checked) {
          if (!pl.url) throw new Error('Genel listeler için bağlantı gerekir.');
          await store.saveConfig({ playlists: [...(store.config.playlists || []), { id: pl.id, name: pl.name, url: pl.url }] });
          globals.push({ ...pl, global: true });
        } else { B.playlists.push(pl); B.save(); }
        toast(`${parsed.channels.length} kanal eklendi`, 'ok');
        m.close(); loadAll();
      } catch (e) { err.textContent = e.message; }
      ev.target.disabled = false; ev.target.textContent = 'Kanalları çek';
    };
  }

  function manageDialog() {
    const all = [...globals, ...B.playlists];
    const m = openModal(`<h2>M3U Listelerim</h2>${all.length ? all.map((p) => `<div class="playlist-card"><div class="pl-info"><b>${esc(p.name)} ${p.global ? '<span class="pill blue">Genel</span>' : ''}</b><small>${esc(p.url || 'Dosyadan yüklendi')}</small></div>
      ${!p.global ? `<label class="switch" title="Etkin"><input type="checkbox" data-en="${p.id}" ${p.enabled !== false ? 'checked' : ''}><span class="sl"></span></label>` : ''}
      ${!p.global || store.user?.isAdmin ? `<button class="icon-btn" data-del="${p.id}" data-g="${p.global ? 1 : 0}" aria-label="Sil">${icon('trash')}</button>` : ''}</div>`).join('') : '<p class="note">Henüz liste eklenmedi.</p>'}
      <div class="modal-actions"><button class="btn btn-red btn-sm" data-new>${icon('plus')} Yeni liste</button></div>`);
    m.el.querySelectorAll('[data-en]').forEach((c) => (c.onchange = () => { const p = B.playlists.find((x) => x.id === c.dataset.en); p.enabled = c.checked; B.save(); loadAll(); }));
    m.el.querySelectorAll('[data-del]').forEach((b) => (b.onclick = async () => {
      if (!(await confirmDialog('Listeyi sil', 'Bu M3U listesi ve kanalları kaldırılacak.', 'Sil'))) return;
      const id = b.dataset.del;
      if (b.dataset.g === '1') {
        const p = globals.find((x) => x.id === id);
        await store.saveConfig({ playlists: (store.config.playlists || []).filter((x) => x.id !== id) });
        globals.splice(globals.indexOf(p), 1);
      } else {
        const p = B.playlists.find((x) => x.id === id);
        B.playlists.splice(B.playlists.indexOf(p), 1); B.save();
        idbDel('m3u:' + (p.url || p.id));
      }
      m.close(); loadAll(); toast('Liste silindi');
    }));
    m.el.querySelector('[data-new]').onclick = () => { m.close(); addDialog(); };
  }

  loadAll();
}
