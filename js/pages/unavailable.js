// Ziyaretçiye gösterilen sade bakım ekranı (kurulum detayları gizli)
export function render(view) {
  view.innerHTML = `<div class="profiles-screen"><div>
    <div class="logo" style="justify-content:center;flex-direction:column;gap:14px;margin-bottom:26px"><img src="assets/icon-512.png" alt="" style="border-radius:26px" width="96" height="96"><span class="brand-word" style="font-size:40px"><b>CAT</b><i>FLIX</i></span></div>
    <p style="color:var(--text-2);font-size:18px;margin:0 0 6px">Sinemanın ve Dizilerin Yeni Adresi</p>
    <p style="color:var(--text-3);margin:0 0 26px">İçerikler şu anda hazırlanıyor. Lütfen biraz sonra tekrar deneyin.</p>
    <button class="btn btn-red" onclick="location.reload()">Yenile</button>
  </div></div>`;
}
