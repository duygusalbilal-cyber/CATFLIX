// Oyuncu ve yönetmen profilleri
import { person, profileImg, norm } from '../core/tmdb.js';
import { esc, icon, fmtDate, lazy, countryName } from '../core/utils.js';
import { gridHTML, bindCards, rowEl } from '../ui/components.js';

const DEPT = { Acting: 'Oyuncu', Directing: 'Yönetmen', Writing: 'Senarist', Production: 'Yapımcı', Sound: 'Müzik', Camera: 'Görüntü Yönetmeni', Editing: 'Kurgu', Creator: 'Yaratıcı' };

export async function render(view, { id }) {
  bindCards(view);
  const p = await person(id);
  const cast = (p.combined_credits?.cast || []).filter((c) => c.poster_path);
  const crew = (p.combined_credits?.crew || []).filter((c) => c.poster_path);
  const dedupe = (arr) => { const s = new Set(); return arr.filter((x) => (s.has(x.media_type + x.id) ? false : s.add(x.media_type + x.id))); };
  const known = dedupe([...cast, ...crew]).sort((a, b) => b.vote_count - a.vote_count).slice(0, 20).map((x) => norm(x));
  const directed = dedupe(crew.filter((c) => c.job === 'Director' || c.job === 'Creator')).sort((a, b) => (b.release_date || b.first_air_date || '').localeCompare(a.release_date || a.first_air_date || '')).map((x) => norm(x));
  const acted = dedupe(cast).sort((a, b) => (b.release_date || b.first_air_date || '').localeCompare(a.release_date || a.first_air_date || '')).map((x) => ({ ...norm(x), badge: x.character ? x.character.slice(0, 24) : '' }));
  const age = p.birthday ? Math.floor((new Date(p.deathday || Date.now()) - new Date(p.birthday)) / 31557600000) : null;
  view.innerHTML = `<div class="page">
    <div class="detail-inner" style="padding:0;grid-template-columns:220px 1fr;align-items:start;margin-bottom:30px">
      <div class="detail-poster" style="width:auto">${p.profile_path ? `<img src="${profileImg(p.profile_path, 'h632')}" alt="${esc(p.name)}">` : ''}</div>
      <div class="detail-main">
        <span class="pill red">${esc(DEPT[p.known_for_department] || p.known_for_department || '')}</span>
        <h1 class="detail-title" style="margin-top:10px">${esc(p.name)}</h1>
        <dl class="kv" style="margin:14px 0 18px;max-width:520px">
          ${p.birthday ? `<dt>Doğum</dt><dd>${fmtDate(p.birthday)}${age && !p.deathday ? ` (${age} yaşında)` : ''}</dd>` : ''}
          ${p.deathday ? `<dt>Ölüm</dt><dd>${fmtDate(p.deathday)} (${age} yaşında)</dd>` : ''}
          ${p.place_of_birth ? `<dt>Doğum yeri</dt><dd>${esc(p.place_of_birth)}</dd>` : ''}
          <dt>Yapım sayısı</dt><dd>${dedupe([...(p.combined_credits?.cast || []), ...(p.combined_credits?.crew || [])]).length}</dd>
          ${p.external_ids?.imdb_id ? `<dt>IMDb</dt><dd><a href="https://www.imdb.com/name/${esc(p.external_ids.imdb_id)}" target="_blank" rel="noopener">Profili aç ↗</a></dd>` : ''}
        </dl>
        <p class="detail-ov" style="font-size:15.5px;white-space:pre-line" data-bio>${esc(p.biography || 'Türkçe biyografi henüz eklenmemiş.')}</p>
        ${p.biography?.length > 700 ? '<button class="link" data-more>Devamını oku</button>' : ''}
      </div>
    </div>
    <div data-rows></div>
    ${directed.length ? `<h3 class="section-title">Yönettiği yapımlar (${directed.length})</h3><div class="grid">${gridHTML(directed)}</div>` : ''}
    ${acted.length ? `<h3 class="section-title">Rol aldığı yapımlar (${acted.length})</h3><div class="grid">${gridHTML(acted.slice(0, 60))}</div>` : ''}
  </div>`;
  const bio = view.querySelector('[data-bio]');
  if (p.biography?.length > 700) {
    bio.style.cssText += ';display:-webkit-box;-webkit-line-clamp:7;-webkit-box-orient:vertical;overflow:hidden';
    view.querySelector('[data-more]').onclick = (e) => { bio.style.webkitLineClamp = 'unset'; bio.style.display = 'block'; e.target.remove(); };
  }
  if (known.length) view.querySelector('[data-rows]').appendChild(Object.assign(rowEl({ title: 'En bilinen yapımları', items: known }), { style: 'margin:0 calc(var(--pad) * -1) 10px' }));
  lazy(view);
  if (window.matchMedia('(max-width: 899px)').matches) {
    const di = view.querySelector('.detail-inner'); di.style.gridTemplateColumns = '120px 1fr'; di.style.marginTop = '0';
  }
}
