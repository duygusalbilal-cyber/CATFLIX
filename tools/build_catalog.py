#!/usr/bin/env python3
"""
CATFLIX katalog derleyici — GitHub Actions'ta düzenli çalışır, sonuçları data/ klasörüne yazar.

Üretilen dosyalar (site bunları aynı alan adından okur, tarayıcıda API anahtarı gerekmez):
  data/vod.json      Kamu malı / Creative Commons film ve diziler (Internet Archive, dearbulut/iptv kataloğu)
  data/media.json    Açık lisanslı belgesel ve medya (Nexonic open media listesi)
  data/live.json     Türkiye ve Türkçe canlı TV — 3 M3U kaynağı birleştirilir, yinelenenler tek kanalda toplanır,
                     her yayın için sağlık durumu ve çözünürlük işaretlenir, çalışmayanlar elenir
  data/epg.json      Yayın akışı (şimdi / sonra), önümüzdeki 30 saat
  data/youtube.json  Resmî YouTube kanallarından tam filmler / bölümler (süre ve kanal doğrulamalı)
  data/report.json   Derleme raporu (hangi kaynak çalıştı, kaç kayıt, uyarılar)

Gizli anahtarlar (isteğe bağlı) GitHub Secrets'tan gelir, siteye/koda yazılmaz:
  TMDB_KEY  → kamu malı filmlerin Türkçe adı, özeti, afişi, puanı ve oyuncuları
"""
import gzip, json, os, re, subprocess, sys, time, hashlib, unicodedata
import urllib.request, urllib.parse, urllib.error
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone, timedelta

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'data')
os.makedirs(OUT, exist_ok=True)
UA = 'Mozilla/5.0 (CATFLIX catalog builder; +https://github.com/duygusalbilal-cyber/CATFLIX)'
# Yerel test: {"url": "/yerel/dosya"} eşlemesi
LOCAL = json.loads(os.environ.get('CATFLIX_LOCAL_MAP', '{}'))
REPORT = {'generated': None, 'sources': {}, 'warnings': []}

LIVE_SOURCES = [
    {'id': 'dearbulut-tr', 'name': 'Türkiye TV', 'by': 'IPTV Nexus (dearbulut)', 'url': 'https://dearbulut.github.io/iptv/playlists/country/tr.m3u'},
    {'id': 'nexonic-tr', 'name': 'Nexonic Türkiye', 'by': 'Nexonic IPTV', 'url': 'https://nexonic-technologies.github.io/nexonic-iptv/playlists/countries/tr.m3u'},
    {'id': 'iptvorg-tur', 'name': 'Türkçe Kanallar', 'by': 'iptv-org', 'url': 'https://iptv-org.github.io/iptv/languages/tur.m3u'},
    {'id': 'iptvorg-tr', 'name': 'Türkiye Kanalları', 'by': 'iptv-org', 'url': 'https://iptv-org.github.io/iptv/countries/tr.m3u'},
    # Free-TV/IPTV yalnızca ücretsiz ve yasal (FTA) kanalları listeler
    {'id': 'freetv-tr', 'name': 'Free-TV Türkiye', 'by': 'Free-TV/IPTV', 'url': 'https://raw.githubusercontent.com/Free-TV/IPTV/master/playlists/playlist_turkey.m3u8'},
]
VOD_CATALOG = 'https://raw.githubusercontent.com/dearbulut/iptv/state/vod/catalog.json'
VOD_M3U = {'movies': 'https://dearbulut.github.io/iptv/playlists/vod/movies.m3u', 'series': 'https://dearbulut.github.io/iptv/playlists/vod/series.m3u'}
HEALTH = 'https://raw.githubusercontent.com/dearbulut/iptv/state/health.json'
EPG_FALLBACK = 'https://raw.githubusercontent.com/dearbulut/iptv/state/epg/tvplus-com-tr.xml.gz'
MEDIA = 'https://nexonic-technologies.github.io/nexonic-iptv/playlists/media/all.m3u'


def log(*a):
    print('[catflix]', *a, flush=True)


def warn(msg):
    log('UYARI:', msg)
    REPORT['warnings'].append(msg)


def fetch(url, binary=False, timeout=60, tries=3):
    if url in LOCAL:
        with open(LOCAL[url], 'rb') as f:
            b = f.read()
        return b if binary else b.decode('utf-8', 'replace')
    last = None
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept-Encoding': 'identity'})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                b = r.read()
            return b if binary else b.decode('utf-8', 'replace')
        except Exception as e:  # noqa
            last = e
            time.sleep(2 * (i + 1))
    raise RuntimeError(f'{url}: {last}')


def write(name, obj):
    p = os.path.join(OUT, name)
    with open(p, 'w', encoding='utf-8') as f:
        json.dump(obj, f, ensure_ascii=False, separators=(',', ':'))
    log(f'{name}: {os.path.getsize(p) // 1024} KB')


def norm_name(s):
    s = unicodedata.normalize('NFKD', s or '').encode('ascii', 'ignore').decode().lower()
    s = re.sub(r'\b(hd|fhd|uhd|sd|4k|tv|tr|turkiye|turkey|canli|live)\b', ' ', s)
    return re.sub(r'[^a-z0-9]+', '', s)


# ---------------------------------------------------------------- M3U
ATTR = re.compile(r'([\w-]+)="([^"]*)"')


def parse_m3u(text):
    out, cur, header = [], None, {}
    lines = text.replace('\r', '').split('\n')
    if lines and lines[0].startswith('#EXTM3U'):
        header = {k.lower(): v for k, v in ATTR.findall(lines[0])}
    for raw in lines:
        l = raw.strip()
        if not l:
            continue
        if l.startswith('#EXTINF'):
            q, cut = False, len(l)
            for i, ch in enumerate(l):
                if ch == '"':
                    q = not q
                elif ch == ',' and not q:
                    cut = i
                    break
            m = re.match(r'#EXTINF:\s*(-?\d+(?:\.\d+)?)', l)
            cur = {'attrs': {k.lower(): v for k, v in ATTR.findall(l[:cut])}, 'name': l[cut + 1:].strip(), 'dur': float(m.group(1)) if m else -1}
        elif l.startswith('#EXTGRP:') and cur is not None:
            cur['attrs'].setdefault('group-title', l[8:].strip())
        elif not l.startswith('#'):
            c = cur or {'attrs': {}, 'name': '', 'dur': -1}
            c['url'] = l
            out.append(c)
            cur = None
    return header, out


