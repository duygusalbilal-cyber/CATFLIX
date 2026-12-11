// CATFLIX kütüphanesi — sunucu tarafında derlenen data/*.json dosyalarını okur.
// Hiçbir API anahtarı gerektirmez. Tüm içerikler yasal kaynaklıdır:
//  • youtube.json Hak sahiplerinin resmî YouTube kanalları (filmler, diziler, çizgi filmler, belgeseller)
//  • live.json    Yayıncıların ücretsiz yayınladığı canlı TV kanalları
import { store } from './store.js';

const cache = new Map();
const BAD_KEY = 'catflix.badSources';
const bad = () => { try { return new Set(JSON.parse(localStorage.getItem(BAD_KEY)) || []); } catch { return new Set(); } };
export function markBad(key) { const b = bad(); b.add(key); localStorage.setItem(BAD_KEY, JSON.stringify([...b].slice(-500))); }

export function loadData(name) {
  if (cache.has(name)) return cache.get(name);
  const p = fetch(`data/${name}.json`, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(`${name} yüklenemedi (${r.status})`); return r.json(); });
  cache.set(name, p);
  p.catch(() => cache.delete(name));
  return p;
}
const safe = (name) => loadData(name).catch((e) => { logError('data', e.message); return null; });

export const GENRE_LABELS = {
  aksiyon: 'Aksiyon', macera: 'Macera', komedi: 'Komedi', dram: 'Dram', korku: 'Korku', gerilim: 'Gerilim', bilimkurgu: 'Bilim Kurgu',
  fantastik: 'Fantastik', romantik: 'Romantik', polisiye: 'Polisiye', animasyon: 'Animasyon', savas: 'Savaş', tarihi: 'Tarihî',
  aile: 'Aile', western: 'Western', muzikal: 'Müzikal',
};

const TMDB_IMG = 'https://image.tmdb.org/t/p/';
const archivePoster = (id) => `https://archive.org/services/img/${encodeURIComponent(id)}`;

// Wikimedia Commons video dosyası için küçük resim adresi
function commonsThumb(url) {
  const m = url.match(/upload\.wikimedia\.org\/wikipedia\/commons\/([0-9a-f])\/([0-9a-f]{2})\/([^?]+)/);
  if (!m) return '';
  const file = m[3];
  return `https://upload.wikimedia.org/wikipedia/commons/thumb/${m[1]}/${m[2]}/${file}/640px--${file}.jpg`;
}

