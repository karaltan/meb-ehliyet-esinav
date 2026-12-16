# T.C. MEB MTSK (Ehliyet) e-Sınav Sistemi (Server + Client)

Sıfır dış bağımlılıkla (yalnızca Node.js yerleşik modülleriyle) çalışan, gerçek zamanlı **Sunucu (Yönetici) ↔ İstemci (Öğrenci Bilgisayarı)** mimarisine sahip MEB Ehliyet e-Sınav uygulaması.

## Öne Çıkan Özellikler

- **520 Soruluk MEB Ehliyet Soru Havuzu → 20 Soruluk Dengeli Sınav:** Her sınav başlangıcında havuzdan resmi MEB dağılımına uygun (8 Trafik ve Çevre, 5 İlk Yardım, 4 Araç Tekniği, 3 Trafik Adabı) rastgele 20 soru seçilir; 35 soru yerleşik SVG trafik levhası/gösterge görseli içerir.
- **Öğrenci Bilgi Yazmaz — Gerçek Bilgisayar Kullanıcı Adına Göre Sıkı Eşleştirme:** Öğrenciler isim, T.C. veya masa numarası yazmaz. Client bilgisayarda `client-baslat.bat` (Windows `%USERNAME%`) veya `client-baslat.sh` (Linux/macOS `whoami`) çalıştırıldığında client bilgisayarın işletim sistemi kullanıcı adı (`PC01`, `PC02`, `PC14` vb.) masa numarası olarak otomatik alınır (yerel açılışta doğrudan OS kullanıcı adı, ağda NetBIOS/DNS/IP kullanılır). Oturum sırasına göre başka bir adayın bilgisi **kesinlikle atanmaz**; listede (`data/roster.json`) kaydı olmayan bir bilgisayar kendi kullanıcı adıyla **"Aday Atanmadı"** durumunda bekler ve Yönetici Panelinden tek tıkla **"Aday Ata"** ile eşleştirildiği anda ekranı otomatik güncellenir.
- **Geç Giriş Serbest, Tekrar Giriş Yasak:** Sınav başladıktan sonra geç kalan yeni adaylar sınava katılabilir; ancak sınavını erken bitiren aday yeni sekme açsa dahi sunucu tarafı kilitleri (`HttpOnly` çerez, T.C., masa/PC kullanıcı adı, IP ve sekme senkronizasyonu) nedeniyle tekrar sınava giremez.
- **Erken Bitirenlere Cevap Anahtarı Gizli:** Toplam sınav süresi bitmeden kendi sınavını bitiren öğrenci yalnızca puanını ve ders özetini görür; soru bazlı doğru cevaplar toplam sınav süresi dolduğunda veya Yönetici **"Sınavı Bitir"** dediğinde otomatik açılır.

## Mimari ve Dosya Yapısı

- `server.js` — Node.js HTTP + SSE (Server-Sent Events) canlı sınav sunucusu.
- `server-admin/admin.html` — Sunucuda çalışan **Yönetici / Öğretmen Paneli** (`/admin`).
- `client/student.html` — Öğrenci bilgisayarlarında açılan **Otomatik Kimlikli MEB e-Sınav Ekranı** (`/`).
- `client/client-baslat.bat` — Windows client bilgisayarlar için `%USERNAME%` okuyan otomatik başlatıcı.
- `client/client-baslat.sh` — Linux / macOS client bilgisayarlar için `whoami` okuyan otomatik başlatıcı.
- `shared/styles.css` — Kurumsal MEB e-Sınav arayüz ve erişilebilirlik stilleri.
- `data/questions.json` — 520 adet MEB MTSK (Ehliyet) sorusu (yönetici panelinden aranabilir, düzenlenebilir, JSON içe/dışa aktarılabilir).
- `data/roster.json` — Client bilgisayar kullanıcı adı (`pcUsername`) ↔ Aday Ad Soyad / T.C. No eşleştirme listesi.
- `data/results.json` — Tamamlanan sınav oturumlarının otomatik kayıt arşivi.
- `onizleme-tek-dosya.html` — Kurulumsuz, tek dosya tarayıcı önizleme sürümü.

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
