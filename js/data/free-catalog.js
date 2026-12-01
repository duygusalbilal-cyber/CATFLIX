// CATFLIX — API anahtarı gerektirmeyen ücretsiz ve yasal içerik kataloğu
// Kaynaklar: yapım şirketlerinin ve yayıncıların RESMÎ YouTube kanalları.
// Videolar YouTube'un resmî gömülü oynatıcısıyla, hak sahibinin kanalından oynatılır.
// Yönetim Paneli → "Ücretsiz Kanallar" bölümünden yeni kanal/oynatma listesi eklenebilir.

export const FREE_CATEGORIES = [
  { key: 'yesilcam-komedi', label: 'Yeşilçam Komedileri', icon: '😂' },
  { key: 'yesilcam', label: 'Yeşilçam Klasikleri', icon: '🎞️' },
  { key: 'dram', label: 'Dram Filmleri', icon: '🎭' },
  { key: 'komedi-dizi', label: 'Komedi Dizileri', icon: '📺' },
  { key: 'diziler', label: 'Türk Dizileri', icon: '🇹🇷' },
  { key: 'nostalji', label: 'Nostalji Dizileri', icon: '📼' },
  { key: 'cizgi', label: 'Çizgi Filmler', icon: '🧸' },
  { key: 'okul-oncesi', label: 'Okul Öncesi', icon: '🎈' },
  { key: 'belgesel', label: 'Belgeseller', icon: '🌍' },
];

// channel: kanal kimliği (UC...) → kanalın tüm yüklemeleri oynatılır
// playlist: belirli bir oynatma listesi (PL...)
// exclude: başlığında bu ifadeler geçen kısa videolar (fragman, sahne vb.) listelenmez
// include: tanımlıysa yalnızca başlığı buna uyan videolar listelenir
export const FREE_COLLECTIONS = [
  { id: 'arzufilm', name: 'Arzu Film', channel: 'UCBmPVKxO5cjcWA-WWHp60eg', cat: 'yesilcam-komedi', kind: 'film', kids: false,
    desc: 'Ertem Eğilmez\'in Arzu Film arşivinden restore edilmiş Yeşilçam klasikleri: Hababam Sınıfı, Tosun Paşa, Süt Kardeşler…' },
  { id: 'erlerfilm', name: 'Erler Film', channel: 'UCUX_iQoFXw2nYzIuuYdeWhg', cat: 'yesilcam', kind: 'film', kids: false,
    desc: 'Türker İnanoğlu\'nun Erler Film arşivi — "Yeşilçam\'ın YouTube Kanalı".' },
  { id: 'fezafilm', name: 'Feza Film', channel: 'UC2hcGB7TNbrv-3HpYMiCh2w', cat: 'dram', kind: 'film', kids: false,
    desc: 'Feza Film yapımı dram filmleri.' },
  { id: 'avrupayakasi', name: 'Avrupa Yakası', channel: 'UCgc3VJYdM_R8oKGRuXxUbKQ', cat: 'komedi-dizi', kind: 'dizi', kids: false,
    desc: 'Avrupa Yakası dizisinin resmî kanalı — tüm bölümler.', include: /bölüm/i },
  { id: 'birdemettiyatro', name: 'Bir Demet Tiyatro', channel: 'UCoh_nabxKDfw4xSyzJDLXkA', cat: 'komedi-dizi', kind: 'dizi', kids: false,
    desc: 'Türkiye\'nin ilk canlı seyircili sitcom\'u.', include: /bölüm/i },
  { id: 'trt1', name: 'TRT 1', channel: 'UCvFudBDDILdDljN4VIZ4Msw', cat: 'diziler', kind: 'dizi', kids: false,
    desc: 'TRT 1 dizilerinin resmî kanalda yayınlanan bölümleri.', include: /bölüm/i, exclude: /fragman|tanıtım|sahne|#shorts/i },
  { id: 'trtnostalji', name: 'TRT Nostalji', channel: 'UCYWwhdgFmZR0uWwaS-GURyg', cat: 'nostalji', kind: 'dizi', kids: false,
    desc: 'TRT arşivinden unutulmaz diziler ve programlar.' },
  { id: 'trtcocuk', name: 'TRT Çocuk', channel: 'UCrFf5dtMe6M1XJHqbKJ4X6Q', cat: 'cizgi', kind: 'cizgi', kids: true,
    desc: 'TRT Çocuk çizgi filmleri.' },
  { id: 'rafadantayfa', name: 'Rafadan Tayfa', channel: 'UC9sSBhhPYIt6rvKSgfDsi4A', cat: 'cizgi', kind: 'cizgi', kids: true,
    desc: 'Rafadan Tayfa\'nın resmî kanalı.' },
  { id: 'niloya', name: 'Niloya', channel: 'UC6nBBRDiKTowKGjwd7LmhLg', cat: 'okul-oncesi', kind: 'cizgi', kids: true,
    desc: 'Niloya\'nın resmî kanalı.' },
  { id: 'pepee', name: 'Pepee', channel: 'UCqZ0jAV3kfNQNVWhe6U1A3w', cat: 'okul-oncesi', kind: 'cizgi', kids: true,
    desc: 'Pepee\'nin resmî kanalı.' },
  { id: 'trtbelgesel', name: 'TRT Belgesel', channel: 'UCdVBWUBCuREx1Q2Ikw9R8Mw', cat: 'belgesel', kind: 'belgesel', kids: true,
    desc: 'İnsana, doğaya ve hayata dair belgeseller.' },
];

const DEFAULT_EXCLUDE = /fragman|trailer|teaser|#shorts|kamera arkası|sahne\b|klip|canlı yayın|tanıtım/i;
export const excludeRe = (c) => c.exclude || DEFAULT_EXCLUDE;

// Kanal kimliği → "Yüklenenler" oynatma listesi kimliği
export const listIdFor = (c) => c.playlist || (c.channel ? 'UU' + c.channel.slice(2) : '');