// ---------- normalize ----------
export function vodItem(v, series = false) {
  const tm = v.tm || null;
  return {
    key: `vod_${v.id}`, id: v.id, type: 'vod', series, title: tm?.tt || v.t, original: tm?.tt && tm.tt !== v.t ? v.t : '',
    year: v.y || '', date: v.y ? String(v.y) : '', poster: tm?.pp ? TMDB_IMG + 'w342' + tm.pp : v.p || archivePoster(v.id),
    posterHi: tm?.pp ? TMDB_IMG + 'w780' + tm.pp : v.p || archivePoster(v.id),
    backdrop: tm?.bp ? TMDB_IMG + 'w1280' + tm.bp : '', overview: tm?.ov || v.d || '', overviewLang: tm?.ov ? 'tr' : 'en',
    genres: v.g || [], g: v.g || [], runtime: v.r || 0, license: v.lic || '', source: v.src || `https://archive.org/details/${v.id}`,
    url: v.u, eps: v.eps || null, tv: !!v.tv, short: !!v.short, vote: tm?.v || 0, votes: tm?.vc || 0, cast: tm?.cast || [], director: tm?.dir || [],
    lang: v.lang || '', rank: v._i, n: v.n || 0, kind: series ? 'dizi' : 'film',
  };
}
export function mediaItem(m) {
  return { key: `med_${m.id}`, id: m.id, type: 'media', title: m.t, poster: '', backdrop: m.p || commonsThumb(m.u), overview: m.by ? `Yapım: ${m.by}` : '',
    runtime: m.r || 0, license: m.lic, source: m.src, url: m.u, genres: [], cat: m.c, kind: m.c === 'Documentaries' ? 'belgesel' : 'film' };
}
export function ytItem(colId, col, v) {
  return { key: `yt_${v.id}`, id: v.id, type: 'yt', col: colId, title: cleanYt(v.t, col.name), backdrop: `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`,
    poster: '', overview: col.desc, badge: col.name, kind: col.kind, runtime: v.d || 0, genres: v.g || [], g: v.g || [], views: v.v || 0, kids: !!col.kids,
    original: '', year: '', short: false, cat: col.cat, raw: v.t || '' };
}
// Resmî kanalın uluslararası izleyici için İngilizce yazdığı başlıkların Türkçe özgün adları
const TR_TITLES = {
  'i came from the village to the city': 'Köyden İndim Şehire', 'down from the village to the city': 'Köyden İndim Şehire',
  'king of the garbage collectors': 'Çöpçüler Kralı', 'şaban son of şaban': 'Şabanoğlu Şaban', 'tosun pasha': 'Tosun Paşa',
  'hababam class': 'Hababam Sınıfı', 'goodbye hababam class': 'Hababam Sınıfı Güle Güle', 'tarkan: viking blood': 'Tarkan: Viking Kanı',
  'tarkan: the silver saddle': 'Tarkan: Gümüş Eyer', 'tarkan: golden medallion': 'Tarkan: Altın Madalyon', 'tarkan: the mighty hero': 'Tarkan: Güçlü Kahraman',
  'karaoğlan is coming: the treasures of genghis khan': 'Karaoğlan Geliyor: Cengiz Han\'ın Hazineleri', 'beyoğlu beauty': 'Beyoğlu Güzeli',
  'the last sob': 'Son Hıçkırık', 'one day a year': 'Yılda Bir Gün', 'oh where': 'Ah Nerede', 'let it be so': 'Öyle Olsun',
  'my dear brother': 'Canım Kardeşim', 'my deceitful lover': 'Yalancı Yarim', 'the simpleton millionaire': 'Salak Milyoner', 'love your brother': 'Sev Kardeşim',
};

