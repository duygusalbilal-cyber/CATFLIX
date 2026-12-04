// Canlı TV — 3 yerleşik M3U kaynağı (ayrı ayrı), yayın akışı (EPG), yedek yayına geçiş, kendi M3U listelerin
import { store } from '../core/store.js';
import { library, loadData } from '../core/library.js';
import { fetchM3U, parseM3U, groupLabel } from '../player/m3u.js';
import { openPlayer } from '../player/player.js';
import { idbGet, idbSet, idbDel } from '../core/idb.js';
import { esc, icon, openModal, toast, confirmDialog, debounce, lazy, uid } from '../core/utils.js';
import { emptyState } from '../ui/components.js';

const PAGE = 120;
const G = 'catflix.guestLive';
const USER_M3U = false; // M3U ekleme yalnızca site sahibinde (depo üzerinden)
const guest = () => { try { return JSON.parse(localStorage.getItem(G)) || { playlists: [], favChannels: [], recent: [] }; } catch { return { playlists: [], favChannels: [], recent: [] }; } };
function bag() {
  if (store.profile) { store.profile.playlists ||= []; store.profile.favChannels ||= []; store.profile.recentChannels ||= []; return { playlists: store.profile.playlists, favChannels: store.profile.favChannels, recent: store.profile.recentChannels, save: () => store.touch() }; }
  const g = guest();
  return { playlists: g.playlists, favChannels: g.favChannels, recent: g.recent, save: () => localStorage.setItem(G, JSON.stringify(g)) };
}

let epgP;
const epg = () => (epgP ||= loadData('epg').then((d) => d.ch || {}).catch(() => ({})));
export function nowNext(map, id) {
  const l = map[id]; if (!l) return null;
  const t = Date.now() / 1000;
  const i = l.findIndex((p) => p[0] <= t && p[1] > t);
  return i >= 0 ? { now: l[i], next: l[i + 1] || null } : null;
}

// Bir kanalı oynat (yedek yayınlar ve kanal değiştirme ile)
export async function playLiveChannel(list, i, { onClose } = {}) {
  const c = list[i]; if (!c) return null;
  const B = bag();
  const r = B.recent, k = r.indexOf(c.id);
  if (k >= 0) r.splice(k, 1);
  r.unshift(c.id); r.splice(40); B.save();
  const map = await epg();
  let p;
  const go = (j) => { p.close(); playLiveChannel(list, (j + list.length) % list.length, { onClose }); };
  const streams = c.st || [];
  const vodLike = streams[0] && /\.(mp4|mkv|webm|avi|mov)($|\?)/i.test(streams[0].u);
  p = openPlayer({
    src: { url: streams[0]?.u, format: 'auto' },
    alternates: streams.slice(1).map((s) => ({ url: s.u, format: 'auto' })),
    title: c.n, subtitle: [groupLabel(c.g), c.srcName].filter(Boolean).join(' · '),
    live: vodLike ? false : 'auto', prefs: store.profile?.prefs || {},
    episodes: list.slice(Math.max(0, i - 150), i + 150).map((x) => ({ season: 0, episode: list.indexOf(x), title: x.n, available: true })),
    current: { season: 0, episode: i },
    onEpisode: (_, j) => go(j), onNext: list.length > 1 ? () => go(i + 1) : null, onPrev: list.length > 1 ? () => go(i - 1) : null,
    nextLabel: list[i + 1]?.n, epg: () => nowNext(map, c.id),
    onClose: () => onClose?.(),
  });
  return p;
}

