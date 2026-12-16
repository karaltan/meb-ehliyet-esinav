# T.C. MEB e-Sınav Sistemi (Çoklu Ders — Server + Client)

Sıfır dış bağımlılıkla (yalnızca Node.js yerleşik modülleriyle) çalışan, gerçek zamanlı **Sunucu (Yönetici) ↔ İstemci (Öğrenci Bilgisayarı)** mimarisine sahip çoklu ders MEB e-Sınav uygulaması.

## Desteklenen Sınav Dersleri (Toplam 820 Soru)

Yönetici / öğretmen panelindeki üst araç çubuğundan (veya **Sınav Ayarları** sekmesinden) tek tıkla aktif sınav dersi seçilebilir:

| Ders | Soru Havuzu | Sınavda Çıkan | Varsayılan Süre | Geçme Puanı | Kategori Dağılımı |
| --- | :---: | :---: | :---: | :---: | --- |
| **Trafik Bilgisi (MEB Ehliyet)** | 520 soru | 20 soru | 45 dk | 70 | 8 Trafik ve Çevre, 5 İlk Yardım, 4 Araç Tekniği, 3 Trafik Adabı |
| **Bilgisayar Donanımı** | 100 soru | 20 soru | 40 dk | 50 | 5 Temel Bileşenler (CPU/Anakart), 5 Bellek ve Depolama, 5 Giriş/Çıkış ve Bağlantılar, 5 BIOS, Güç ve Bakım |
| **Bilgisayar Yazılımı** | 100 soru | 20 soru | 40 dk | 50 | 5 İşletim Sistemleri, 5 Algoritma ve Programlama, 5 Veritabanı ve Web, 5 Ağ ve Bilgi Güvenliği |
| **Mesleki Gelişim Atölyesi** | 100 soru | 20 soru | 40 dk | 50 | 5 İş Sağlığı ve Güvenliği, 5 İş Etiği ve Ahilik, 5 İletişim ve Girişimcilik, 5 Çevre, Kalite ve Planlama |

## Öne Çıkan Özellikler

- **Yönetici Tarafından Tek Tıkla Ders Seçimi:** Yönetici panelinden aktif sınav değiştirildiğinde soru havuzu, kategori filtreleri, varsayılan sınav başlığı, süre, geçme puanı ve beklemedeki tüm öğrenci bilgisayarlarının ekranları anlık olarak güncellenir (sınav aktifken yanlışlıkla değiştirilmemesi için kilitlenir).
- **Öğrenci Bilgi Yazmaz — Otomatik Bilgisayar Kimliği (`PC01`..`PC20`):** Client bilgisayarlar bağlandığında bilgisayarın oturum kullanıcı adı / masa numarası ile doğrudan bekleme ekranına alınır; ağda IP ↔ Masa eşlemesi (`data/pc-map.json`) kalıcı olarak hatırlanır ve Yönetici Panelinden tek tıkla **"Masa Ata"** yapılabilir.
- **Geç Giriş Serbest, Tekrar Giriş Yasak:** Sınav başladıktan sonra geç kalan yeni adaylar sınava katılabilir; ancak sınavını erken bitiren aday yeni sekme açsa dahi çok katmanlı sunucu ve tarayıcı kilitleri (`HttpOnly` oturum çerezi, T.C., masa/PC kullanıcı adı, IP, clientId ve `localStorage` kilidi) nedeniyle tekrar sınava giremez.
- **Erken Bitirenlere Cevap Anahtarı Gizli:** Toplam sınav süresi bitmeden kendi sınavını bitiren öğrenci yalnızca puanını ve ders özetini görür; soru bazlı doğru cevaplar toplam sınav süresi dolduğunda veya Yönetici **"Sınavı Bitir"** dediğinde otomatik açılır.

## Mimari ve Dosya Yapısı