// İngilizce başlıklı yüklemeler (yabancı izleyici için yapılan kopyalar) listelenmez
const EN_WORDS = /\b(the|of|and|my|is|it|be|so|from|with|your|what|how|who|why|forget|love|longing|master|tramp|billionaire|children|family|honor|holiday|special|nightmare|accursed|jinn|spell|knot|cursed|haunting|movie|happy|class|brother|man|woman|girl|boy|village|city|king|queen|night|war|story|return|soldier|servant|teacher|wedding|best|watch|turkish|invasion|cult|nest|frenzy|apocalypse|purgatory|executioner|incident|handsome|miserable|life|world|dream|heart|you|we|for|new|episodes?|minutes|together|guilty|moneybag|fell|struggle|revenge|lost|last|death|blood|love|bride|mother|father|sister|daughter|poor|rich|little|big|black|white|red|street|road|time|ruthless|hero|dark|fire|wind|rain|summer|winter|sea|money|game|bandit|house|rental|don't|waste|energy|mysterious|history|full)\b/i;
// Not: büyük harf başlıklar Türkçe kurala göre küçültülünce 'LIFE' → 'Lıfe' olur; bu yüzden ı Türkçe işareti sayılmaz
export const isEnglishTitle = (t) => {
  const x = t.replace(/ı/g, 'i');
  return !/[çğöşüÇĞİÖŞÜâî]/.test(x) && EN_WORDS.test(x);
};

// Film başlıklarında geçen oyuncu adlarına göre oyuncu satırları ("Jason Statham Filmleri" gibi)
export const STAR_ACTORS = [
  ['Jason Statham', /statham/i], ['Dwayne Johnson', /dwayne\s*johnson|the\s*rock\b/i], ['Jean-Claude Van Damme', /van\s*damme/i],
  ['Steven Seagal', /seagal/i], ['Scott Adkins', /scott\s*adkins/i], ['Sylvester Stallone', /stallone/i], ['Nicolas Cage', /nicolas\s*cage/i],
  ['Bruce Willis', /bruce\s*willis/i], ['Liam Neeson', /liam\s*neeson/i], ['Mel Gibson', /mel\s*gibson/i], ['Jackie Chan', /jackie\s*chan/i],
  ['Chris Hemsworth', /hemsworth/i], ['Dolph Lundgren', /lundgren/i], ['Arnold Schwarzenegger', /schwarzenegger/i], ['Keanu Reeves', /keanu/i],
  ['Kemal Sunal', /kemal\s*sunal/i], ['Şener Şen', /şener\s*şen/i], ['Cüneyt Arkın', /cüneyt\s*ark[ıi]n/i], ['Tarık Akan', /tar[ıi]k\s*akan/i],
];
export function byActor(lib, re) { return lib.films.filter((f) => re.test(f.raw || '') || re.test(f.title)); }

// Çizgi film bölümlerini dizilere ayırma ("Tom ve Jerry", "Ben 10" ...)
const SHOW_SKIP = /tam b[öo]l[üu]m|derleme|saatlik|yeni b[öo]l[üu]m|masha and the bear|^@|compilation|full episode|cartoon ?network|eğlence|bir arada|\d+ b[öo]l[üu]m|sürpriz|youtube'da|koleksiyon/i;
// Büyük harfli başlığı düzeltme: Türkçe kelimeler Türkçe kurala (KAYIP → Kayıp), İngilizce adlar genel kurala (ULTIMATE → Ultimate)
const EN_WORDS_UP = new Set(['TIME', 'TITANS', 'ULTIMATE', 'ALIEN', 'CITY', 'LIMITED', 'MINI', 'KIDS', 'BIG', 'WILD', 'NINJAGO', 'FRIENDS', 'GIRLS', 'IT']);
const lowTr = (w) => w.toLocaleLowerCase('tr'), lowEn = (w) => w.toLowerCase();
const trTitle = (s) => {
  const trSeg = /[ŞĞÜÖÇİ]/.test(s);
  return s.split(/\s+/).map((w, i) => {
    const [base, suf] = w.split(/(?=['’])/);
    const tr = /[ŞĞÜÖÇİ]/.test(base) || (trSeg && /I/.test(base) && !EN_WORDS_UP.has(base.replace(/[^A-ZÇĞİÖŞÜ]/g, '')));
    let low = (tr ? lowTr(base) : lowEn(base)) + (suf ? lowTr(suf) : '');
    if (i > 0 && /^(ve|ile)$/.test(low)) return low;
    return low.replace(/\p{L}/u, (c) => c.toLocaleUpperCase(tr ? 'tr' : 'en'));
  }).join(' ');
};
const ALIASES = [[/^ben ?10/, 'Ben 10'], [/^adventure ?time/, 'Adventure Time'], [/^teen ?titans/, 'Teen Titans Go!'], [/gumball/, "Gumball'ın Muhteşem Tuhaf Dünyası"],
  [/^s[üu]rekli dizi/, 'Sürekli Dizi'], [/scooby/, 'Scooby Doo'], [/^tom (ve|and) jerry/, 'Tom ve Jerry'], [/^lego city/, 'Lego City'], [/^powerpuff/, 'Powerpuff Girls'], [/^kral [şs]akir/, 'Kral Şakir']];
const cleanSeg = (p) => p.replace(/[\u{1F300}-\u{1FAFF}☀-➿​]/gu, '').replace(/@\S+/g, '').replace(/#\S+/g, '').trim();
const segKey = (p) => {
  let t = p.toLocaleLowerCase('tr').replace(/^(yeni|nostaljik?)\s+/, '').split(':')[0].replace(/\b1o\b/, '10').replace(/\s+max$/, '').trim();
  for (const [re, name] of ALIASES) if (re.test(t)) return name;
  return t.replace(/ı/g, 'i').replace(/[^a-z0-9çğöşü]+/g, ' ').trim(); // ı/i ve noktalama farkları aynı dizi sayılır
};
// Bir çizgi film bölümünün hangi diziye ait olduğu: başlıktaki "|" ile ayrılmış parçalardan, kanalda en az 3 kez geçen dizi adı
function showMap(items) {
  const cnt = new Map(), cands = new Map(), label = new Map();
  for (const x of items) {
    const parts = (x.raw || '').split('|').map(cleanSeg).filter((p) => p && p.length <= 45 && !SHOW_SKIP.test(p.toLocaleLowerCase('tr')) && !/canl[ıi]|sezon|part \d|^\d/i.test(p));
    const keys = [];
    for (const p of parts) {
      const k = segKey(p); if (k.length < 3 || keys.includes(k)) continue;
      keys.push(k);
      // Görünen ad: karışık harfli (düzgün yazılmış) hâli tercih edilir
      const disp = p.split(':')[0].replace(/^(YENİ|Yeni|NOSTALJİK?|Nostaljik)\s+/, '').trim();
      if (!label.has(k) || (label.get(k) === label.get(k).toLocaleUpperCase('tr') && disp !== disp.toLocaleUpperCase('tr'))) label.set(k, disp);
    }
    cands.set(x, keys);
    keys.forEach((k) => cnt.set(k, (cnt.get(k) || 0) + 1));
  }
  const out = new Map();
  for (const [x, keys] of cands) {
    const best = keys.filter((k) => cnt.get(k) >= 2).sort((a, b) => cnt.get(b) - cnt.get(a))[0];
    if (!best) continue;
    const l = label.get(best) || best;
    out.set(x, ALIASES.some(([, n]) => n === best) ? best : (l === l.toLocaleUpperCase('tr') ? trTitle(l) : l));
  }
  return out;
}
export function showOf(x, map) {
  if (x.col === 'cartoonnetworktr') return map ? map.get(x) || '' : '';
  return x.badge || '';
}
export function cartoonShows(items, min = 4) {
  const cn = showMap(items.filter((x) => x.col === 'cartoonnetworktr'));
  const m = new Map();
  for (const x of items) {
    const n = showOf(x, cn); if (!n) continue;
    if (!m.has(n)) m.set(n, []);
    m.get(n).push(x);
  }
  return [...m.entries()].filter(([, l]) => l.length >= min).sort((a, b) => b[1].length - a[1].length);
}

export function cleanYt(s, chName = '') {
  if (!s) return '';
  let t = s.replace(/^(bir .{2,40}? (filmi|klasiği)|karşınızda .{2,80}? filmi|.{2,40}?bir film\s*[-–])\s*:?\s*/iu, '').replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}]/gu, '').replace(/#\S+/g, '').trim();
  // "Film Adı | 4K Restore | Oyuncular" → "Film Adı"; "Dizi | 3. Bölüm | 4K" → "Dizi 3. Bölüm"
  const parts = t.split(/\s+[|｜]\s+/).map((x) => x.trim()).filter(Boolean);
  if (parts.length > 1) {
    t = parts[0];
    if (!/bölüm/i.test(parts[0]) && /^\d+\.?\s*bölüm/i.test(parts[1])) t = `${parts[0]} ${parts[1]}`;
  }
  t = t.replace(/\s*[-–]\s*(full hd|hd|tek parça|full film|türk filmi|yerli film|restorasyonlu|restored.*|tamamı|full|4k.*)$/i, '')
    .replace(/\((full hd|hd|tek parça|restorasyonlu|1080p|4k[^)]*)\)/ig, '').replace(/\s*\([^)]*,[^)]*\)\s*$/, '');
  if (chName) t = t.replace(new RegExp(`\\s*[-–]\\s*${chName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i'), '');
  t = t.replace(/\s*\([^)]*\)/g, '').replace(/\s+(4k|full hd|restored|remastered)\b.*$/i, '').replace(/\s{2,}/g, ' ').trim();
  t = t.replace(/\s+[-–—]\s+[^-–—]*[&,][^-–—]*$/, '').replace(/\s*[-–—]\s*$/, '').trim();
  t = t.replace(/\s+I\s+.*$/, '').replace(/\s+((türk|yerli)\s+)?((komedi|dram|korku|aksiyon|romantik)\s+)?(filmi?\s+)?(hd\s+|full\s+)*[iİ]zle$/iu, '').trim();
  t = t.replace(/\s*[-–:]\s*türk\s+\S+\s+filmi$/iu, '').trim();
  t = TR_TITLES[t.toLowerCase()] || t;
  // TAMAMI BÜYÜK HARF başlıkları düzelt
  if (t.length > 4 && t === t.toLocaleUpperCase('tr')) t = t.toLocaleLowerCase('tr').replace(/(^|[\s(.'-])(\p{L})/gu, (m, a, b) => a + b.toLocaleUpperCase('tr'));
  return t || s;
}

// ---------- kütüphane ----------
let libP;
export function library() {
  libP ||= Promise.all([safe('youtube'), safe('live')]).then(([yt, live]) => {
    const badSet = bad();
    const ytCols = yt?.collections || {};
    const ytCats = yt?.categories || [];
    const youtube = {};
    for (const [id, c] of Object.entries(ytCols)) youtube[id] = { ...c, items: (c.videos || []).map((v) => ytItem(id, c, v)).filter((x) => !badSet.has(x.key) && !isEnglishTitle(x.title)) };
    // Filmler: resmî kanallardaki tam filmler, izlenmeye göre sıralı
    const films = Object.values(youtube).filter((c) => c.kind === 'film').flatMap((c) => c.items)
      .sort((a, b) => b.views - a.views).map((x, i) => ({ ...x, rank: i, n: i }));
    films.forEach((f) => { youtube[f.col].items[youtube[f.col].items.findIndex((x) => x.key === f.key)] = f; });
    const byKey = new Map();
    Object.values(youtube).flatMap((c) => c.items).forEach((x) => byKey.set(x.key, x));
    const series = Object.values(youtube).filter((c) => c.kind === 'dizi').flatMap((c) => c.items);
    return { films, series, youtube, ytCats, live: (live?.channels || []).filter((c) => !/kurdistan|kurdsat|rudaw|\bk24\b/i.test(`${c.n} ${c.id}`)), liveSources: live?.sources || [], byKey,
      generated: { yt: yt?.generated, live: live?.generated } };
  });
  return libP;
}
export function resetLibrary() { libP = null; cache.clear(); }

// Kategoriye göre (tekrarsız) filmler
export function byGenre(lib, genre, { primaryOnly = false } = {}) {
  return lib.films.filter((f) => (primaryOnly ? f.g[0] === genre : f.g.includes(genre)));
}

// Hata günlüğü (yönetim panelinde görüntülenir)
export function logError(scope, message, extra = '') {
  try {
    const k = 'catflix.errlog';
    const l = JSON.parse(localStorage.getItem(k) || '[]');
    l.unshift({ t: Date.now(), scope, message: String(message).slice(0, 300), extra: String(extra).slice(0, 300) });
    localStorage.setItem(k, JSON.stringify(l.slice(0, 120)));
  } catch {}
}
export const errorLog = () => { try { return JSON.parse(localStorage.getItem('catflix.errlog') || '[]'); } catch { return []; } };

export const isKidsItem = (x) => x.kids === true || x.kidsSafe === true;
export const kidsFilter = (items) => (store.profile?.kids ? items.filter(isKidsItem) : items);