export async function render(view) {
  if (store.profile?.kids) { view.innerHTML = `<div class="page">${emptyState('kid', 'Canlı TV çocuk profillerinde kapalı', 'Bu bölüm yetişkin profilleri için kullanılabilir.')}</div>`; return; }
  const B = bag();
  view.innerHTML = `<div class="page"><div class="grid channels">${'<div class="card channel sk"><div class="poster-wrap"></div></div>'.repeat(18)}</div></div>`;
  const lib = await library();
  const map = await epg();
  const srcName = Object.fromEntries((lib.liveSources || []).map((s) => [s.id, s.name]));
  const builtIn = lib.live.map((c) => ({ ...c, srcName: c.src.map((s) => srcName[s]).filter(Boolean).join(', ') }));
  let userCh = [];
  const st = { tab: 'all', g: '', q: '', onlyOk: true, shown: PAGE, theme: '' };

  view.innerHTML = `<div class="page">
    <div style="display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:14px;margin-bottom:16px">
      <div><h1 class="page-title"><span class="live-dot" style="vertical-align:middle;margin-right:10px"></span>Canlı TV</h1>
      <p class="page-sub" style="margin:0">${builtIn.length} kanal · yayıncıların ücretsiz sunduğu yayınlar · düzenli sağlık kontrolü ve yedek yayın</p></div>

    </div>
    <div class="chips-scroll" data-tabs style="margin-bottom:10px"></div>
    <div class="chips-scroll" data-themes style="margin:0 0 14px"></div>
    <div class="filters" style="margin-bottom:12px">
      <div class="search-bar" style="flex:1;min-width:200px;margin:0">${icon('search')}<input type="search" data-q placeholder="Kanal ara…" style="height:44px;font-size:15px"></div>
      <select class="select" data-g aria-label="Kategori"></select>
      <label class="switch"><input type="checkbox" data-ok checked><span class="sl"></span>Yalnızca çalışanlar</label>
    </div>
    <div class="grid channels" data-grid></div>
    <div style="text-align:center;margin-top:20px" data-more></div>
    <p class="note" style="margin-top:26px">Kaynaklar: ${(lib.liveSources || []).map((s) => `<a class="link" href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a> (${esc(s.by || '')})`).join(' · ')}. Yayınlar yayıncıların kendi sunucularından oynatılır; bazı kanallar yalnızca belirli ülkelerde açılır ve CATFLIX bölgesel kısıtlamaları aşmaz. ${lib.generated.live ? `Son kontrol: ${new Date(lib.generated.live).toLocaleString('tr')}.` : ''}</p>
  </div>`;
  const grid = view.querySelector('[data-grid]');

  const tabs = () => [['all', 'Tüm Kanallar', builtIn.length], ...(lib.liveSources || []).map((s) => [`src:${s.id}`, s.name, builtIn.filter((c) => c.src.includes(s.id)).length]),
    ['fav', '★ Favoriler', B.favChannels.length], ['recent', 'Son İzlenenler', B.recent.length], ...(userCh.length ? [['user', 'Listelerim', userCh.length]] : [])];
  const drawTabs = () => {
    view.querySelector('[data-tabs]').innerHTML = tabs().map(([k, l, n]) => `<button class="chip ${st.tab === k ? 'active' : ''}" data-t="${esc(k)}">${esc(l)} <small style="opacity:.6">${n}</small></button>`).join('');
  };
  const pool = () => {
    if (st.tab === 'user') return userCh;
    if (st.tab === 'fav') return [...builtIn, ...userCh].filter((c) => B.favChannels.includes(c.id));
    if (st.tab === 'recent') return B.recent.map((id) => builtIn.find((c) => c.id === id) || userCh.find((c) => c.id === id)).filter(Boolean);
    if (st.tab.startsWith('src:')) return builtIn.filter((c) => c.src.includes(st.tab.slice(4)));
    return builtIn;
  };
  const THEMES = [
    ['spor', 'Spor', /spor|sport|tjk|at yarışı/i, ['Spor']],
    ['cocuk', 'Çocuk ve Çizgi Film', /çocuk|cocuk|kids|minika|cartoon|spacetoon|baby|disney|zarok|yumurcak|planet ç/i, ['Çocuk', 'Animasyon']],
    ['sinema', 'Sinema ve Dizi', /sinema|cinema|film|movie|dizi|yeşilçam/i, ['Film', 'Dizi', 'Komedi', 'Klasik']],
    ['aksiyon', 'Aksiyon ve Macera', /action|aksiyon|adventure|macera|thriller|western|kung ?fu|martial/i, []],
    ['komedi', 'Komedi', /comedy|komedi|funny|laugh|güldür/i, ['Komedi']],
    ['haber', 'Haber', /haber|news/i, ['Haber', 'Ekonomi']],
    ['muzik', 'Müzik', /müzik|muzik|music|radyo/i, ['Müzik']],
    ['belgesel', 'Belgesel', /belgesel|documentary|nat geo/i, ['Belgesel', 'Doğa', 'Bilim', 'Kültür']],
  ];
  const inTheme = (c, k) => { const t = THEMES.find((x) => x[0] === k); return !t || t[3].includes(c.g) || t[2].test(c.n); };
  const drawThemes = () => {
    const base = pool().filter((c) => !st.onlyOk || c.user || (!c.http && (c.ok || c.geo || c.st?.[0]?.st === 'unknown')));
    view.querySelector('[data-themes]').innerHTML = [['', 'Tümü'], ...THEMES].map(([k, l]) => {
      const n = k ? base.filter((c) => inTheme(c, k)).length : base.length;
      return n || !k ? `<button class="chip ${st.theme === k ? 'active' : ''}" data-th="${k}">${esc(l)} <small style="opacity:.6">${n}</small></button>` : '';
    }).join('');
  };
  const filtered = () => {
    const q = st.q.toLocaleLowerCase('tr');
    return pool().filter((c) => (!st.onlyOk || c.user || (!c.http && (c.ok || c.geo || c.st?.[0]?.st === 'unknown'))) && (!st.g || c.g === st.g) && (!st.theme || inTheme(c, st.theme)) && (!q || c.n.toLocaleLowerCase('tr').includes(q) || (nowNext(map, c.id)?.now?.[2] || '').toLocaleLowerCase('tr').includes(q)));
  };
  const drawGroups = () => {
    const gs = {}; pool().forEach((c) => { gs[c.g] = (gs[c.g] || 0) + 1; });
    view.querySelector('[data-g]').innerHTML = `<option value="">Tüm kategoriler</option>${Object.entries(gs).sort((a, b) => b[1] - a[1]).map(([g, n]) => `<option value="${esc(g)}" ${st.g === g ? 'selected' : ''}>${esc(groupLabel(g))} (${n})</option>`).join('')}`;
  };
  const drawGrid = () => {
    const list = filtered();
    grid.innerHTML = list.slice(0, st.shown).map((c) => {
      const e = nowNext(map, c.id);
      const s0 = c.st?.[0] || {};
      const p = e ? Math.min(100, ((Date.now() / 1000 - e.now[0]) / (e.now[1] - e.now[0])) * 100) : 0;
      return `<article class="card channel" data-id="${esc(c.id)}" tabindex="0" role="button" aria-label="${esc(c.n)}">
        <div class="poster-wrap">${c.logo ? `<img class="poster" data-src="${esc(c.logo)}" alt="${esc(c.n)}" referrerpolicy="no-referrer">` : `<div class="noimg"><span>${esc(c.n.slice(0, 14))}</span></div>`}
          <button class="fav-star ${B.favChannels.includes(c.id) ? 'on' : ''}" data-fav aria-label="Favori">${icon('star')}</button>
          <div class="ch-badges">${s0.r ? `<span class="pill res-pill">${esc(s0.r)}</span>` : ''}${c.geo ? '<span class="pill gold" title="Yayıncı yalnızca belirli ülkelerde izin veriyor">Bölgesel</span>' : ''}${(c.st?.length || 0) > 1 ? `<span class="pill" title="Yedek yayın sayısı">+${c.st.length - 1}</span>` : ''}</div></div>
        <div class="card-info" style="display:block"><div class="card-title">${esc(c.n)}</div>
          <div class="card-sub">${e ? `<span class="epg-now">${esc(e.now[2])}</span>` : esc(groupLabel(c.g))}</div>${e ? `<div class="epg-bar sm"><i style="width:${p}%"></i></div>` : ''}</div></article>`;
    }).join('') || `<div style="grid-column:1/-1">${emptyState('live', 'Kanal bulunamadı', st.tab === 'user' ? 'Henüz M3U listesi eklemedin.' : 'Filtreleri değiştirmeyi dene.')}</div>`;
    lazy(grid);
    const mw = view.querySelector('[data-more]');
    mw.innerHTML = list.length > st.shown ? `<button class="btn btn-outline btn-sm">Daha fazla göster (${list.length - st.shown})</button>` : '';
    mw.querySelector('button')?.addEventListener('click', () => { st.shown += PAGE; drawGrid(); });
  };
  const redraw = () => { drawTabs(); drawThemes(); drawGroups(); drawGrid(); };
  view.querySelector('[data-themes]').onclick = (e) => { const b = e.target.closest('[data-th]'); if (!b) return; st.theme = b.dataset.th; st.g = ''; st.shown = PAGE; drawThemes(); drawGroups(); drawGrid(); };

  view.querySelector('[data-tabs]').onclick = (e) => { const b = e.target.closest('[data-t]'); if (!b) return; st.tab = b.dataset.t; st.g = ''; st.shown = PAGE; redraw(); };
  view.querySelector('[data-g]').onchange = (e) => { st.g = e.target.value; st.shown = PAGE; drawGrid(); };
  view.querySelector('[data-ok]').onchange = (e) => { st.onlyOk = e.target.checked; drawThemes(); drawGrid(); };
  view.querySelector('[data-q]').oninput = debounce((e) => { st.q = e.target.value.trim(); st.shown = PAGE; drawGrid(); }, 200);
  grid.onclick = (e) => {
    const card = e.target.closest('[data-id]'); if (!card) return;
    const id = card.dataset.id;
    if (e.target.closest('[data-fav]')) {
      e.stopPropagation();
      const i = B.favChannels.indexOf(id);
      if (i >= 0) B.favChannels.splice(i, 1); else B.favChannels.push(id);
      B.save(); e.target.closest('[data-fav]').classList.toggle('on', i < 0);
      toast(i < 0 ? 'Favori kanallara eklendi' : 'Favorilerden çıkarıldı', 'ok'); drawTabs();
      return;
    }
    const list = filtered();
    playLiveChannel(list, list.findIndex((c) => c.id === id), { onClose: () => drawTabs() });
  };
  grid.onkeydown = (e) => { if (e.key === 'Enter' && e.target.dataset.id) e.target.click(); };
  // Kullanıcıların kendi M3U listesi eklemesi kapatıldı: kanal listesi yalnızca site sahibinin
  // GitHub deposundaki kaynaklardan (tools/build_catalog.py → live.json) gelir.
  if (USER_M3U) view.querySelector('[data-add]').onclick = () => addDialog(async () => { userCh = await loadUser(); st.tab = 'user'; redraw(); });
  if (USER_M3U) view.querySelector('[data-manage]').onclick = () => manageDialog(async () => { userCh = await loadUser(); redraw(); });

  async function loadUser() {
    if (!USER_M3U) return [];
    const out = [];
    for (const p of B.playlists.filter((x) => x.enabled !== false)) {
      const ck = 'm3u:' + (p.url || p.id);
      let data = await idbGet(ck);
      if ((!data || Date.now() - data.t > 6 * 3600e3) && p.url) {
        try { const parsed = await fetchM3U(p.url); data = { t: Date.now(), channels: parsed.channels }; await idbSet(ck, data); } catch (e) { toast(`${p.name}: ${e.message}`, 'err'); }
      }
      (data?.channels || []).forEach((c) => out.push({ id: 'u_' + c.uid, n: c.name, logo: c.logo, g: c.group, st: [{ u: c.url }], user: true, srcName: p.name }));
    }
    const seen = new Set();
    return out.filter((c) => (seen.has(c.id) ? false : seen.add(c.id)));
  }
  userCh = await loadUser();
  redraw();

  function addDialog(done) {
    const m = openModal(`<h2>M3U Listesi Ekle</h2>
      <div class="tabs"><button class="active" data-t="url">Bağlantı</button><button data-t="file">Dosya</button><button data-t="text">Metin</button></div>
      <div class="field"><label>Liste adı</label><input class="input" data-name maxlength="60" placeholder="ör. Kendi listem"></div>
      <div data-p="url"><div class="field"><label>M3U / M3U8 bağlantısı</label><input class="input" type="url" data-url placeholder="https://…/liste.m3u"></div></div>
      <div data-p="file" class="hidden"><div class="field"><label>.m3u / .m3u8 dosyası</label><input class="input" type="file" accept=".m3u,.m3u8,audio/x-mpegurl,application/vnd.apple.mpegurl,text/plain" data-file></div></div>
      <div data-p="text" class="hidden"><div class="field"><label>M3U içeriği</label><textarea class="textarea" rows="6" data-text></textarea></div></div>
      <p class="note">Yalnızca yayın/izleme hakkı bulunan kaynakları ekle. Bağlantının https olması ve tarayıcı erişimine (CORS) izin vermesi gerekir.</p>
      <div class="form-error" data-err></div>
      <div class="modal-actions"><button class="btn btn-outline btn-sm" data-cancel>Vazgeç</button><button class="btn btn-red btn-sm" data-ok>Kanalları çek</button></div>`);
    const el = m.el; let tab = 'url';
    el.querySelectorAll('[data-t]').forEach((b) => (b.onclick = () => { tab = b.dataset.t; el.querySelectorAll('[data-t]').forEach((x) => x.classList.toggle('active', x === b)); el.querySelectorAll('[data-p]').forEach((p) => p.classList.toggle('hidden', p.dataset.p !== tab)); }));
    el.querySelector('[data-cancel]').onclick = () => m.close();
    el.querySelector('[data-ok]').onclick = async (ev) => {
      const err = el.querySelector('[data-err]'); err.textContent = '';
      const name = el.querySelector('[data-name]').value.trim() || 'Listem';
      ev.target.disabled = true;
      try {
        const pl = { id: uid(), name, enabled: true, addedAt: Date.now() }; let parsed;
        if (tab === 'url') { const url = el.querySelector('[data-url]').value.trim(); if (!/^https?:\/\//.test(url)) throw new Error('Geçerli bir bağlantı girin.'); parsed = await fetchM3U(url); pl.url = url; }
        else { const text = tab === 'file' ? await el.querySelector('[data-file]').files[0]?.text() : el.querySelector('[data-text]').value; if (!text) throw new Error('İçerik boş.'); parsed = parseM3U(text); }
        if (!parsed.channels.length) throw new Error('Listede kanal bulunamadı.');
        await idbSet('m3u:' + (pl.url || pl.id), { t: Date.now(), channels: parsed.channels });
        B.playlists.push(pl); B.save();
        toast(`${parsed.channels.length} kanal eklendi`, 'ok'); m.close(); done();
      } catch (e) { err.textContent = e.message; }
      ev.target.disabled = false;
    };
  }
  function manageDialog(done) {
    const m = openModal(`<h2>M3U Listelerim</h2>${B.playlists.length ? B.playlists.map((p) => `<div class="playlist-card"><div class="pl-info"><b>${esc(p.name)}</b><small>${esc(p.url || 'Dosyadan yüklendi')}</small></div>
      <label class="switch"><input type="checkbox" data-en="${p.id}" ${p.enabled !== false ? 'checked' : ''}><span class="sl"></span></label><button class="icon-btn" data-del="${p.id}" aria-label="Sil">${icon('trash')}</button></div>`).join('') : '<p class="note">Henüz kendi listeni eklemedin. Yerleşik kanallar "Tüm Kanallar" sekmesinde.</p>'}
      <div class="modal-actions"><button class="btn btn-red btn-sm" data-new>${icon('plus')} Yeni liste</button></div>`);
    m.el.querySelectorAll('[data-en]').forEach((c) => (c.onchange = () => { B.playlists.find((x) => x.id === c.dataset.en).enabled = c.checked; B.save(); done(); }));
    m.el.querySelectorAll('[data-del]').forEach((b) => (b.onclick = async () => {
      if (!(await confirmDialog('Listeyi sil', 'Bu M3U listesi kaldırılacak.', 'Sil'))) return;
      const p = B.playlists.find((x) => x.id === b.dataset.del);
      B.playlists.splice(B.playlists.indexOf(p), 1); B.save(); idbDel('m3u:' + (p.url || p.id));
      m.close(); done(); toast('Liste silindi');
    }));
    m.el.querySelector('[data-new]').onclick = () => { m.close(); addDialog(done); };
  }
}