GROUP_TR = {
    'general': 'Genel', 'news': 'Haber', 'sports': 'Spor', 'movies': 'Film', 'series': 'Dizi', 'music': 'Müzik', 'kids': 'Çocuk',
    'documentary': 'Belgesel', 'entertainment': 'Eğlence', 'religious': 'Dini', 'education': 'Eğitim', 'business': 'Ekonomi',
    'cooking': 'Yemek', 'travel': 'Gezi', 'lifestyle': 'Yaşam', 'culture': 'Kültür', 'comedy': 'Komedi', 'animation': 'Animasyon',
    'classic': 'Klasik', 'family': 'Aile', 'legislative': 'Meclis', 'outdoor': 'Doğa', 'science': 'Bilim', 'shop': 'Alışveriş',
    'weather': 'Hava Durumu', 'auto': 'Otomobil', 'relax': 'Rahatlama', 'undefined': 'Diğer', 'other': 'Diğer', 'local': 'Yerel',
    'public': 'Kamu', 'regional': 'Bölgesel',
}


def group_tr(g):
    g = (g or '').split(';')[0].strip()
    return GROUP_TR.get(g.lower(), g or 'Diğer')


# Yayınlanmayacak kanallar (ad ya da tvg-id ile)
BLOCKED_CHANNELS = re.compile(r'kurdistan|kurdsat|rudaw|\bk24\b', re.I)
# Yayıncının kendi CDN'i olmayan aktarımlar: IP adresli sunucular, vekil/çözücü servisler, süreli token'lı bağlantılar.
# Bunlar çoğunlukla ücretli kanalların izinsiz yeniden yayınıdır; yayınlanmaz.
UNLICENSED_STREAM = re.compile(r'^https?://(\d{1,3}\.){3}\d{1,3}[:/]|workers\.dev|alwaysdata|resolver|\.lat/|\.xyz[:/]|playhd|androstream|vavoo|[?&]token=', re.I)

# Tür kanalları (yalnızca Türk kanalları): iptv-org'un herkese açık yayın listeleri (kategori bazında). Her yayın derlemede tek tek test edilir;
# yalnızca tarayıcıda oynayabilenler (https, CORS izni, geçerli HLS) eklenir. Bölge kısıtlı / 7-24 olmayan / özel başlık
# isteyen yayınlar ve yetişkin içerik alınmaz.
GENRE_SOURCES = [
    ('movies', 'Film', 120), ('sports', 'Spor', 100), ('kids', 'Çocuk', 70), ('animation', 'Animasyon', 60),
    ('comedy', 'Komedi', 60), ('classic', 'Klasik', 50), ('series', 'Dizi', 60), ('documentary', 'Belgesel', 60),
]
NSFW = re.compile(r'xxx|adult|erotic|playboy|hustler|brazzers|redlight|\+18|18\+', re.I)
SITE_ORIGIN = 'https://duygusalbilal-cyber.github.io'


def probe_stream(url):
    """Yayın CATFLIX'te (tarayıcıda) oynayabilir mi: https, CORS izni ve içinde parça olan geçerli HLS listesi."""
    h = {'User-Agent': UA, 'Origin': SITE_ORIGIN, 'Referer': SITE_ORIGIN + '/'}
    def get(u, n):
        with urllib.request.urlopen(urllib.request.Request(u, headers=h), timeout=7) as r:
            if r.headers.get('Access-Control-Allow-Origin', '') not in ('*', SITE_ORIGIN):
                return None, None
            return r.geturl(), r.read(n).decode('utf-8', 'replace')
    try:
        final, body = get(url, 200000)
        if not body or '#EXTM3U' not in body[:300] or not final.startswith('https://'):
            return False
        if '#EXT-X-STREAM-INF' in body:
            subs = [l.strip() for l in body.splitlines() if l.strip() and not l.startswith('#')]
            if not subs:
                return False
            sub = urllib.parse.urljoin(final, subs[0])
            if not sub.startswith('https://'):
                return False
            _, body = get(sub, 120000)
            if not body:
                return False
        return '#EXTINF' in body
    except Exception:
        return False


def add_genre_channels(by_key, channels):
    cand, seen = [], set()
    for cat, grp, cap in GENRE_SOURCES:
        sid = 'iptvorg-' + cat
        try:
            _, items = parse_m3u(fetch(f'https://iptv-org.github.io/iptv/categories/{cat}.m3u'))
        except Exception as e:
            warn(f'iptv-org {cat} alınamadı: {e}')
            continue
        REPORT['sources'][sid] = len(items)
        for it in items:
            a, u = it['attrs'], it['url']
            raw = it['name'] or a.get('tvg-name', '')
            if not u.startswith('https://') or UNLICENSED_STREAM.search(u):
                continue
            if re.search(r'geo-blocked|not 24/7', raw, re.I) or 'http-referrer' in a or 'http-user-agent' in a:
                continue
            name = re.sub(r'\s*\((\d{3,4}[pi]|geo-blocked|not 24/7)\)', '', raw, flags=re.I).replace('Ⓖ', '').replace('Ⓨ', '').strip()
            if not name or NSFW.search(name) or NSFW.search(a.get('group-title', '')) or BLOCKED_CHANNELS.search(name):
                continue
            tvg = a.get('tvg-id', '').split('@')[0]
            # Yalnızca Türk kanalları (yabancı kanallar istenmiyor)
            if not (tvg.lower().endswith('.tr') or re.search(r'\b(tr|türk|turk)\b', a.get('tvg-country', '') + ' ' + a.get('tvg-language', ''), re.I)):
                continue
            key = tvg.lower() if tvg else 'n:' + norm_name(name)
            if key in by_key or key in seen:
                continue
            seen.add(key)
            res = (re.search(r'\((\d{3,4}[pi])\)', raw) or [None, None])[1]
            cand.append({'cat': cat, 'grp': grp, 'cap': cap, 'sid': sid, 'key': key, 'tvg': tvg, 'name': name, 'logo': a.get('tvg-logo', ''), 'u': u, 'r': res})
    log(f'tür kanalları: {len(cand)} aday test ediliyor')
    with ThreadPoolExecutor(64) as ex:
        oks = list(ex.map(lambda c: probe_stream(c['u']), cand))
    # Kota dolarken alfabetik değil, en yüksek çözünürlüklü yayınlar önce alınır
    pairs = sorted(zip(cand, oks), key=lambda x: (x[0]['cat'], -int(re.sub(r'\D', '', x[0]['r'] or '0') or 0)))
    per = {}
    for c, ok in pairs:
        if not ok or per.get(c['cat'], 0) >= c['cap']:
            continue
        per[c['cat']] = per.get(c['cat'], 0) + 1
        ch = {'id': c['tvg'] or c['key'], 'n': c['name'], 'logo': c['logo'], 'g': c['grp'], 'lang': 'tur', 'src': [c['sid']],
              'st': [{'u': c['u'], 's': c['sid'], 'st': 'online', 'r': c['r'], 'l': None}]}
        by_key[c['key']] = ch
        channels.append(ch)
    REPORT['sources']['tur_kanallari_calisan'] = per
    log('tür kanalları eklendi:', per)
    return [{'id': 'iptvorg-' + cat, 'name': f'{grp} kanalları', 'by': 'iptv-org', 'url': f'https://iptv-org.github.io/iptv/categories/{cat}.m3u', 'count': per.get(cat, 0)} for cat, grp, _ in GENRE_SOURCES]


