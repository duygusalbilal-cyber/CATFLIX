// CATFLIX — fragman penceresi (resmî YouTube oynatıcısı gömülü)
import { esc, icon, html, openModal, langName } from '../core/utils.js';

export function videoLabel(v) {
  if (v.dub) return 'Türkçe Dublaj';
  if (v.subbed) return 'Türkçe Altyazılı';
  if (v.lang === 'tr') return 'Türkçe';
  return langName(v.lang) || 'Orijinal';
}

export function openTrailer(videos, title, startKey) {
  if (!videos?.length) return;
  let cur = videos.find((v) => v.key === startKey) || videos[0];
  const box = html(`<div class="trailer-modal">
    <div class="trailer-head">
      <h3><span class="brand-word"><b>CAT</b><i>FLIX</i></span> <span data-t></span></h3>
      <button class="modal-close" style="position:static" aria-label="Kapat">${icon('close')}</button>
    </div>
    <div class="trailer-frame"><iframe allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" title="Fragman"></iframe></div>
    <div class="chips-scroll" style="margin-top:12px" data-list></div>
  </div>`);
  const frame = box.querySelector('iframe');
  const set = (v) => {
    cur = v;
    frame.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(v.key)}?autoplay=1&rel=0&modestbranding=1&playsinline=1&hl=tr&cc_lang_pref=tr`;
    box.querySelector('[data-t]').innerHTML = `${esc(title)} <span class="pill ${v.lang === 'tr' ? 'red' : ''}">${esc(videoLabel(v))}</span> <small style="color:var(--text-3);font-weight:400">${esc(v.name)}</small>`;
    box.querySelectorAll('[data-k]').forEach((b) => b.classList.toggle('active', b.dataset.k === v.key));
  };
  const lst = box.querySelector('[data-list]');
  if (videos.length > 1) {
    lst.innerHTML = videos.slice(0, 14).map((v) => `<button class="chip" data-k="${esc(v.key)}">${esc(videoLabel(v))} · ${esc(v.type === 'Trailer' ? 'Fragman' : v.type === 'Teaser' ? 'Teaser' : v.type === 'Featurette' ? 'Kamera Arkası' : v.type === 'Clip' ? 'Klip' : v.type)}</button>`).join('');
    lst.onclick = (e) => { const b = e.target.closest('[data-k]'); if (b) set(videos.find((v) => v.key === b.dataset.k)); };
  }
  const m = openModal(box, { bare: true, center: true });
  box.querySelector('.modal-close').onclick = () => m.close();
  set(cur);
  return m;
}
