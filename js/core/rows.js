// CATFLIX — ana sayfa ve kategori satırlarının tanımları (TMDB uç noktaları)
import { list, tmdb, norm } from './tmdb.js';

const today = () => new Date().toISOString().slice(0, 10);
const D = (type, params) => ({ path: `/discover/${type}`, type, params: { sort_by: 'popularity.desc', ...params } });
const MV = (g, extra = {}) => D('movie', { with_genres: g, 'vote_count.gte': 150, ...extra });

// Oscar "En İyi Film" ödüllü yapımlar (TMDB kimliği + orijinal ad ile doğrulanır;
// kimlik başka bir filme denk gelirse liste dışı bırakılır)
export const AWARD_WINNERS = [
  [1064213, 'Anora'], [872585, 'Oppenheimer'], [545611, 'Everything Everywhere All at Once'], [776503, 'CODA'],
  [581734, 'Nomadland'], [496243, '기생충'], [490132, 'Green Book'], [399055, 'The Shape of Water'], [376867, 'Moonlight'],
  [314365, 'Spotlight'], [194662, 'Birdman or (The Unexpected Virtue of Ignorance)'], [76203, '12 Years a Slave'], [68734, 'Argo'],
  [74643, 'The Artist'], [45269, "The King's Speech"], [12405, 'Slumdog Millionaire'], [6977, 'No Country for Old Men'],
  [1422, 'The Departed'], [122, 'The Lord of the Rings: The Return of the King'], [98, 'Gladiator'], [597, 'Titanic'],
  [13, 'Forrest Gump'], [424, "Schindler's List"], [274, 'The Silence of the Lambs'], [197, 'Braveheart'], [238, 'The Godfather'],
];

async function awardRow() {
  const res = await Promise.allSettled(AWARD_WINNERS.map(([id]) => tmdb(`/movie/${id}`)));
  const norm2 = (s) => (s || '').toLowerCase().replace(/[^a-z0-9가-힣]/g, '');
  return {
    items: res.map((r, i) => (r.status === 'fulfilled' && norm2(r.value.original_title) === norm2(AWARD_WINNERS[i][1]) ? norm(r.value, 'movie') : null)).filter(Boolean),
  };
}