def build_live():
    health = {}
    try:
        for h in json.loads(fetch(HEALTH, timeout=120)):
            health[h['url']] = h
        REPORT['sources']['health'] = len(health)
    except Exception as e:
        warn(f'Sağlık verisi alınamadı: {e}')
    channels, by_key, tvg_urls = [], {}, []
    for src in LIVE_SOURCES:
        try:
            header, items = parse_m3u(fetch(src['url']))
            if header.get('x-tvg-url') or header.get('url-tvg'):
                tvg_urls.append(header.get('x-tvg-url') or header.get('url-tvg'))
        except Exception as e:
            warn(f"{src['name']} alınamadı: {e}")
            REPORT['sources'][src['id']] = 0
            continue
        REPORT['sources'][src['id']] = len(items)
        src['count'] = len(items)
        for it in items:
            a = it['attrs']
            url = it['url']
            if not re.match(r'^https?://', url):
                continue
            tvg = a.get('tvg-id', '').split('@')[0]
            name = re.sub(r'\s*\((\d{3,4}p|geo-blocked|not 24/7)\)', '', it['name'] or a.get('tvg-name', ''), flags=re.I).replace('Ⓖ', '').replace('Ⓨ', '').strip()
            if BLOCKED_CHANNELS.search(name) or BLOCKED_CHANNELS.search(tvg):
                continue
            if UNLICENSED_STREAM.search(url):
                REPORT['sources']['canli_izinsiz_elenen'] = REPORT['sources'].get('canli_izinsiz_elenen', 0) + 1
                continue
            key = tvg.lower() if tvg else 'n:' + norm_name(name)
            if not key or key == 'n:':
                continue
            h = health.get(url, {})
            st = h.get('status') or 'unknown'
            if st in ('offline', 'error', 'timeout') and (h.get('failures') or 0) >= 2:
                continue  # sürekli bozuk: yayınlanmaz
            res = (h.get('media') or {}).get('resolution') or (re.search(r'\((\d{3,4}p)\)', it['name'] or '') or [None, None])[1]
            stream = {'u': url, 's': src['id'], 'st': st, 'r': res, 'l': h.get('latency_ms')}
            if 'http-referrer' in a:
                stream['ref'] = a['http-referrer']
            ch = by_key.get(key)
            if not ch:
                ch = {'id': tvg or key, 'n': name, 'logo': a.get('tvg-logo', ''), 'g': group_tr(a.get('group-title')),
                      'lang': a.get('tvg-language', ''), 'src': [], 'st': []}
                by_key[key] = ch
                channels.append(ch)
            if src['id'] not in ch['src']:
                ch['src'].append(src['id'])
            if not ch['logo'] and a.get('tvg-logo'):
                ch['logo'] = a['tvg-logo']
            if all(s['u'] != url for s in ch['st']):
                ch['st'].append(stream)
    genre_srcs = add_genre_channels(by_key, channels)
    # Yalnızca Türkçe yayın yapan kanallar: dili belirtilip Türkçe olmayanlar ve Türkçe listede görünen yabancı kanallar elenir
    def turkish(ch):
        lang = (ch.get('lang') or '').lower()
        if lang:
            return 'tur' in lang or 'turkish' in lang
        suffix = ch['id'].rsplit('.', 1)[-1].lower() if '.' in ch['id'] else 'tr'
        return suffix not in ('fr', 'us', 'ca', 'ir', 'uk', 'gb', 'it', 'es') or re.search(r't[üu]rkiye|turkey', ch['n'], re.I)
    before = len(channels)
    channels[:] = [c for c in channels if turkish(c)]
    REPORT['sources']['yabanci_elenen'] = before - len(channels)
    rank = {'online': 0, 'unknown': 1, 'blocked': 2, 'timeout': 3, 'error': 4, 'offline': 5}
    for ch in channels:
        # https yayınlar önce (GitHub Pages https olduğundan tarayıcı http yayınları engeller)
        ch['st'].sort(key=lambda s: (not s['u'].startswith('https://'), rank.get(s['st'], 9), s.get('l') or 9999))
        secure = [s for s in ch['st'] if s['u'].startswith('https://')]
        best = secure[0]['st'] if secure else 'insecure'
        ch['ok'] = best == 'online'
        ch['geo'] = best == 'blocked'
        if not secure:
            ch['http'] = 1
    channels.sort(key=lambda c: (not c['ok'], bool(c.get('intl')), c['n'].lower()))  # Türk kanalları önce
    write('live.json', {'generated': now_iso(), 'sources': [{k: s.get(k) for k in ('id', 'name', 'by', 'url', 'count')} for s in LIVE_SOURCES] + genre_srcs, 'channels': channels})
    return channels, tvg_urls


# ---------------------------------------------------------------- EPG
def build_epg(channels, tvg_urls):
    ids = {c['id'] for c in channels}
    ids |= {c['id'] + '@SD' for c in channels} | {c['id'] + '@HD' for c in channels}
    parts = []
    for u in dict.fromkeys(tvg_urls + [EPG_FALLBACK]):  # tüm kaynaklar birleştirilir
        try:
            b = fetch(u, binary=True, timeout=120)
            parts.append(gzip.decompress(b).decode('utf-8', 'replace') if b[:2] == b'\x1f\x8b' else b.decode('utf-8', 'replace'))
        except Exception as e:
            warn(f'EPG alınamadı ({u}): {e}')
    REPORT['sources']['epg'] = len(parts)
    data = '\n'.join(parts)
    if not data:
        write('epg.json', {'generated': now_iso(), 'ch': {}})
        return
    now = datetime.now(timezone.utc)
    lo, hi = now - timedelta(hours=3), now + timedelta(hours=30)
    out = {}
    for m in re.finditer(r'<programme start="([^"]+)" stop="([^"]+)" channel="([^"]+)"[^>]*>(.*?)</programme>', data, re.S):
        cid = m.group(3).split('@')[0]
        if cid not in ids and m.group(3) not in ids:
            continue
        try:
            st = datetime.strptime(m.group(1)[:20].strip(), '%Y%m%d%H%M%S %z')
            sp = datetime.strptime(m.group(2)[:20].strip(), '%Y%m%d%H%M%S %z')
        except ValueError:
            continue
        if sp < lo or st > hi:
            continue
        body = m.group(4)
        t = re.search(r'<title[^>]*>(.*?)</title>', body, re.S)
        c = re.search(r'<category[^>]*>(.*?)</category>', body, re.S)
        d = re.search(r'<desc[^>]*>(.*?)</desc>', body, re.S)
        out.setdefault(cid, []).append([int(st.timestamp()), int(sp.timestamp()), unesc(t.group(1)) if t else '', unesc(c.group(1)) if c else '', unesc(d.group(1))[:220] if d else ''])
    for k, v in out.items():
        v.sort()
        uniq = []
        for p in v:  # aynı saatteki yinelenen programları ele
            if not uniq or p[0] >= uniq[-1][1] or p[0] != uniq[-1][0]:
                if not uniq or p[0] != uniq[-1][0]:
                    uniq.append(p)
        out[k] = uniq
    REPORT['sources']['epg_channels'] = len(out)
    write('epg.json', {'generated': now_iso(), 'ch': out})


