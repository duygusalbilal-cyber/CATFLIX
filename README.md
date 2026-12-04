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
- **İzlenebilir katalog (API anahtarı gerekmez):**
  - **Filmler ve diziler:** Internet Archive'daki kamu malı / Creative Commons lisanslı ~2.500 film ve ~170 dizi (IPTV Nexus kataloğu). Afiş, yıl, süre, tür, açıklama, lisans ve kaynak bağlantısıyla birlikte; diziler sezon/bölüm düzeninde.
  - **Türk yapımları:** Yeşilçam, Türk dizileri, nostalji, çizgi film ve belgeseller hak sahiplerinin **resmî YouTube kanallarından** gelir. Kanal adı ve abone sayısı doğrulanır, kısa klip ve fragmanlar süre filtresiyle elenir.
  - **Belgeseller:** Açık lisanslı arşiv belgeselleri (Nexonic açık medya listesi).
  - **Canlı TV:** Türkiye TV (IPTV Nexus), Nexonic Türkiye ve Türkçe Kanallar (iptv-org) listeleri ayrı sekmelerde, tek kanalda birleştirilmiş yedek yayınlarla. Her yayın için sağlık durumu ve çözünürlük gösterilir, sürekli bozuk yayınlar elenir. Yayın akışında (EPG) şimdi/sonra bilgisi bulunur.
- **Oynatıcı:** HLS (yerel hls.js, Safari'de yerel HLS) ve MP4/WebM. Film ve canlı yayın için ayrı arayüz.
  - **Kalite menüsü:** Otomatik, 360p … 1080p, 1440p (2K), 2160p (4K), 4320p (8K) seçenekleri yalnızca kaynakta gerçekten varsa listelenir. Kalite değişince konum korunur ve geçiş akıcıdır.
  - **Görüntü iyileştirme:** Keskinlik, gürültü azaltma, parlaklık, kontrast ve doygunluk ayarları; basılı tutarak orijinal görüntüyle karşılaştırma; GPU (WebGL) ile ekran çözünürlüğünde ölçekleme ve performans koruması.
  - **Diğer ayarlar:** Görüntü oranı, altyazı boyutu/arka planı/rengi, ses parçası, oynatma hızı, harici altyazı dosyası.
  - **Hata yönetimi:** Takılma ve siyah ekran tespiti, hatalı (1 dakikadan kısa) kaynak tespiti, yedek yayına otomatik geçiş, anlaşılır hata mesajları ve hata günlüğü.
- **Ana sayfa:** Öne çıkanlar, trend filmler, popüler diziler, son eklenenler, Türk filmleri ve dizileri, Yeşilçam, türlere göre satırlar, belgeseller ve canlı TV. Bir içerik ana sayfada yalnızca bir kez görünür.
- **Kullanıcı özellikleri:** Üyelik, çoklu profil, çocuk profili, izleme listesi, favoriler, izleme geçmişi, kaldığın yerden devam, arama, yönetim paneli (kaynak raporu ve hata günlüğü dahil).
- **TMDB (isteğe bağlı):** Depo ayarlarında `TMDB_KEY` sırrı tanımlanırsa sunucu tarafı derleyici kamu malı filmlere Türkçe ad, özet, afiş, TMDB puanı ve oyuncu bilgisi ekler. Anahtar siteye ya da koda yazılmaz.

## Sunucu tarafı katalog derleyici
`.github/workflows/catalog.yml` 6 saatte bir (ve elle "Run workflow" ile) `tools/build_catalog.py` dosyasını çalıştırır. Derleyici sonuçları `data/` klasörüne yazar:

| Dosya | İçerik |
|---|---|
| `data/live.json` | 3 M3U kaynağının birleşimi, sağlık durumu, yedek yayınlar |
| `data/epg.json` | Önümüzdeki 30 saatin yayın akışı |
| `data/vod.json` | Kamu malı / CC filmler ve diziler (+ varsa TMDB bilgisi) |
| `data/media.json` | Açık lisanslı belgeseller |
| `data/youtube.json` | Resmî kanallardan doğrulanmış video listeleri |
| `data/report.json` | Derleme raporu ve uyarılar (yönetim panelinde görünür) |

Resmî YouTube kaynakları `tools/youtube_sources.json` dosyasında tanımlıdır. Yeni bir kanal eklemek için bu dosyaya kanal adresini, kategorisini, en kısa video süresini ve en az abone sayısını yazmak yeterli.

**TMDB anahtarı (isteğe bağlı):** GitHub → Settings → Secrets and variables → Actions → New repository secret → Ad: `TMDB_KEY`.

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

## TV'ye Bağlan (LG webOS)
Üst çubuktaki **TV'ye Bağlan** ile telefon LG TV'ye bağlanır; seçilen film/dizi/kanal TV'de oynar, telefon kumanda olur. Android uygulaması TV'yi ağda bulur (SSDP) ve LG'nin ikinci ekran protokolüyle eşleşir; iPhone/bilgisayarda TV'deki 6 haneli kodla bağlanılır. TV ekranı: `tv.html`. webOS uygulama paketi: `tv-app/` (Actions ile `.ipk` olarak derlenir). Ayrıntılar ve kurulum: [docs/LG-TV.md](docs/LG-TV.md).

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
| Kamu malı filmler/diziler, afiş ve bilgiler | ✅ Çalışıyor (test edildi) |
| Canlı TV: 3 kaynak, sağlık durumu, yedek yayına geçiş | ✅ Çalışıyor (test edildi). Bazı kanallar yayıncı tarafından bölgesel olarak kısıtlı |
| Kalite seçimi (HLS) | ✅ Test edildi: 1080p → 720p geçişinde konum korundu. 4K/8K yalnızca kaynakta varsa listelenir |
| iPhone Safari | ⚠️ Safari'de HLS kalitesi iOS tarafından yönetilir. Keskinlik filtresi Safari'de yalnızca GPU modunda çalışır |
| Görüntü iyileştirme | ✅ CSS/SVG ve WebGL. Yapay zekâ değildir; gerçek çözünürlüğü artırmaz |
| Türk yapımları (YouTube) | ⚙️ Liste, GitHub Actions ilk kez çalıştığında oluşur. Bazı videoları hak sahibi başka sitelerde oynatmaya kapatabilir; bunlar otomatik atlanır |
| Kore dizileri, güncel yabancı diziler, Türkçe dublajlı Hollywood filmleri | ❌ Ücretsiz ve yasal bir kaynağı yok. Bu kategoriler boş gösterilmek yerine gizlenir |
| TMDB keşif / vizyon takvimi | ⚙️ İsteğe bağlı; tarayıcıya TMDB anahtarı girilirse açılır |
| Hesaplar | ✅ Firebase ile bulutta; Firebase yoksa yalnızca o tarayıcıda (Yerel mod) |

## Lisans ve atıflar
- Bu ürün TMDB API'sini kullanır ancak TMDB tarafından onaylanmamış veya sertifikalandırılmamıştır. Film/dizi bilgileri ve görseller © TMDB ve ilgili hak sahipleri.
- "Nerede izlenir" verileri JustWatch tarafından sağlanır.
- Fragmanlar resmî YouTube oynatıcısıyla gösterilir.
- HLS oynatma: [hls.js](https://github.com/video-dev/hls.js) (Apache-2.0), çalışma anında CDN'den yüklenir.
