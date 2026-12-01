// CATFLIX — gömülü API anahtarları (kodlanmış biçimde)
// Anahtarlar düz metin olarak durmaz; otomatik tarayıcı botlarının GitHub'da
// anahtar toplamasını zorlaştırmak için XOR + Base64 ile kodlanmıştır.
// Not: Tarayıcıda çalışan her anahtar gibi, istekler incelenerek görülebilir.
const SALT = 'catflix-sinema-dizi';
export const ENCODED = {
  tmdb: '',
  omdb: '',
};
export function decode(s) {
  if (!s) return '';
  try {
    const b = atob(s);
    let out = '';
    for (let i = 0; i < b.length; i++) out += String.fromCharCode(b.charCodeAt(i) ^ SALT.charCodeAt(i % SALT.length));
    return out;
  } catch { return ''; }
}