def unesc(s):
    return (s or '').replace('&amp;', '&').replace('&lt;', '<').replace('&gt;', '>').replace('&quot;', '"').replace('&#39;', "'").strip()


# ---------------------------------------------------------------- VOD (kamu malı / CC)
GENRES = [  # öncelik sırası: bir film tek bir ana kategoriye atanır (tekrarı önler)
    ('animasyon', 'Animasyon', ['animation', 'cartoon', 'cartoons', 'classic cartoon', 'betty boop', 'popeye', 'felix', 'fleischer studios', 'anime']),
    ('korku', 'Korku', ['horror', 'zombie', 'vampire', 'monster']),
    ('bilimkurgu', 'Bilim Kurgu', ['sci-fi', 'science fiction', 'sci fi', 'scifi', 'space', 'alien']),
    ('gerilim', 'Gerilim', ['thriller', 'suspense']),
    ('polisiye', 'Polisiye', ['mystery', 'crime', 'film noir', 'noir', 'film-noir', 'detective', 'murder', 'sherlock holmes', 'dragnet', 'gangster']),
    ('savas', 'Savaş', ['war', 'wwii', 'world war ii', 'world war', 'military']),
    ('western', 'Western', ['western', 'cowboy', 'john wayne']),
    ('aksiyon', 'Aksiyon', ['action', 'martial arts', 'kung fu']),
    ('macera', 'Macera', ['adventure', 'jungle', 'pirate', 'tarzan']),
    ('fantastik', 'Fantastik', ['fantasy', 'fairy tale', 'magic']),
    ('romantik', 'Romantik', ['romance', 'romantic', 'love']),
    ('komedi', 'Komedi', ['comedy', 'humor', 'humour', 'charlie chaplin', 'buster keaton', 'laurel and hardy', 'three stooges']),
    ('muzikal', 'Müzikal', ['musical', 'music']),
    ('tarihi', 'Tarihî', ['history', 'historical', 'biography', 'epic']),
    ('aile', 'Aile', ['family', 'children', 'kids']),
    ('dram', 'Dram', ['drama', 'melodrama']),
    ('sessiz', 'Sessiz Sinema', ['silent', 'silents', 'silent film']),
]
CAT_FALLBACK = {'Animation': 'animasyon', 'Sci-Fi & Horror': 'korku', 'Film Noir': 'polisiye', 'Comedy': 'komedi', 'Silent Films': 'sessiz', 'Open Movies': 'animasyon', 'Classic TV': 'dram'}


def classify(m):
    tags = {t.lower().strip() for t in (m.get('tags') or [])}
    text = ' '.join(tags)
    found = []
    for key, _, words in GENRES:
        if any(w in tags or (len(w) > 5 and w in text) for w in words):
            found.append(key)
    for c in m.get('categories') or []:
        if c in CAT_FALLBACK and CAT_FALLBACK[c] not in found:
            found.append(CAT_FALLBACK[c])
    return found or ['dram']


# Çok eski yapımlar (1950 öncesi ve sessiz filmler) katalogdan çıkarılır.
MIN_YEAR = 1950


def guess_year(m):
    if m.get('year'):
        return int(m['year'])
    for txt in (m.get('title') or '', m.get('description') or ''):
        y = re.search(r'\b(18[89]\d|19\d\d|20[0-2]\d)\b', txt)
        if y:
            return int(y.group(1))
    return None


def too_old(m, g):
    if 'sessiz' in g:
        return True
    y = guess_year(m)
    return bool(y and y < MIN_YEAR)


def build_vod(tmdb_key):
    try:
        cat = json.loads(fetch(VOD_CATALOG, timeout=120))
    except Exception as e:
        warn(f'VOD kataloğu alınamadı: {e}')
        return
    seen_titles = set()
    films, series = [], []
    old = 0

    def base(m):
        d = re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', m.get('description') or '')).strip()
        d = re.sub(r'You can find more information.*$', '', d).strip()
        o = {'id': m['id'], 't': m.get('title') or m['id'], 'y': m.get('year'), 'd': d[:300], 'lic': (m.get('license') or {}).get('label') or '',
             'g': classify(m), 'n': m.get('number') or 0}
        # Varsayılan archive.org afiş/kaynak adresleri istemcide üretilir; farklıysa saklanır
        if (m.get('poster') or '') != f"https://archive.org/services/img/{m['id']}":
            o['p'] = m.get('poster') or ''
        if (m.get('source_url') or '') != f"https://archive.org/details/{m['id']}":
            o['src'] = m.get('source_url') or ''
        if m.get('language'):
            o['lang'] = m['language']
        return o

    for m in cat.get('movies') or []:
        r = m.get('runtime') or 0
        if not m.get('url') or (r and r < 60):  # 1 dakikadan kısa / hatalı kayıtlar elenir
            continue
        key = (norm_name(m.get('title')), m.get('year'))
        if key in seen_titles:
            continue
        seen_titles.add(key)
        f = base(m)
        if too_old(m, f['g']):
            old += 1
            continue
        if not f['y'] and guess_year(m):
            f['y'] = guess_year(m)
        f.update({'u': m['url'], 'r': r})
        if r and r < 40 * 60 and 'animasyon' not in f['g']:
            f['short'] = 1
        films.append(f)
    for s in cat.get('series') or []:
        eps = [{'e': e.get('episode') or i + 1, 's': e.get('season') or 1, 't': e.get('title') or f'Bölüm {i + 1}', 'u': e['url'], 'r': e.get('runtime') or 0}
               for i, e in enumerate(s.get('episodes') or []) if e.get('url') and (e.get('runtime') or 120) >= 60]
        if not eps:
            continue
        key = (norm_name(s.get('title')), s.get('year'))
        if key in seen_titles:
            continue
        seen_titles.add(key)
        b = base(s)
        if too_old(s, b['g']):
            old += 1
            continue
        if not b['y'] and guess_year(s):
            b['y'] = guess_year(s)
        b['eps'] = eps
        if 'Classic TV' in (s.get('categories') or []):
            b['tv'] = 1
        series.append(b)
    REPORT['sources']['vod_films'] = len(films)
    REPORT['sources']['vod_series'] = len(series)
    REPORT['sources']['vod_cok_eski_elenen'] = old
    if tmdb_key:
        enrich_tmdb(tmdb_key, films + series)
    write('vod.json', {'generated': now_iso(), 'source': 'Internet Archive (dearbulut/iptv VOD kataloğu)', 'genres': [[k, l] for k, l, _ in GENRES if k != 'sessiz'], 'films': films, 'series': series})


