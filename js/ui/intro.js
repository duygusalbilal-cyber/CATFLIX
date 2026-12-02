// CATFLIX açılış jeneriği: film başlamadan önce taçlı kedi kükrer (özgün animasyon + özgün sentezlenmiş ses).
// Ayarlar: localStorage 'catflix.intro' → { on: true, sound: true }
const KEY = 'catflix.intro';
const DUR = 4200;

export const introPrefs = {
  get() { try { return { on: true, sound: true, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { on: true, sound: true }; } },
  set(p) { try { localStorage.setItem(KEY, JSON.stringify({ ...this.get(), ...p })); } catch {} },
};

// iOS Safari sesi yalnızca bir dokunuşla başlatılmış ses öğesinin sonradan çalmasına izin verir:
// ilk dokunuşta sessizce bir kez başlatıp durdururuz, jenerikte aynı öğe çalınır.
let audio;
function getAudio() {
  if (!audio) { audio = new Audio(new URL('../../assets/roar.mp3', import.meta.url).href); audio.preload = 'auto'; }
  return audio;
}
let unlocked = false;
function unlock() {
  if (unlocked) return;
  unlocked = true;
  const a = getAudio();
  a.muted = true;
  a.play().then(() => { a.pause(); a.currentTime = 0; a.muted = false; }).catch(() => { a.muted = false; unlocked = false; });
}
['pointerdown', 'touchend', 'keydown'].forEach((ev) => document.addEventListener(ev, unlock, { capture: true, passive: true }));

/** Jeneriği oynatır; bitince ya da "Atla" ile çözülür. */
export function playIntro() {
  const prefs = introPrefs.get();
  if (!prefs.on || matchMedia('(prefers-reduced-motion: reduce)').matches) return Promise.resolve();
  return new Promise((resolve) => {
    const el = document.createElement('div');
    el.className = 'cf-intro';
    el.setAttribute('role', 'presentation');
    el.innerHTML = `
      <div class="cf-rays"></div>
      <div class="cf-stage">
        <div class="cf-waves"><i></i><i></i><i></i></div>
        <svg class="cf-ring" viewBox="0 0 400 400" aria-hidden="true">
          <defs><path id="cfRingPath" d="M200,200 m-176,0 a176,176 0 1,1 352,0 a176,176 0 1,1 -352,0"/></defs>
          <circle cx="200" cy="200" r="190" fill="none" stroke="url(#cfGold)" stroke-width="3"/>
          <circle cx="200" cy="200" r="160" fill="none" stroke="url(#cfGold)" stroke-width="2"/>
          <linearGradient id="cfGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6d27a"/><stop offset=".5" stop-color="#a8741f"/><stop offset="1" stop-color="#f3c96a"/></linearGradient>
          <text textLength="1096" lengthAdjust="spacing"><textPath href="#cfRingPath" startOffset="0" textLength="1096" lengthAdjust="spacing">CATFLIX ✦ SİNEMANIN KRALI ✦ CATFLIX ✦ SİNEMANIN KRALI ✦</textPath></text>
        </svg>
        <div class="cf-cat"><img src="${new URL('../../assets/intro-cat.jpg', import.meta.url).href}" alt=""><span class="cf-eye"></span><span class="cf-shine"></span></div>
      </div>
      <div class="cf-brand"><span class="brand-word"><b>CAT</b><i>FLIX</i></span><small>Sinemanın ve Dizilerin Yeni Adresi</small></div>
      <div class="cf-ctrl">
        <button class="cf-snd" aria-label="Sesi aç/kapat">${prefs.sound ? '🔊' : '🔇'}</button>
        <button class="cf-skip">Atla ›</button>
      </div>`;
    document.body.appendChild(el);
    let done = false;
    const a = prefs.sound ? getAudio() : null;
    const finish = () => {
      if (done) return; done = true;
      clearTimeout(tm);
      el.classList.add('out');
      if (a) { const fade = setInterval(() => { a.volume = Math.max(0, a.volume - 0.15); if (a.volume <= 0.01) { clearInterval(fade); a.pause(); a.volume = 1; } }, 40); }
      setTimeout(() => { el.remove(); resolve(); }, 380);
    };
    if (a) { try { a.currentTime = 0; a.volume = 1; a.play().catch(() => {}); } catch {} }
    const tm = setTimeout(finish, DUR);
    el.querySelector('.cf-skip').onclick = finish;
    el.querySelector('.cf-snd').onclick = (e) => {
      const on = !introPrefs.get().sound;
      introPrefs.set({ sound: on });
      e.currentTarget.textContent = on ? '🔊' : '🔇';
      const au = getAudio();
      if (on) { au.currentTime = Math.min(au.duration || 0, 0.9); au.play().catch(() => {}); } else au.pause();
    };
    const onKey = (e) => { if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); finish(); document.removeEventListener('keydown', onKey); } };
    document.addEventListener('keydown', onKey);
  });
}