// key → tanım. label: satır başlığı; src: veri kaynağı
export const ROWS = {
  featured:       { label: 'Öne Çıkan Filmler', src: { path: '/trending/movie/week', type: 'movie' }, rank: false },
  popularMovies:  { label: 'En Çok İzlenen Filmler', src: { path: '/movie/popular', type: 'movie', params: { region: 'TR' } }, rank: true },
  popularTv:      { label: 'En Çok İzlenen Diziler', src: { path: '/tv/popular', type: 'tv' }, rank: true },
  newMovies:      { label: 'Yeni Eklenen Filmler', src: { path: '/movie/now_playing', type: 'movie', params: { region: 'TR' } } },
  newTv:          { label: 'Yeni Eklenen Diziler', src: { path: '/tv/on_the_air', type: 'tv' } },
  turkishMovies:  { label: 'Türk Filmleri', src: D('movie', { with_origin_country: 'TR' }), tag: 'TR' },
  turkishTv:      { label: 'Türk Dizileri', src: D('tv', { with_origin_country: 'TR' }), tag: 'TR' },
  foreignMovies:  { label: 'Yabancı Filmler', src: D('movie', { with_original_language: 'en', 'vote_count.gte': 300 }) },
  foreignTv:      { label: 'Yabancı Diziler', src: D('tv', { with_original_language: 'en', 'vote_count.gte': 150 }) },
  action:         { label: 'Aksiyon Filmleri', src: MV('28') },
  scifi:          { label: 'Bilim Kurgu', src: MV('878') },
  horror:         { label: 'Korku', src: MV('27') },
  thriller:       { label: 'Gerilim', src: MV('53') },
  comedy:         { label: 'Komedi', src: MV('35') },
  drama:          { label: 'Dram', src: MV('18') },
  romance:        { label: 'Romantik', src: MV('10749') },
  adventure:      { label: 'Macera', src: MV('12') },
  fantasy:        { label: 'Fantastik', src: MV('14') },
  animation:      { label: 'Animasyon', src: MV('16') },
  mystery:        { label: 'Polisiye', src: MV('9648') },
  crime:          { label: 'Suç', src: MV('80') },
  history:        { label: 'Tarihî Filmler', src: MV('36') },
  documentary:    { label: 'Belgeseller', src: MV('99', { 'vote_count.gte': 40 }) },
  family:         { label: 'Aile Filmleri', src: MV('10751') },
  war:            { label: 'Savaş Filmleri', src: MV('10752') },
  anime:          { label: 'Anime', src: D('tv', { with_genres: '16', with_original_language: 'ja', 'vote_count.gte': 50 }) },
  awards:         { label: 'Ödüllü Filmler', note: 'Oscar En İyi Film', custom: awardRow, wide: false },
  topRated:       { label: 'En Yüksek Puanlı Filmler', note: 'TMDB puanı', src: { path: '/movie/top_rated', type: 'movie' } },
  upcoming:       { label: 'Yakında Vizyona Girecekler', src: D('movie', { region: 'TR', 'primary_release_date.gte': today(), with_release_type: '2|3', sort_by: 'popularity.desc' }), upcoming: true, more: '#/vizyon' },

  // Türk içerikleri sayfası
  trCinema:       { label: 'Türk Sineması', src: D('movie', { with_origin_country: 'TR', 'vote_count.gte': 20, sort_by: 'vote_average.desc' }) },
  yesilcam:       { label: 'Yeşilçam Filmleri', src: D('movie', { with_origin_country: 'TR', 'primary_release_date.lte': '1989-12-31', 'vote_count.gte': 5, sort_by: 'vote_count.desc' }) },
  trNew:          { label: 'Yeni Türk Filmleri', src: D('movie', { with_origin_country: 'TR', 'primary_release_date.gte': `${new Date().getFullYear() - 3}-01-01`, 'primary_release_date.lte': today() }) },
  trComedy:       { label: 'Türk Komedi Filmleri', src: D('movie', { with_origin_country: 'TR', with_genres: '35' }) },
  trAction:       { label: 'Türk Aksiyon Filmleri', src: D('movie', { with_origin_country: 'TR', with_genres: '28' }) },
  trDrama:        { label: 'Türk Dram Filmleri', src: D('movie', { with_origin_country: 'TR', with_genres: '18' }) },
  trHorror:       { label: 'Türk Korku Filmleri', src: D('movie', { with_origin_country: 'TR', with_genres: '27' }) },
  trTv:           { label: 'Türk Dizileri', src: D('tv', { with_origin_country: 'TR' }) },
  trTvPopular:    { label: 'Popüler Yerli Diziler', src: D('tv', { with_origin_country: 'TR', sort_by: 'vote_count.desc' }) },
  trTvOld:        { label: 'Eski Türk Dizileri', src: D('tv', { with_origin_country: 'TR', 'first_air_date.lte': '2009-12-31', sort_by: 'vote_count.desc' }) },

  // Kişiselleştirme
  trending:       { label: 'Bu Hafta Trend', src: { path: '/trending/all/week' }, rank: true },
  popularAll:     { label: 'Popüler Olanlar', src: { path: '/trending/all/day' } },

  // Çocuk profili
  kidsMovies:     { label: 'Çocuklar İçin Filmler', src: D('movie', { with_genres: '10751', certification_country: 'US', 'certification.lte': 'PG', 'vote_count.gte': 100 }) },
  kidsAnim:       { label: 'Animasyon Dünyası', src: D('movie', { with_genres: '16', certification_country: 'US', 'certification.lte': 'PG', 'vote_count.gte': 100 }) },
  kidsTv:         { label: 'Çocuk Dizileri', src: D('tv', { with_genres: '10762', 'vote_count.gte': 10 }) },
  kidsFamilyTv:   { label: 'Aile Dizileri', src: D('tv', { with_genres: '10751|16', without_genres: '18,80,10765,10759', 'vote_count.gte': 50 }) },
};

export const HOME_ORDER = ['featured', 'popularMovies', 'popularTv', 'newMovies', 'newTv', 'turkishMovies', 'turkishTv', 'foreignMovies', 'foreignTv',
  'action', 'scifi', 'horror', 'thriller', 'comedy', 'drama', 'romance', 'adventure', 'fantasy', 'animation', 'mystery', 'crime', 'history',
  'documentary', 'family', 'war', 'anime', 'awards', 'topRated', 'upcoming'];
export const TURKISH_ORDER = ['trCinema', 'yesilcam', 'trNew', 'trComedy', 'trAction', 'trDrama', 'trHorror', 'trTv', 'trTvPopular', 'trTvOld'];
export const KIDS_ORDER = ['kidsMovies', 'kidsAnim', 'kidsTv', 'kidsFamilyTv'];

export async function loadRow(key, page = 1) {
  const r = ROWS[key];
  if (!r) return { items: [] };
  if (r.custom) return r.custom(page);
  return list(r.src.path, { ...(r.src.params || {}), page }, r.src.type);
}