def tmdb_get(key, path, **params):
    q = dict(params, language='tr-TR')
    headers = {'User-Agent': UA}
    if len(key) > 60:
        headers['Authorization'] = 'Bearer ' + key
    else:
        q['api_key'] = key
    req = urllib.request.Request(f'https://api.themoviedb.org/3{path}?{urllib.parse.urlencode(q)}', headers=headers)
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read())


def enrich_tmdb(key, items):
    """Kamu malı filmler için Türkçe ad/özet, afiş, TMDB puanı ve oyuncular (yalnızca bilgi; yayın kaynağı değişmez)."""
    cache_p = os.path.join(OUT, 'tmdb-cache.json')
    cache = json.load(open(cache_p)) if os.path.exists(cache_p) else {}

    def one(it):
        ck = f"{it['t']}|{it.get('y')}"
        if ck in cache:
            return it, cache[ck]
        try:
            kind = 'tv' if it.get('eps') and it.get('tv') else 'movie'
            res = tmdb_get(key, f'/search/{kind}', query=re.sub(r'\(.*?\)', '', it['t']).strip(), **({'year': it['y']} if it.get('y') and kind == 'movie' else {}))
            hit = None
            for r in res.get('results', [])[:5]:
                ry = (r.get('release_date') or r.get('first_air_date') or '')[:4]
                if not it.get('y') or not ry or abs(int(ry) - int(it['y'])) <= 1:
                    hit = r
                    break
            if not hit:
                return it, None
            det = tmdb_get(key, f"/{kind}/{hit['id']}", append_to_response='credits')
            info = {'tid': hit['id'], 'k': kind, 'tt': det.get('title') or det.get('name'), 'ov': det.get('overview') or '', 'pp': det.get('poster_path'),
                    'bp': det.get('backdrop_path'), 'v': round(det.get('vote_average') or 0, 1), 'vc': det.get('vote_count') or 0,
                    'cast': [c['name'] for c in (det.get('credits') or {}).get('cast', [])[:6]],
                    'dir': [c['name'] for c in (det.get('credits') or {}).get('crew', []) if c.get('job') == 'Director'][:2]}
            return it, info
        except Exception:
            return it, None

    with ThreadPoolExecutor(8) as ex:
        for it, info in ex.map(one, items):
            cache[f"{it['t']}|{it.get('y')}"] = info
            if info:
                it['tm'] = info
    with open(cache_p, 'w') as f:
        json.dump(cache, f, ensure_ascii=False)
    REPORT['sources']['tmdb_enriched'] = sum(1 for i in items if i.get('tm'))


# ---------------------------------------------------------------- Açık medya / belgesel
def build_media():
    try:
        _, items = parse_m3u(fetch(MEDIA, timeout=120))
    except Exception as e:
        warn(f'Medya listesi alınamadı: {e}')
        return
    out, seen = [], set()
    for it in items:
        a = it['attrs']
        d = it['dur']
        if d and 0 < d < 600:  # 10 dakikadan kısa klipler belgesel rafına alınmaz
            continue
        if 'silent' in (a.get('group-title') or '').lower():
            continue  # sessiz filmler zaten film kataloğunda
        key = norm_name(it['name'])
        if not key or key in seen:
            continue
        seen.add(key)
        out.append({'id': hashlib.md5(it['url'].encode()).hexdigest()[:12], 't': re.sub(r'^\W+|\W+$', '', it['name'].replace('"', '')).strip(),
                    'c': (a.get('group-title') or '').replace('Open media · ', ''), 'r': int(d) if d and d > 0 else 0, 'u': it['url'],
                    'lic': a.get('x-licence', ''), 'by': a.get('x-author', ''), 'src': a.get('x-source', ''), 'p': a.get('tvg-logo', '')})
    REPORT['sources']['media'] = len(out)
    write('media.json', {'generated': now_iso(), 'source': 'Nexonic IPTV açık medya', 'items': out})


