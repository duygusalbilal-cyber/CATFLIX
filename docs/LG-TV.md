# CATFLIX'i LG TV'de izleme (webOS)

CATFLIX'te üst çubuktaki **TV'ye Bağlan** simgesi (📺 dalgalı ekran) telefonunu LG TV'ye bağlar. Bağlıyken telefonda seçtiğin film, dizi ya da canlı kanal **TV'de oynar**, telefon da **kumanda** olur: oynat/duraklat, ±10 sn, ilerleme çubuğu, önceki/sonraki bölüm, ses.

## 1. Bağlanma yolları

### A) Android uygulamasıyla (otomatik bulma)
1. TV açık ve telefonla **aynı Wi-Fi ağında** olsun.
2. TV'de **Ayarlar → Genel → Cihazlar → Harici cihazlar → TV'yi mobil cihazla açma** (bazı modellerde **LG Connect Apps**) açık olsun.
3. CATFLIX Android uygulamasında **TV'ye Bağlan**'a dokun. Ağdaki LG TV'ler listelenir (bulunamazsa TV'nin IP adresini elle girebilirsin: TV'de *Ayarlar → Genel → Ağ → Wi-Fi bağlantısı → Gelişmiş ayarlar*).
4. TV'yi seç. **İlk seferde TV ekranında izin sorusu çıkar → "Kabul et / İzin ver"**. Sonraki bağlantılarda sorulmaz.
5. Uygulama TV'de CATFLIX'i kendisi açar (yüklüyse CATFLIX TV uygulaması, değilse TV'nin web tarayıcısı) ve kodu kendiliğinden girer.

Android uygulamasında ek olarak **TV sesi ±**, **yön tuşları / OK / Geri / Ana ekran** ve **TV'yi kapat** düğmeleri vardır (LG'nin ikinci ekran protokolü ile).

### B) Kod ile (iPhone, bilgisayar, her tarayıcı)
Tarayıcılar güvenlik gereği yerel ağdaki cihazları tarayamaz; bu yüzden YouTube'daki "TV kodu ile bağla" yöntemi kullanılır:
1. TV'de **Web Tarayıcı**'yı açıp şu adrese git (ya da CATFLIX TV uygulamasını aç):
   `duygusalbilal-cyber.github.io/CATFLIX/tv.html`
2. TV ekranında **6 haneli kod** çıkar.
3. Telefonda **TV'ye Bağlan** → kodu gir → **Bağlan**.

İpucu: Adresi TV tarayıcısında yer imlerine eklersen sonraki seferlerde tek tıkla açılır. Kod aynı TV'de değişmez.

### iPhone'da AirPlay
LG'nin 2019 ve sonrası modellerinin çoğu AirPlay 2 destekler. iPhone'da Denetim Merkezi → **Ekran Yansıtma** ile ekranı TV'ye aktarabilirsin (bu, CATFLIX kumandasından bağımsız bir iOS özelliğidir).

## 2. CATFLIX'i TV'ye uygulama olarak kurma

**Kurulumsuz yol (önerilen):** Yukarıdaki adresi TV'nin web tarayıcısında açmak yeterlidir; Android uygulaması bunu kendisi yapar.

**Uygulama olarak (LG Geliştirici Modu):** LG İçerik Mağazası'nda yayınlamak LG'nin inceleme ve onayını gerektirir; CATFLIX şu an mağazada değildir. Kendi TV'ne kurmak için LG'nin resmî Geliştirici Modu kullanılır:

1. **Paketi indir:** [CATFLIX-webOS.ipk](https://github.com/duygusalbilal-cyber/CATFLIX/releases/download/webos/CATFLIX-webOS.ipk)
2. **LG geliştirici hesabı aç:** <https://webostv.developer.lge.com> (ücretsiz).
3. **TV'de Geliştirici Modu:** LG İçerik Mağazası'ndan **Developer Mode** uygulamasını kur, geliştirici hesabınla giriş yap, **Dev Mode Status**'u aç (TV yeniden başlar). Uygulamayı tekrar açıp **Key Server**'ı aç; ekrandaki **IP** ve **Passphrase**'i not et.
4. **Bilgisayara webOS CLI kur** (Node.js gerekir): `npm install -g @webos-tools/cli`
5. **TV'yi ekle ve anahtarı al:**
   ```
   ares-setup-device -a tv -i "host=TV_IP" -i "port=9922" -i "username=prisoner"
   ares-novacom --device tv --getkey        (Passphrase'i gir)
   ```
6. **Kur:** `ares-install --device tv CATFLIX-webOS.ipk`
7. TV'nin uygulama listesinde **CATFLIX** görünür.

Not: Geliştirici Modu oturumu sınırlı süreliğine açıktır; Developer Mode uygulamasından **Extend** ile uzatılır. Süre dolarsa geliştirici uygulamaları TV'den kaldırılır ve yeniden kurman gerekir. Bu LG'nin kuralıdır.

## 3. Teknik notlar (şeffaflık)

- **TV bulma:** Android uygulaması SSDP ile `urn:lge-com:service:webos-second-screen:1` hizmetini arar.
- **Eşleşme ve kontrol:** LG'nin ikinci ekran protokolü (SSAP, `wss://TV:3001`, eski modellerde `ws://TV:3000`). Eşleşme bildirimi (manifest) açık kaynak [lgtv2](https://github.com/hobbyquaker/lgtv2) projesinden alınmıştır (MIT lisansı, © Sebastian Raff).
- **Oynatma komutları:** Telefon ile TV'deki CATFLIX sayfası arasında, halka açık MQTT sunucuları (broker.emqx.io ve broker.hivemq.com) üzerinden taşınır. İkisine aynı anda bağlanılır; biri kapalıysa diğeri kullanılır. Taşınan bilgi yalnızca video kimliği, başlık ve oynatma komutlarıdır; hesap ya da kişisel bilgi gönderilmez. Halka açık sunucularda mesajlar başkalarınca görülebilir, bu yüzden hassas veri taşınmaz. Kodu bilen biri TV'deki CATFLIX'e komut gönderebilir; kodu yalnızca kendin kullan.
- **TV'de oynatılanlar:** Resmî YouTube kanallarındaki filmler/diziler ve canlı TV kanalları (https yayınları). Bazı canlı kanallar bölgesel kısıtlı olabilir; YouTube'da başka sitelerde oynatılmaya kapatılmış videolar TV'de de atlanır.
- **Uyumluluk:** TV sayfası eski LG tarayıcılarında da çalışacak şekilde sade yazılmıştır (webOS 3.x ve sonrası hedeflenir). Çok eski modellerde (webOS 1–2) YouTube oynatıcısı açılmayabilir.
