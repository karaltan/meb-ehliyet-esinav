# T.C. MEB MTSK (Ehliyet) e-Sınav Sistemi (Server + Client)

Sıfır dış bağımlılıkla (yalnızca Node.js yerleşik modülleriyle) çalışan, gerçek zamanlı **Sunucu (Yönetici) ↔ İstemci (Öğrenci Bilgisayarı)** mimarisine sahip MEB Ehliyet e-Sınav uygulaması.

## Mimari ve Dosya Yapısı

- `server.js` — Node.js HTTP + SSE (Server-Sent Events) canlı sınav sunucusu.
- `server-admin/admin.html` — Sunucuda çalışan **Yönetici / Öğretmen Dosyası** (`/admin`).
- `client/student.html` — Öğrenci bilgisayarlarında açılan **MEB e-Sınav Kiosk Ekranı** (`/`).
- `shared/styles.css` — Kurumsal MEB e-Sınav arayüz ve erişilebilirlik stilleri.
- `data/questions.json` — 20 adet SVG görselli MEB MTSK (Ehliyet) sorusu (yönetici panelinden düzenlenebilir).
- `data/results.json` — Tamamlanan sınav oturumlarının otomatik kayıt arşivi.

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
   - Tarayıcıda `http://localhost:3000/admin` adresini açın.
   - Yönetici PIN kodu (varsayılan: `1234`) ile giriş yapın.
   - Üstteki bilgi çubuğunda aynı yerel ağdaki (LAN) öğrenci bilgisayarlarının bağlanacağı adres (örn. `http://192.168.1.25:3000`) görüntülenir.
2. **Client (Öğrenci) Bilgisayarları:**
   - Her öğrenci bilgisayarı tarayıcıdan `http://<SUNUCU-IP>:3000` adresini açar.
   - Masa No, T.C. Kimlik / Aday No ve Ad Soyad girerek **Sınav Salonuna Bağlan** butonuna basar.
   - Aday bekleme ekranına alınır ve Yönetici Panelindeki canlı listede *"Bekliyor"* olarak görünür.
3. **Sınavı Başlatma:**
   - Yönetici **"Sınavı Başlat (Soruları Gönder)"** butonuna bastığı anda sorular (cevap anahtarı gizli olarak) tüm bağlı öğrenci bilgisayarlarına eş zamanlı gönderilir ve geri sayım başlar.
   - Öğrencilerin ilerlemesi yönetici panelinde anlık takip edilir; yönetici sınavı duraklatabilir, devam ettirebilir veya sonlandırabilir.
   - Sınav sonunda 100 üzerinden puan (≥70 BAŞARILI), ders bazlı başarı dağılımı ve soru inceleme ekranı otomatik hesaplanır.
