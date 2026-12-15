import { icon } from '../core/utils.js';

export const catBrand = `<span class="cat-brand" aria-label="CATFLIX">
  <span class="cat-face"><img alt="" src="${new URL('../../assets/intro-cat.jpg', import.meta.url).href}"></span>
  <strong>CAT<span>FLIX</span></strong></span>`;

const button = (action, symbol, label) => `<button data-cat="${action}" title="${label}" aria-label="${label}">${icon(symbol)}</button>`;

export function catControls(root, getPlayer, format) {
  const bar = document.createElement('div');
  bar.className = 'cat-deck';
  bar.innerHTML = `
    <input class="cat-progress" type="range" min="0" max="1" step=".1" value="0" aria-label="Video konumu">
    <div class="cat-keys">
      ${button('play','play','Oynat')}
      ${button('rewind','back10','10 saniye geri')}
      ${button('forward','fwd10','10 saniye ileri')}
      <output>0:00 / 0:00</output>
      <span class="cat-space"></span>
      ${button('mute','volume','Sesi kapat')}
      <input class="cat-volume" aria-label="Ses seviyesi" type="range" min="0" max="100" value="100">
      <select aria-label="Oynatma hızı"></select>
      ${button('full','full','Tam ekran')}
    </div>`;
  root.appendChild(bar);
  const find = s => bar.querySelector(s);
  const progress = find('.cat-progress'), volume = find('.cat-volume'), speed = find('select');
  let dragging = false;
  const btn = key => find('[data-cat="'+key+'"]');
  const update = (key, symbol, label) => {
    const b = btn(key);
    if (b.title === label) return;
    b.title = label; b.setAttribute('aria-label', label); b.innerHTML = icon(symbol);
  };
  function refresh() {
    const p = getPlayer();
    if (!p?.getPlayerState) return;
    const state = p.getPlayerState(), active = state === 1 || state === 3;
    root.classList.toggle('cat-running', active);
    update('play', active ? 'pause' : 'play', active ? 'Duraklat' : 'Oynat');
    update('mute', p.isMuted() ? 'mute' : 'volume', p.isMuted() ? 'Sesi aç' : 'Sesi kapat');
    const duration = p.getDuration() || 0;
    progress.disabled = !duration;
    progress.max = duration || 1;
    if (!dragging) progress.value = p.getCurrentTime() || 0;
    progress.style.setProperty('--elapsed', (100 * progress.value / progress.max)+'%');
    const text = format(+progress.value)+' / '+format(duration);
    if (find('output').textContent !== text) find('output').textContent = text;
    progress.setAttribute('aria-valuetext', text);
    volume.value = p.isMuted() ? 0 : p.getVolume();
    const rates = p.getAvailablePlaybackRates() || [];
    if (speed.dataset.rates !== rates.join(',')) {
      speed.dataset.rates = rates.join(',');
      speed.replaceChildren(...rates.map(r=>new Option(r+'×', r)));
      speed.hidden = rates.length < 2;
    }
    speed.value = p.getPlaybackRate();
  }
  function command(action) {
    const p = getPlayer();
    if (action === 'full') {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (root.requestFullscreen) root.requestFullscreen().catch(()=>root.classList.toggle('cat-wide'));
      else root.classList.toggle('cat-wide');
      return;
    }
    if (!p?.getPlayerState) return;
    if (action === 'play') [1,3].includes(p.getPlayerState()) ? p.pauseVideo() : p.playVideo();
    if (action === 'mute') p.isMuted() ? p.unMute() : p.mute();
    if (action === 'rewind' || action === 'forward')
      p.seekTo(Math.max(0,Math.min(p.getDuration(),p.getCurrentTime()+(action==='forward'?10:-10))),true);
  }
  bar.onclick = e => command(e.target.closest('[data-cat]')?.dataset.cat);
  progress.oninput = () => { dragging = true; refresh(); };
  progress.onchange = () => { dragging = false; getPlayer()?.seekTo?.(+progress.value,true); };
  progress.onpointercancel = progress.onblur = () => { dragging = false; };
  volume.oninput = () => {
    const p = getPlayer();
    if (!p?.setVolume) return;
    p.unMute(); p.setVolume(+volume.value);
  };
  speed.onchange = () => getPlayer()?.setPlaybackRate?.(+speed.value);
  const timer = setInterval(refresh,350);
  return { command, destroy:()=>clearInterval(timer) };
}