# ---------------------------------------------------------------- YouTube (resmî kanallar)
def build_youtube():
    cfg = json.load(open(os.path.join(ROOT, 'tools', 'youtube_sources.json'), encoding='utf-8'))
    try:
        subprocess.run(['yt-dlp', '--version'], check=True, capture_output=True)
    except Exception:
        warn('yt-dlp bulunamadı; YouTube listesi güncellenmedi')
        return
    prev = {}
    pp = os.path.join(OUT, 'youtube.json')
    if os.path.exists(pp):
        try:
            prev = json.load(open(pp)).get('collections', {})
        except Exception:
            pass
    seen, out = set(), {}
    for col in cfg['collections']:
        got = None
        for url in col['urls']:
            try:
                r = subprocess.run(['yt-dlp', '--flat-playlist', '-J', '--playlist-end', str(col.get('max', 400)), '--no-warnings', url],
                                   capture_output=True, text=True, timeout=300)
                if r.returncode != 0:
                    warn(f"{col['name']}: {url} okunamadı ({r.stderr.strip()[-160:]})")
                    continue
                j = json.loads(r.stdout)
            except Exception as e:
                warn(f"{col['name']}: {url} hata {e}")
                continue
            followers = j.get('channel_follower_count') or 0
            uploader = j.get('channel') or j.get('uploader') or ''
            if followers and followers < col.get('min_followers', 50000):
                warn(f"{col['name']}: {url} reddedildi — {uploader} ({followers} abone) resmî kanal eşiğinin altında")
                continue
            if col.get('name_match') and not re.search(col['name_match'], uploader, re.I):
                warn(f"{col['name']}: {url} reddedildi — kanal adı '{uploader}' beklenenle eşleşmiyor")
                continue
            got = (j, uploader, followers, url)
            break
        if not got:
            if col['id'] in prev:
                out[col['id']] = prev[col['id']]
                warn(f"{col['name']}: önceki liste korundu")
            continue
        j, uploader, followers, url = got
        inc = re.compile(col['include'], re.I) if col.get('include') else None
        exc = re.compile(col.get('exclude') or cfg['default_exclude'], re.I)
        split = col.get('split')
        split_re = re.compile(split['pattern'], re.I) if split else None
        vids, split_vids = [], []
        for e in j.get('entries') or []:
            vid, title, dur = e.get('id'), e.get('title') or '', e.get('duration') or 0
            if not vid or vid in seen or title in ('[Private video]', '[Deleted video]'):
                continue
            if not dur and col.get('require_duration', True):
                continue
            if exc.search(title):
                continue
            item = {'id': vid, 't': title, 'd': int(dur), 'v': e.get('view_count') or 0}
            if col['kind'] == 'film':
                item['g'] = yt_genres(title, col.get('genres'))
            if split_re and split_re.search(title):  # aynı kanaldaki diziler ayrı rafa
                if dur >= split.get('min_duration', 600):
                    seen.add(vid)
                    split_vids.append(item)
                continue
            if dur and dur < col.get('min_duration', 600):
                continue  # kısa klip, fragman veya hatalı yükleme
            if inc and not inc.search(title):
                continue
            if col.get('exclude_series') and re.search(r'\d+\.?\s*b[öo]l[üu]m', unicodedata.normalize('NFC', title), re.I):
                continue
            seen.add(vid)
            vids.append(item)
        out[col['id']] = {'name': col['name'], 'channel': uploader, 'followers': followers, 'url': url, 'cat': col['cat'], 'kind': col['kind'],
                          'kids': col.get('kids', False), 'desc': col.get('desc', ''), 'videos': vids}
        if split and split_vids and not split.get('discard'):
            out[split['id']] = {'name': split['name'], 'channel': uploader, 'followers': followers, 'url': url, 'cat': split['cat'], 'kind': split['kind'],
                                'kids': False, 'desc': split.get('desc', ''), 'videos': split_vids}
            REPORT['sources'][f"yt:{split['id']}"] = len(split_vids)
        REPORT['sources'][f"yt:{col['id']}"] = len(vids)
        log(f"{col['name']}: {len(vids)} video ({uploader}, {followers} abone)")
    add_curated_videos(cfg, out)
    # Preserve previous collections and older videos outside the latest scan window.
    for cid, previous in prev.items():
        if cid not in out:
            out[cid] = previous
            continue
        known = {v['id'] for v in out[cid]['videos']}
        out[cid]['videos'].extend(v for v in previous['videos'] if v['id'] not in known)
    drop_unembeddable(out, previous_ids={v['id'] for c in prev.values() for v in c['videos']})
    curate_series(cfg, out)
    curated_ids = {film['id'] for col in cfg['collections'] for film in col.get('curated_films', [])}
    dedupe_films(out, curated_ids)
    write('youtube.json', {'generated': now_iso(), 'categories': cfg['categories'], 'collections': out})


def add_curated_videos(cfg, out):
    # Katalog taraması dışında tek tek doğrulanan yapımcı yüklemeleri.
    # Burada birleştirilen videolar normal oEmbed kontrolünden de geçer.
    for source in cfg['collections']:
        curated = source.get('curated_films', []) + source.get('curated_episodes', [])
        if source.get('curated_channel'):
            out[source['id']] = {
                'name': source['name'], 'channel': source['name'], 'followers': 0,
                'url': source['curated_channel'], 'cat': source['cat'], 'kind': source['kind'],
                'kids': source.get('kids', False), 'desc': source.get('desc', ''),
                'subtitles': source.get('subtitles'), 'videos': [],
            }
        collection = out.get(source['id'])
        if not collection or not curated:
            continue
        ids = {film['id'] for film in curated}
        existing = {video['id']: video for video in collection['videos']}
        for entry in out.values():
            entry['videos'] = [video for video in entry['videos'] if video['id'] not in ids]
        collection['videos'][:0] = [
            {**existing.get(film['id'], {'v': 0}), **film} for film in curated
        ]


YT_GENRES = [
    ('komedi', r'komedi|comedy|güldüren'),
    ('aksiyon', r'aksiyon|action|dövüş|fight'),
    ('gerilim', r'gerilim|thriller|suç filmi|polisiye'),
    ('korku', r'korku|horror|gerilim-korku'),
    ('romantik', r'romantik|romance|aşk filmi'),
    ('dram', r'\bdram|drama'),
    ('macera', r'macera|adventure'),
    ('bilimkurgu', r'bilim ?kurgu|sci-?fi'),
    ('aile', r'aile filmi|family'),
    ('savas', r'savaş filmi|\bwar\b'),
    ('tarihi', r'tarihi film|tarih filmi'),
]


def yt_genres(title, default):
    t = unicodedata.normalize('NFC', title).lower()
    g = [k for k, rx in YT_GENRES if re.search(rx, t)]
    return g or list(default or [])


EP_RE = re.compile(r'(\d+)\.?\s*b[öo]l[üu]m', re.I)


def series_name(title):
    title = unicodedata.normalize('NFC', title)
    t = re.split(r'\s*(?:\d+\.?\s*b[öo]l[üu]m|\||[-–]\s*b[öo]l[üu]m)', title, flags=re.I)[0].strip(' -–|')
    return t.lower().replace('ı', 'i').title() if t.isupper() else t


def film_key(title):
    t = unicodedata.normalize('NFC', title).lower().replace('i\u0307', 'i')
    t = re.sub(r'^(bir .{2,40}? (filmi|klasiği)|karşınızda .{2,80}? filmi|.{2,40}?bir film\s*[-–])\s*:?\s*', '', t)
    t = re.split(r'\s[|｜]\s|\s[-–]\s', t)[0]
    t = re.sub(r'\(.*?\)|\[.*?\]', '', t)
    t = re.sub(r'\s+i\s+.*$|\s+((türk|yerli)\s+)?((komedi|dram|korku|aksiyon|romantik)\s+)?(filmi?\s+)?(hd\s+|full\s+)*izle$', '', t)
    return re.sub(r'[^0-9a-zçğıöşü]', '', t)


def dedupe_films(out, curated_ids=()):
    """Önce doğrulanmış yüklemeyi, diğer durumlarda en çok izlenen kopyayı seç."""
    def priority(video):
        return video['id'] in curated_ids, video.get('v') or 0

    best = {}
    for cid, col in out.items():
        if col['kind'] != 'film':
            continue
        for v in col['videos']:
            k = film_key(v['t'])
            if k and (k not in best or priority(v) > priority(best[k][1])):
                best[k] = (cid, v)
    keep = {(cid, v['id']) for cid, v in best.values()}
    for cid, col in out.items():
        if col['kind'] == 'film':
            col['videos'] = [v for v in col['videos'] if not film_key(v['t']) or (cid, v['id']) in keep]


