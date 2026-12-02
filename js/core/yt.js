// YouTube IFrame API yükleyici (resmî oynatıcı). Video listeleri artık sunucu tarafında
// derlenen data/youtube.json dosyasından gelir (tools/build_catalog.py).
let apiP;
export function loadYT() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  apiP ||= new Promise((res, rej) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev?.(); res(window.YT); };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { apiP = null; rej(new Error('YouTube oynatıcısı yüklenemedi')); };
    document.head.appendChild(s);
    setTimeout(() => rej(new Error('YouTube zaman aşımı')), 15000);
  });
  return apiP;
}
export const thumb = (id, q = 'hqdefault') => `https://i.ytimg.com/vi/${id}/${q}.jpg`;
