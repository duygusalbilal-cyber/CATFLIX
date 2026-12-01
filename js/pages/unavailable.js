// Ziyaretçiye gösterilen sade bakım ekranı (kurulum detayları gizli)
export function render(view) {
  view.innerHTML = `<div class="profiles-screen"><div>
    <div class="logo" style="justify-content:center;margin-bottom:26px"><img src="assets/icon.svg" alt="" width="64" height="64"><span class="brand-word" style="font-size:64px">CATFLIX</span></div>
    <p style="color:var(--text-2);font-size:18px;margin:0 0 6px">Sinemanın ve Dizilerin Yeni Adresi</p>
    <p style="color:var(--text-3);margin:0 0 26px">İçerikler şu anda hazırlanıyor. Lütfen biraz sonra tekrar deneyin.</p>
    <button class="btn btn-red" onclick="location.reload()">Yenile</button>
  </div></div>`;
}