def embed_status(vid):
    """YouTube oEmbed: 401/403 = hak sahibi başka sitelerde oynatmayı kapatmış, 404 = video yok."""
    url = 'https://www.youtube.com/oembed?format=json&url=' + urllib.parse.quote(f'https://www.youtube.com/watch?v={vid}')
    for i in range(3):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA})
            with urllib.request.urlopen(req, timeout=20):
                return 'ok'
        except urllib.error.HTTPError as e:
            if e.code in (401, 403):
                return 'blocked'
            if e.code in (400, 404):
                return 'gone'
        except Exception:
            pass
        time.sleep(1 + i)
    return 'unknown'  # ağ hatası: video tutulur, oynatıcı yine kontrol eder


def drop_unembeddable(out, previous_ids=()):
    vids = [v['id'] for c in out.values() for v in c['videos']]
    with ThreadPoolExecutor(16) as ex:
        st = dict(zip(vids, ex.map(embed_status, vids)))
    for c in out.values():
        before = len(c['videos'])
        c['videos'] = [v for v in c['videos'] if st.get(v['id']) == 'ok' or (st.get(v['id']) == 'unknown' and v['id'] in previous_ids)]
        if len(c['videos']) < before:
            warn(f"{c['name']}: başka sitede oynatılamayan {before - len(c['videos'])} video çıkarıldı")
    REPORT['sources']['yt_embed_engelli'] = sum(1 for x in st.values() if x == 'blocked')


def curate_series(cfg, out):
    """Kategori kuralları: başka koleksiyondan diziyi taşı, az izlenen dizileri ele, bölümleri sırala."""
    for mv in cfg.get('move_series') or []:
        src = out.get(mv['from'])
        if not src:
            continue
        rx = re.compile(mv['pattern'], re.I)
        moved = [v for v in src['videos'] if rx.search(v['t'])]
        if not moved:
            continue
        src['videos'] = [v for v in src['videos'] if not rx.search(v['t'])]
        out[mv['id']] = {**{k: src[k] for k in ('channel', 'followers', 'url', 'kids')}, 'name': mv['name'], 'cat': mv['cat'], 'kind': 'dizi',
                         'desc': mv.get('desc', ''), 'videos': moved}
    rules = {c['key']: c for c in cfg['categories'] if c.get('min_avg_views')}
    for cid, col in list(out.items()):
        rule = rules.get(col['cat'])
        if not rule:
            continue
        groups = {}
        for v in col['videos']:
            groups.setdefault(series_name(v['t']), []).append(v)
        keep = []
        for name, vids in groups.items():
            avg = sum(v.get('v') or 0 for v in vids) / len(vids)
            if len(vids) < rule.get('min_eps', 1) or avg < rule['min_avg_views']:
                warn(f"{col['name']}: '{name}' elendi ({len(vids)} bölüm, ort. {int(avg)} izlenme)")
                continue
            epn = lambda v: int(m.group(1)) if (m := EP_RE.search(unicodedata.normalize('NFC', v['t']))) else 0
            best = {}
            for v in vids:  # aynı bölümün tekrar yüklemelerinden en çok izleneni kalır
                k = epn(v) or v['id']
                if k not in best or (v.get('v') or 0) > (best[k].get('v') or 0):
                    best[k] = v
            vids = sorted(best.values(), key=epn)
            keep.append((avg, vids))
        keep.sort(key=lambda a: -a[0])
        col['videos'] = [v for _, vids in keep for v in vids]
        col['pop'] = int(keep[0][0]) if keep else 0
        if not col['videos']:
            del out[cid]


# ---------------------------------------------------------------- Sinema (TMDB, sunucu tarafında)
def trailer_kind(v):
    n = unicodedata.normalize('NFC', v.get('name') or '').lower()
    if re.search(r'dubla|türkçe seslendirme', n):
        return 'dublaj'
    if re.search(r'altyaz|subtit', n):
        return 'altyazi'
    if v.get('iso_639_1') == 'tr':
        return 'turkce'  # Türkçe fragman ama dublaj/altyazı belirtilmemiş
    return 'orijinal'


CARTOON_FILM_QUERIES = ['Şirinler', 'Smurfs', 'Rafadan Tayfa', 'Masha and the Bear', 'Ben 10', 'Scooby-Doo', 'Transformers', 'Teen Titans Go',
                        'Tom and Jerry', 'Kral Şakir', 'Niloya', 'PJ Masks', 'Larva', 'Powerpuff Girls', 'Adventure Time', 'Gumball', 'Pepee',
                        'Looney Tunes', 'Pırıl', 'Elif ve Arkadaşları', 'Aslan Hürkuş', 'Kukuli']


