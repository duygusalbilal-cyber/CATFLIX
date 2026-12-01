// M3U / M3U8 çalma listesi ayrıştırıcı (IPTV kanal listeleri)
// #EXTM3U, #EXTINF:-1 tvg-id="" tvg-name="" tvg-logo="" group-title="",Kanal Adı
// Ayrıca #EXTGRP, #EXTVLCOPT (user-agent/referrer bilgi amaçlı) satırlarını okur.

export function parseM3U(text) {
  const lines = text.replace(/\r/g, '').split('\n');
  if (!lines.some((l) => l.trim().startsWith('#EXTINF')) && !lines.some((l) => /^https?:\/\//.test(l.trim()))) {
    throw new Error('Geçerli bir M3U listesi değil.');
  }
  const header = {};
  const hm = lines[0]?.match(/#EXTM3U(.*)/);
  if (hm) for (const [, k, v] of hm[1].matchAll(/([\w-]+)="([^"]*)"/g)) header[k] = v;
  const out = [];
  let cur = null;
  for (let raw of lines) {
    const l = raw.trim();
    if (!l) continue;
    if (l.startsWith('#EXTINF')) {
      cur = { attrs: {} };
      const comma = findTitleComma(l);
      const attrPart = l.slice(0, comma);
      cur.name = l.slice(comma + 1).trim();
      for (const [, k, v] of attrPart.matchAll(/([\w-]+)="([^"]*)"/g)) cur.attrs[k.toLowerCase()] = v;
    } else if (l.startsWith('#EXTGRP:')) {
      if (cur) cur.attrs['group-title'] ||= l.slice(8).trim();
    } else if (l.startsWith('#EXTVLCOPT:')) {
      if (cur) { const [k, v] = l.slice(11).split('='); (cur.opts ||= {})[k] = v; }
    } else if (!l.startsWith('#')) {
      const c = cur || { attrs: {}, name: '' };
      const url = l;
      const a = c.attrs;
      const name = c.name || a['tvg-name'] || url.split('/').pop();
      out.push({
        id: a['tvg-id'] || hash(url),
        name,
        logo: a['tvg-logo'] || '',
        group: (a['group-title'] || 'Diğer').split(';')[0].trim() || 'Diğer',
        country: a['tvg-country'] || '',
        lang: a['tvg-language'] || '',
        url,
        uid: hash(url + name),
      });
      cur = null;
    }
  }
  return { header, channels: out };
}

// Başlıktaki virgül (tırnak içindeki virgülleri atla)
function findTitleComma(l) {
  let q = false;
  for (let i = 0; i < l.length; i++) {
    if (l[i] === '"') q = !q;
    else if (l[i] === ',' && !q) return i;
  }
  return l.length;
}

function hash(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

// Grup adlarını Türkçeleştir (iptv-org kategorileri vb.)
const GROUP_TR = {
  general: 'Genel', news: 'Haber', sports: 'Spor', movies: 'Film', series: 'Dizi', music: 'Müzik', kids: 'Çocuk', documentary: 'Belgesel',
  entertainment: 'Eğlence', religious: 'Dini', education: 'Eğitim', business: 'Ekonomi', cooking: 'Yemek', travel: 'Gezi', lifestyle: 'Yaşam',
  culture: 'Kültür', comedy: 'Komedi', animation: 'Animasyon', classic: 'Klasik', family: 'Aile', legislative: 'Meclis', outdoor: 'Doğa',
  science: 'Bilim', shop: 'Alışveriş', weather: 'Hava Durumu', auto: 'Otomobil', relax: 'Rahatlama', undefined: 'Diğer', other: 'Diğer',
};
export const groupLabel = (g) => GROUP_TR[String(g).toLowerCase()] || g;

export async function fetchM3U(url) {
  let r;
  try { r = await fetch(url, { cache: 'no-store' }); }
  catch { throw new Error('Listeye ulaşılamadı. Sunucu tarayıcıdan erişime (CORS) izin vermiyor olabilir; listeyi dosya olarak yüklemeyi deneyin.'); }
  if (!r.ok) throw new Error(`Liste indirilemedi (HTTP ${r.status}).`);
  const t = await r.text();
  return parseM3U(t);
}
