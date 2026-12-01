# 🐱 CATFLIX — Sinemanın ve Dizilerin Yeni Adresi

CATFLIX; filmler, diziler, Türk yapımları, vizyon takvimi ve canlı TV (M3U) içeren, masaüstü ve mobil için ayrı ayrı tasarlanmış premium bir dijital yayın platformudur. Saf HTML/CSS/JavaScript (ES modülleri) ile yazıldı, derleme adımı gerektirmez ve doğrudan **GitHub Pages** üzerinde çalışır.

## İçindekiler
- [Özellikler](#özellikler)
- [Kurulum (5 dakika)](#kurulum)
- [Firebase kurulumu](#firebase-kurulumu)
- [Yayın kaynağı ekleme](#yayın-kaynağı-ekleme)
- [Canlı TV (M3U)](#canlı-tv-m3u)
- [Klasör yapısı](#klasör-yapısı)
- [Durum: ne çalışıyor, ne için altyapı hazır](#durum)
- [Lisans ve atıflar](#lisans-ve-atıflar)

## Özellikler
- **Ücretsiz İzle (API gerektirmez):** Yeşilçam Komedileri, Yeşilçam Klasikleri, Dram, Komedi Dizileri, Türk Dizileri, Nostalji Dizileri, Çizgi Filmler, Okul Öncesi ve Belgeseller. İçerikler hak sahiplerinin **resmî** YouTube kanallarından (Arzu Film, Erler Film, Feza Film, TRT 1, TRT Nostalji, TRT Çocuk, TRT Belgesel, Rafadan Tayfa, Niloya, Pepee, Avrupa Yakası, Bir Demet Tiyatro) YouTube'un resmî oynatıcısıyla CATFLIX içinde oynatılır; kaldığın yerden devam, sıradaki video, liste paneli. Yeni kanallar Yönetim Paneli → Ücretsiz Kanallar'dan eklenir. Liste `js/data/free-catalog.js` dosyasındadır.
- **Marka kimliği:** Özgün kedi + oynat simgeli logo, favicon, PWA uygulama ikonları (ana ekrana eklenebilir).
- **Ana sayfa:** Sinematik otomatik geçişli banner (TMDB başlık logolarıyla), 29 kategori satırı, İzlemeye Devam Et, Sana Özel, İzlediğin İçin, Bu Hafta Trend, Popüler Olanlar, Senin İçin Seçtiklerimiz, Haftanın Filmi, Günün Önerisi. Satırlar ekrana yaklaştıkça yüklenir.
- **Türk Yapımları:** Türk Sineması, Yeşilçam, Yeni Türk Filmleri, Türk Komedi/Aksiyon/Dram/Korku, Türk Dizileri, Popüler Yerli Diziler, Eski Türk Dizileri.
- **Detay sayfası:** Afiş, arka plan, künye (yönetmen, senarist, oyuncular, ülke, süre, vizyon tarihi, yayın durumu), sezon/bölüm listesi, fragmanlar, oyuncu ve yönetmen profilleri, benzer içerikler, öneriler, Türkiye'de nerede izlenir (JustWatch), yorum ve 10 üzerinden puan, sosyal paylaşım, takip/bildirim.
- **Dil seçenekleri:** Türkçe dublaj / Türkçe altyazı / orijinal dil / İngilizce altyazı yalnızca yayın kaynağında gerçekten tanımlıysa "Mevcut" görünür. Uydurma dil bilgisi gösterilmez.
- **Vizyon Takvimi:** Türkiye vizyon tarihleri (TMDB, bölgesel), aylara göre gruplu takvim, geri sayım, ülke, tür, oyuncu, yönetmen, konu, resmî YouTube fragmanı + varsa Türkçe dublaj/altyazılı fragman, hatırlatıcı.
- **Premium oynatıcı:** HLS (m3u8) ve MP4/WebM, kalite seçimi, ses dili ve altyazı menüleri (SRT otomatik VTT'ye çevrilir), bölüm listesi, sonraki bölüme otomatik geçiş, kaldığın yerden devam, oynatma hızı, resim içinde resim, tam ekran (yatay kilit), mobilde çift dokunma ile ±10 sn, klavye kısayolları.
- **Canlı TV:** M3U/M3U8 bağlantısı, dosya veya metinden kanal çekme; `group-title` ile otomatik kategoriler, kanal arama, favori kanallar, son izlenenler, kanal değiştirme; yöneticinin herkese açık listeleri.
- **Hesap sistemi:** Kayıt, giriş, şifre sıfırlama, en fazla 5 profil, profil fotoğrafı/avatar, çocuk profili, yaş sınırı, ses/altyazı tercihleri, izleme listesi, favoriler, izleme geçmişi (temizlenebilir).
- **Bildirimler:** Takip edilen dizilerin yeni bölümleri, vizyona giren filmler, kataloğa yeni eklenenler (uygulama içi + tarayıcı bildirimi).
- **Gelişmiş arama:** Ad, oyuncu, yönetmen, tür, yıl, ülke, puan filtreleri; anlık sonuçlar; kişinin yapımlarını listeleme.
- **Yönetim paneli:** İçerik ekleme/düzenleme/silme (TMDB'den veya tamamen özel), afiş yükleme, fragman bağlantısı, lisanslı yayın kaynağı ve dil parçaları, dizi sezon/bölüm kaynakları, öne çıkanlar, haftanın filmi/günün önerisi, kategori sıralama/gizleme ve özel kategoriler, vizyon tarihi düzeltme, kullanıcı askıya alma ve yönetici yetkisi, genel M3U listeleri, genel API anahtarları.

## Kurulum
1. Depoyu GitHub Pages ile yayınlayın: **Settings → Pages → Branch: `main` / root**.

> Gömülü anahtarlar `js/keys.js` dosyasında kodlanmış biçimde durur; doluysa ziyaretçiler kurulum ekranını hiç görmez. Kurulum sayfası yalnızca yöneticilere açıktır.
2. Siteyi açın, **Kurulum** sayfasına yönlendirileceksiniz.
3. [themoviedb.org](https://www.themoviedb.org/signup) üzerinden ücretsiz hesap açın, **Ayarlar → API** bölümünden anahtar alın ve Kurulum sayfasına yapıştırın.
4. (İsteğe bağlı) Gerçek IMDb puanları için [OMDb](https://www.omdbapi.com/apikey.aspx) anahtarı girin. Girilmezse puanlar "TMDB" etiketiyle gösterilir.

> 🔐 API anahtarları koda **yazılmaz**. Tarayıcıda (localStorage) ya da Firebase kullanılıyorsa yönetici panelinden Firestore'daki `config/site` belgesinde tutulur.

Firebase bağlanmadan CATFLIX **Yerel mod**da çalışır: hesaplar, profiller ve listeler yalnızca o tarayıcıda saklanır, ilk açılan hesap o cihazda yönetici olur. Gerçek çok kullanıcılı kullanım için Firebase'i bağlayın.

## Firebase kurulumu
1. [Firebase Console](https://console.firebase.google.com) → yeni proje.
2. **Authentication → Sign-in method → E-posta/Şifre**'yi etkinleştirin. **Settings → Authorized domains** bölümüne `KULLANICIADI.github.io` ekleyin.
3. **Firestore Database** ve **Storage** oluşturun.
4. Kuralları yükleyin: `firebase/firestore.rules` ve `firebase/storage.rules` içeriğini Console'daki **Rules** sekmelerine yapıştırın (veya `firebase deploy --only firestore:rules,storage`).
5. **Proje ayarları → Web uygulaması ekle** → çıkan `firebaseConfig` nesnesini `js/firebase-config.js` dosyasına ya da sitedeki **Kurulum → Firebase** alanına yapıştırın. (Bu değerler gizli değildir; güvenliği kurallar sağlar.)
6. Sitede kayıt olun. Ardından Firestore'da **`admins`** koleksiyonu oluşturup belge kimliği olarak kendi kullanıcı UID'nizi (Authentication sekmesinde görünür) ekleyin. Artık **Yönetim Paneli** açılır; diğer yöneticileri panelden atayabilirsiniz.

## Yayın kaynağı ekleme
TMDB yalnızca film/dizi **bilgisi ve görselleri** sağlar, filmlerin tamamını yayınlama hakkı vermez. Bir içeriği izlenebilir yapmak için:
1. Yönetim Paneli → **Film ve Diziler → TMDB'den ekle** (veya Özel içerik).
2. **Lisanslı yayın kaynağı** bölümüne yayın hakkına sahip olduğunuz HLS (`.m3u8`) veya MP4 adresini girin.
3. Videoda gerçekten bulunan ses dillerini ve altyazı dosyalarını (VTT/SRT) ekleyin. Detay sayfasındaki dil bilgisi buna göre gösterilir.
4. Diziler için her bölümün adresini sezon listesinden girin.

Kullanıcılar ayrıca **Hesabım → Kendi videonu oynat** ile cihazlarındaki videoları veya hakkına sahip oldukları bağlantıları oynatabilir.

> Video sunucusunun `https` olması ve tarayıcı erişimine (CORS) izin vermesi gerekir.

## Canlı TV (M3U)
**Canlı TV → M3U Listesi Ekle**: bağlantı, `.m3u` dosyası veya metin olarak liste ekleyin. Kanallar `group-title` bilgisine göre kategorilere ayrılır. Hazır öneri olarak herkese açık ücretsiz kanalları listeleyen [iptv-org](https://github.com/iptv-org/iptv) listeleri sunulur. Yalnızca yayın/izleme hakkı bulunan kaynakları ekleyin. `http://` ile sunulan yayınlar https sayfalarında tarayıcı tarafından engellenir; CORS izni olmayan listeler bağlantıdan çekilemez (dosya olarak yükleyebilirsiniz).

## Klasör yapısı
```
index.html              Ana giriş dosyası
manifest.json           PWA / uygulama tanımı
assets/                 icon.png (ana logo), logo-mark.png, favicon ve uygulama ikonları
css/main.css            Tasarım sistemi (masaüstü + ayrı mobil düzen)
js/app.js               Yönlendirme, üst/alt menü, bildirimler
js/firebase-config.js   Firebase web yapılandırması (boş şablon)
js/core/                config, tmdb, store (Firebase/yerel), rows, catalog, idb, utils
js/ui/                  Kart/satır bileşenleri, fragman penceresi
js/player/              Video oynatıcı, M3U ayrıştırıcı
js/pages/               Sayfalar (home, title, search, upcoming, live, admin…)
firebase/               Firestore ve Storage güvenlik kuralları
```

## Durum
| Özellik | Durum |
|---|---|
| Film/dizi bilgileri, görseller, fragmanlar, vizyon tarihleri | ✅ TMDB anahtarıyla çalışır |
| Gerçek IMDb puanı | ✅ OMDb anahtarı girilirse; yoksa TMDB puanı etiketli gösterilir |
| "Ödüllü Filmler" | ✅ Oscar En İyi Film listesi (TMDB kimliği + orijinal adla doğrulanır) |
| Hesaplar, profiller, listeler, yorumlar | ✅ Firebase ile bulutta; Firebase yoksa yalnızca o tarayıcıda (Yerel mod) |
| Şifre sıfırlama e-postası | ✅ Firebase ile; Yerel modda e-posta yok, cihazdaki şifre yenilenir |
| Film/dizi tam izleme | ⚙️ Altyapı hazır — yöneticinin lisanslı video kaynağı eklemesi gerekir |
| Türkçe dublaj/altyazı seçimi | ⚙️ Yayın kaynağındaki gerçek parçalara bağlı (HLS çoklu ses/altyazı ve harici VTT/SRT destekli) |
| Canlı TV | ✅ M3U ile; kanal erişilebilirliği kaynağa bağlıdır |
| Yeni bölüm/vizyon bildirimleri | ✅ Uygulama açıkken kontrol edilir (sunucu taraflı push bildirimi için Cloud Functions + FCM eklenebilir) |
| DASH (.mpd) yayınları | ❌ Henüz desteklenmiyor (HLS kullanın) |

## Lisans ve atıflar
- Bu ürün TMDB API'sini kullanır ancak TMDB tarafından onaylanmamış veya sertifikalandırılmamıştır. Film/dizi bilgileri ve görseller © TMDB ve ilgili hak sahipleri.
- "Nerede izlenir" verileri JustWatch tarafından sağlanır.
- Fragmanlar resmî YouTube oynatıcısıyla gösterilir.
- HLS oynatma: [hls.js](https://github.com/video-dev/hls.js) (Apache-2.0), çalışma anında CDN'den yüklenir.