def build_cinema(key):
    """Trend, vizyondaki, yakında, popüler ve en yüksek puanlı filmler/diziler + YouTube fragmanları
    (Türkçe dublaj / Türkçe altyazılı / orijinal). Yalnızca bilgi ve fragman; film yayını yoktur."""
    today = datetime.now(timezone.utc).date()
    lists = {
        'trend': ('/trending/all/week', {}, 2, None),
        'vizyonda': ('/movie/now_playing', {'region': 'TR'}, 3, 'movie'),
        'yakinda': ('/movie/upcoming', {'region': 'TR'}, 3, 'movie'),
        'trend_film': ('/trending/movie/week', {}, 2, 'movie'),
        'trend_dizi': ('/trending/tv/week', {}, 2, 'tv'),
        'populer_film': ('/movie/popular', {'region': 'TR'}, 2, 'movie'),
        'populer_dizi': ('/tv/popular', {}, 2, 'tv'),
        'turk_film': ('/discover/movie', {'with_original_language': 'tr', 'sort_by': 'primary_release_date.desc', 'with_release_type': '2|3',
                      'primary_release_date.lte': str(today + timedelta(days=60)), 'primary_release_date.gte': str(today - timedelta(days=240))}, 2, 'movie'),
        'turk_dizi': ('/discover/tv', {'with_original_language': 'tr', 'sort_by': 'popularity.desc'}, 2, 'tv'),
        'puan_film': ('/movie/top_rated', {}, 2, 'movie'),
        'puan_dizi': ('/tv/top_rated', {}, 2, 'tv'),
    }
    sections, ids = {}, {}
    for sec, (path, params, pages, kind) in lists.items():
        got = []
        for pg in range(1, pages + 1):
            try:
                res = tmdb_get(key, path, page=pg, **params)
            except Exception as e:
                warn(f'TMDB {sec} alınamadı: {e}')
                break
            for r in res.get('results', []):
                k = kind or r.get('media_type')
                if k not in ('movie', 'tv') or not r.get('poster_path') or r.get('adult'):
                    continue
                if sec == 'yakinda' and (r.get('release_date') or '') < str(today):
                    continue
                got.append((k, r['id']))
            if pg >= (res.get('total_pages') or 1):
                break
        uid = [('m' if k == 'movie' else 't') + str(i) for k, i in got]
        sections[sec] = list(dict.fromkeys(uid))
        for (k, i), u in zip(got, uid):
            ids[u] = (k, i)

    # Çizgi film serilerinin sinema filmleri (Şirinler, Rafadan Tayfa, Scooby-Doo…): yalnızca animasyon türündekiler
    got = []
    for q in CARTOON_FILM_QUERIES:
        try:
            res = tmdb_get(key, '/search/movie', query=q, include_adult='false')
        except Exception as e:
            warn(f'TMDB çizgi film araması ({q}) alınamadı: {e}')
            continue
        hits = [r for r in res.get('results', []) if 16 in (r.get('genre_ids') or []) and r.get('poster_path') and not r.get('adult')
                and (r.get('release_date') or '9999') <= str(today)]
        hits.sort(key=lambda r: -(r.get('popularity') or 0))
        got += [('movie', r['id']) for r in hits[:8]]
    uid = ['m' + str(i) for _, i in got]
    sections['cizgi_sinema'] = list(dict.fromkeys(uid))
    for (k, i), u in zip(got, uid):
        ids[u] = (k, i)

    order = {'dublaj': 0, 'altyazi': 1, 'turkce': 2, 'orijinal': 3}

    def detail(u):
        kind, mid = ids[u]
        try:
            app = 'videos,credits,watch/providers,' + ('release_dates' if kind == 'movie' else 'content_ratings')
            d = tmdb_get(key, f'/{kind}/{mid}', append_to_response=app, include_video_language='tr,en,null')
        except Exception:
            return u, None
        tr_date = ''
        if kind == 'movie':
            for c in (d.get('release_dates') or {}).get('results', []):
                if c.get('iso_3166_1') == 'TR':
                    ds = sorted(x['release_date'][:10] for x in c.get('release_dates', []) if x.get('type') in (2, 3))
                    tr_date = ds[0] if ds else ''
        vids = [v for v in (d.get('videos') or {}).get('results', []) if v.get('site') == 'YouTube' and v.get('type') in ('Trailer', 'Teaser')]
        tr = [{'k': v['key'], 'n': v.get('name') or 'Fragman', 'tp': trailer_kind(v), 'off': bool(v.get('official'))} for v in vids]
        tr.sort(key=lambda x: (order[x['tp']], not x['off'], 'teaser' in x['n'].lower()))
        # Türkiye'de nerede izlenir (TMDB / JustWatch verisi)
        wtr = ((d.get('watch/providers') or {}).get('results') or {}).get('TR') or {}
        wp = {}
        for typ, key2 in (('flatrate', 'abo'), ('free', 'ucretsiz'), ('ads', 'reklamli'), ('rent', 'kira'), ('buy', 'satin')):
            lst = [[x['provider_id'], x['provider_name'], x.get('logo_path')] for x in sorted(wtr.get(typ) or [], key=lambda x: x.get('display_priority', 99))]
            if lst:
                wp[key2] = lst[:8]
        if wp:
            wp['link'] = wtr.get('link', '')
        crew = (d.get('credits') or {}).get('crew', [])
        if kind == 'movie':
            makers = [c['name'] for c in crew if c.get('job') == 'Director'][:2]
            rt = d.get('runtime') or 0
        else:
            makers = [c['name'] for c in d.get('created_by', [])][:2]
            rt = (d.get('episode_run_time') or [0])[0] if d.get('episode_run_time') else 0
        return u, {
            'id': u, 'k': kind, 't': d.get('title') or d.get('name') or '', 'o': d.get('original_title') or d.get('original_name') or '',
            'ol': d.get('original_language') or '', 'ov': d.get('overview') or '', 'p': d.get('poster_path'), 'b': d.get('backdrop_path'),
            'd': tr_date or d.get('release_date') or d.get('first_air_date') or '', 'trd': bool(tr_date), 'rt': rt,
            'ns': d.get('number_of_seasons') or 0, 'ne': d.get('number_of_episodes') or 0,
            'g': [g['name'] for g in d.get('genres', [])][:3], 'v': round(d.get('vote_average') or 0, 1), 'vc': d.get('vote_count') or 0,
            'cast': [c['name'] for c in (d.get('credits') or {}).get('cast', [])[:6]], 'dir': makers, 'tr': tr[:8], 'wp': wp,
        }

    with ThreadPoolExecutor(8) as ex:
        items = {u: f for u, f in ex.map(detail, list(ids)) if f}
    # Uygunsuz kayıtlar: kısa video/klip, Türkçe ya da Latin harfli adı olmayanlar, bilgisi boş olanlar
    foreign = re.compile(r'[\u0590-\u06ff\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\u0400-\u04ff]')
    for u in list(items):
        f = items[u]
        if (f['k'] == 'movie' and 0 < f['rt'] < 40) or foreign.search(f['t']) or (f['k'] == 'movie' and not f['ov'] and not f['tr']) \
                or re.search(r'xxx|porn|erotik', f['t'], re.I) or (f['k'] == 'tv' and set(f['g']) & {'Talk', 'News', 'Haber', 'Reality', 'Soap'}):
            del items[u]
    keys = list({t['k'] for f in items.values() for t in f['tr']})
    with ThreadPoolExecutor(16) as ex:
        st = dict(zip(keys, ex.map(embed_status, keys)))
    for f in items.values():
        f['tr'] = [t for t in f['tr'] if st.get(t['k']) not in ('blocked', 'gone')]
    stats = {k: sum(1 for f in items.values() if any(t['tp'] == k for t in f['tr'])) for k in order}
    REPORT['sources']['sinema_nerede_izlenir'] = sum(1 for f in items.values() if f.get('wp'))
    REPORT['sources']['sinema_icerik'] = len(items)
    REPORT['sources']['sinema_fragman'] = stats
    write('sinema.json', {'generated': now_iso(), 'sections': {k: [i for i in v if i in items] for k, v in sections.items()}, 'films': items})


def now_iso():
    return datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')


def main():
    only = set(sys.argv[1:])
    REPORT['generated'] = now_iso()
    tmdb_key = os.environ.get('TMDB_KEY', '').strip()
    if not only or 'live' in only:
        ch, tvg = build_live()
        build_epg(ch, tvg)
    # Kamu malı / açık lisanslı arşiv içerikleri (Internet Archive, Wikimedia) kullanıcı isteğiyle kaldırıldı.
    if 'vod' in only:
        build_vod(tmdb_key)
    if 'media' in only:
        build_media()
    if not only or 'youtube' in only:
        build_youtube()
    if (not only or 'sinema' in only):
        if tmdb_key:
            build_cinema(tmdb_key)
        else:
            warn('TMDB_KEY tanımlı değil: Sinema bölümü güncellenmedi')
    write('report.json', REPORT)


if __name__ == '__main__':
    main()