- `server.js` — Node.js HTTP + SSE (Server-Sent Events) canlı sınav sunucusu.
- `server-admin/admin.html` — Sunucuda çalışan **Yönetici / Öğretmen Paneli** (`/admin`).
- `client/student.html` — Öğrenci bilgisayarlarında açılan **Otomatik Kimlikli MEB e-Sınav Ekranı** (`/`).
- `client/client-baslat.bat` — Windows client bilgisayarlar için `%USERNAME%` okuyan otomatik başlatıcı.
- `client/client-baslat.sh` — Linux / macOS client bilgisayarlar için `whoami` okuyan otomatik başlatıcı.
- `shared/styles.css` — Kurumsal MEB e-Sınav arayüz ve erişilebilirlik stilleri.
- `data/questions.json` — 520 adet **Trafik Bilgisi (MEB Ehliyet)** sorusu (35 SVG trafik levhası görselli).
- `data/questions-donanim.json` — 100 adet **Bilgisayar Donanımı** sorusu.
- `data/questions-yazilim.json` — 100 adet **Bilgisayar Yazılımı** sorusu.
- `data/questions-mesleki.json` — 100 adet **Mesleki Gelişim Atölyesi** sorusu.
- `data/roster.json` — Client bilgisayar masa adı (`PC01`..`PC20`) ↔ Aday Ad Soyad / T.C. No eşleştirme listesi.
- `onizleme-tek-dosya.html` — 4 dersin tamamını (820 soru) içeren kurulumsuz, tek dosya tarayıcı önizleme sürümü.

## Kurulum ve Çalıştırma

Ek paket (`npm install`) gerekmez. Node.js 18+ yüklü bilgisayarda:

```bash
node server.js
```

İsteğe bağlı olarak port ve yönetici PIN kodu ortam değişkenleriyle değiştirilebilir:

```bash
PORT=3000 ADMIN_PIN=1234 node server.js
```

## Kullanım Akışı (Salon Senaryosu)

1. **Sunucu (Öğretmen) Bilgisayarı:**
   - Tarayıcıda `http://localhost:3000/admin` adresini açın ve PIN kodu (`1234`) ile giriş yapın.
   - **2. Aday / Masa Listesi** sekmesinden client bilgisayar kullanıcı adlarını adayların Ad Soyad ve T.C. bilgileriyle eşleştirin (tek tek veya Excel/CSV toplu yapıştırarak).
   - Üst bilgi çubuğundan sunucu IP'si otomatik gömülü **`client-baslat.bat`** (Windows) veya **`client-baslat.sh`** (Linux/Mac) dosyasını indirip öğrenci bilgisayarlarının masaüstüne kopyalayın.
2. **Client (Öğrenci) Bilgisayarları:**
   - Öğrenci `client-baslat.bat` dosyasına çift tıklar (veya açılışta otomatik çalıştırılır).
   - Bilgisayarın Windows/Linux oturum kullanıcı adı **Masa No** olarak otomatik alınır; adayın Adı Soyadı ve T.C. Kimlik Numarası ekrana otomatik gelir.
   - Öğrenci bilgi yazmadan yalnızca **"✓ Bilgilerim Doğru, Sınava Hazırım"** butonuna basar ve bekleme ekranında kalır.
3. **Sınavı Başlatma ve Sonuçlar:**
   - Yönetici **"▶ Sınavı Başlat (Soruları Gönder)"** butonuna bastığında 520 soruluk havuzdan seçilen 20 soru tüm bağlı öğrenci bilgisayarlarına eş zamanlı gönderilir.
   - Erken bitiren öğrencilerin oturumu anında kilitlenir ve toplam süre dolana kadar soru bazlı doğru cevaplar gizli tutulur.
   - Toplam süre dolduğunda veya Yönetici sınavı tamamen bitirdiğinde cevap anahtarı tüm adaylarda otomatik açılır; sonuçlar CSV olarak indirilebilir veya salon tutanağı yazdırılabilir.
