// Birlikte izleme odasına katılma sayfası (#/oda/KOD)
import { esc, toast } from '../core/utils.js';
import { join, leave, myName, partyInfo, onParty, rejoinMedia } from '../player/party.js';

export async function render(view, { code }) {
  const draw = () => {
    const i = partyInfo(), icinde = i.code === code.toUpperCase();
    view.innerHTML = `<div class="page"><div class="setup"><h1 class="page-title">Birlikte izle</h1><div class="info-card"><h3>Oda ${esc(code.toUpperCase())}</h3>${icinde
      ? `<p>${i.people.length ? 'Odadakiler: ' + i.people.map(esc).join(', ') : 'Odada henüz başka kimse yok.'}</p><p class="page-sub">${i.media ? 'Oynatılan: ' + esc(i.media.title) : 'Biri video açınca burada kendiliğinden başlar.'}</p>${i.media ? '<button class="btn btn-red" data-ac>Videoyu aç</button> ' : ''}<button class="btn btn-outline" data-cik>Odadan ayrıl</button>`
      : `<form><div class="field"><label>Adın</label><input class="input" name="n" maxlength="20" required value="${esc(myName())}"></div><button class="btn btn-red">Odaya katıl</button></form>`}</div></div></div>`;
    view.querySelector('form')?.addEventListener('submit', async (e) => { e.preventDefault(); e.target.querySelector('button').disabled = true; try { await join(code, e.target.n.value); } catch { toast('Odaya bağlanılamadı', 'err'); draw(); } });
    view.querySelector('[data-ac]')?.addEventListener('click', rejoinMedia);
    view.querySelector('[data-cik]')?.addEventListener('click', () => leave());
  };
  let son = ''; draw();
  return onParty(() => { const k = JSON.stringify(partyInfo()); if (k !== son) { son = k; draw(); } });
}
