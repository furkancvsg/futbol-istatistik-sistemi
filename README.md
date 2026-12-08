# Futbolcu Performans Takip ve Scout Yönetim Sistemi

Süper Lig takımlarının puan durumunu ve oyuncuların mevkiye özel istatistiklerini takip eden, rol bazlı yetkilendirmeye sahip bir web uygulaması. Backend Node.js/Express ile yazılmış bir REST API, veriler MongoDB'de tutuluyor.

<!-- Ekran görüntüleri: docs/ klasörüne ekleyip aşağıdaki satırları açın -->
<!-- ![Puan tablosu](docs/puan-tablosu.png) -->
<!-- ![Oyuncu istatistikleri](docs/oyuncu-istatistikleri.png) -->
<!-- ![Kurucu Admin paneli](docs/admin-paneli.png) -->

## Özellikler

- **Kayıt ve giriş:** Şifreler bcrypt ile hashlenir, oturum JWT ile yönetilir.
- **4 rollü yetkilendirme:** Tüm kontroller sunucu tarafında, middleware ve controller katmanında yapılır.
- **Admin başvuru akışı:** Kullanıcı giriş yaptıktan sonra panelden takım ve gerekçe belirterek adminlik ister; Kurucu Admin başvuruyu Takım Admini ya da Süper Admin olarak onaylar veya reddeder.
- **Yönetici yönetimi:** Kurucu Admin, adminlerin sorumlu olduğu takımı değiştirebilir veya yetkilerini kaldırabilir. Rol her istekte veritabanından okunduğu için değişiklik anında geçerli olur.
- **Mevkiye özel istatistikler:** Kaleci (kurtarış, gol yememe), defans ve bek (top kapma, pas arası), orta saha ve kanat (kilit pas, pas isabeti, orta, çalım), forvet (gol, asist, xG).
- **Puan tablosu:** Takımlar puan ve averaja göre sıralanır; bir takıma tıklayınca oyuncuları listelenir, filtrelenir ve sıralanır.
- **API dokümantasyonu:** Swagger UI (`/api-docs`); 17 endpoint, istek/cevap şemaları ve JWT ile denenebilir.
- **Veri doğrulama:** Negatif istatistik, %100'ü aşan yüzde, toplam maçtan fazla 11 başlama ve ligde olmayan takım reddedilir.
- **Testler:** Jest ve mock nesnelerle controller ve middleware testleri.

## Roller

| Rol | Yetkiler |
| --- | --- |
| Kurucu Admin | Admin başvurularını onaylar/reddeder, adminlerin takımını değiştirir veya yetkisini kaldırır, her takımda tüm işlemleri yapar |
| Süper Admin | Takım ekler/siler, tüm takımların oyuncularını yönetir |
| Takım Admini | Yalnızca sorumlu olduğu takımın oyuncularını ekler, günceller, siler |
| Kullanıcı | İstatistikleri görüntüler, yöneticilik başvurusu yapar |

## Teknolojiler

**Backend:** Node.js, Express, MongoDB, Mongoose, JWT, bcrypt, Swagger
**Frontend:** JavaScript, HTML5, CSS3, Bootstrap
**Test:** Jest, node-mocks-http

## Kurulum

```bash
git clone https://github.com/furkancvsg/futbol-istatistik-sistemi.git
cd futbol-istatistik-sistemi
npm install
cp .env.example .env   # ardından .env içindeki değerleri doldurun
npm start
```

Uygulama `http://localhost:3000`, API dokümantasyonu `http://localhost:3000/api-docs` adresinde açılır.

**Ortam değişkenleri** (`.env`):

| Değişken | Açıklama |
| --- | --- |
| `MONGO_URI` | MongoDB bağlantı adresi (ör. MongoDB Atlas). Boş bırakılırsa yerel MongoDB kullanılır |
| `JWT_SECRET` | Token imzalamak için uzun, rastgele bir anahtar |
| `PORT` | Sunucu portu (varsayılan 3000) |

**İlk Kurucu Admin:** Güvenlik nedeniyle kayıt formundan Kurucu Admin olunamaz. Sitede normal bir hesapla kayıt olun, sonra:

```bash
npm run kurucu -- ornek@mail.com
```

**Veritabanını sıfırlamak:** `npm run db:sifirla` bağlı veritabanını ve kayıt sayılarını gösterir; `npm run db:sifirla -- --evet` hepsini siler.

## Gerçek Süper Lig verisi (API-Football)

Puan tablosu ve oyuncu istatistikleri [API-Football](https://www.api-football.com/)'dan çekilebilir. Ücretsiz hesabın anahtarını `.env` dosyasına `API_FOOTBALL_KEY=...` olarak ekleyin.

```bash
npm run veri-cek -- --sadece-tablo   # sadece puan tablosu (2 istek)
npm run veri-cek                     # puan tablosu + oyuncular
npm run veri-cek -- --sezon 2024     # belirli bir sezon
npm run veri-cek -- --sezon 2024 --ara icardi   # tek oyuncuyu isimle çek (1-2 istek)
```

- Komut tekrar çalıştırılınca kayıtları günceller, çoğaltmaz. Elle eklenen oyuncular silinmez; aynı takımda aynı isimde bir oyuncu varsa API verisiyle güncellenir.
- Ücretsiz plan yalnızca 2022-2024 sezonlarını açar (`--sezon 2024` = 2024-25), günde 100 istek ve en fazla 3 sayfa verir. Bu yüzden oyuncular takım takım çekilir; tüm lig yaklaşık 40 istek tutar. Hak biterse komut kaldığı takımı yazar, ertesi gün `--takimdan` ile devam edilir. Kadrosu 3 sayfadan uzun takımlarda eksik kalan oyuncu `--ara` ile tek tek çekilebilir.
- API'de olmayan alanlar (xG, kafa vuruşu, orta, uzun pas, top kazanma, gol yemeden biten maç) boş kalır; listede kimsede verisi olmayan sütun gizlenir. API bek/kanat ayrımı yapmadığı için mevkiler Kaleci, Defans, Orta Saha ve Forvet olarak gelir.
- Bir admin oyuncuyu elle ekler ya da düzenlerse oyuncu işaretlenir; komut tekrar çalıştırıldığında bu oyuncunun üzerine yazmaz.
- Takım adları Türkçe yazımla kaydedilir ("Besiktas" yerine "Beşiktaş"). Daha önce İngilizce yazımla kaydedilmiş takımlar, komut bir kez daha çalıştırılınca oyuncuları ve adminleriyle birlikte yeniden adlandırılır.

## Testler

```bash
npm test
```

## API

| Metot | Endpoint | Yetki |
| --- | --- | --- |
| POST | `/api/auth/register` | Herkes |
| POST | `/api/auth/login` | Herkes |
| GET | `/api/auth/me` | Giriş yapmış kullanıcı |
| POST | `/api/auth/send-panel-request` | Giriş yapmış kullanıcı |
| GET | `/api/auth/pending-admins` | Kurucu Admin |
| PUT | `/api/auth/approve-admin/:userId` | Kurucu Admin |
| PUT | `/api/auth/reject-admin/:userId` | Kurucu Admin |
| GET | `/api/auth/active-admins` | Kurucu Admin |
| PUT | `/api/auth/update-admin-team/:userId` | Kurucu Admin |
| DELETE | `/api/auth/remove-admin/:userId` | Kurucu Admin |
| GET | `/api/players` | Herkes |
| POST | `/api/players` | Takım Admini, Süper Admin, Kurucu Admin |
| PUT | `/api/players/:id` | Takım Admini, Süper Admin, Kurucu Admin |
| DELETE | `/api/players/:id` | Takım Admini, Süper Admin, Kurucu Admin |
| GET | `/api/players/teams` | Herkes |
| POST | `/api/players/teams` | Süper Admin, Kurucu Admin |
| DELETE | `/api/players/teams/:teamId` | Süper Admin, Kurucu Admin |

## Proje yapısı

```
app.js              Sunucu, Swagger ve MongoDB bağlantısı
config/             JWT ayarları
utils/              Ortak yardımcılar (takım adı karşılaştırma, oyuncu verisi doğrulama)
scripts/            Geliştirme komutları (veritabanı sıfırlama, Kurucu Admin atama)
controllers/        İş mantığı (auth, oyuncu, takım)
middlewares/        authMiddleware (JWT doğrulama), requireRole (rol kontrolü)
models/             Mongoose şemaları (User, Player, Team)
routes/             API rotaları
public/             Frontend (HTML, CSS, JavaScript)
tests/              Jest testleri
```

## Geliştirici

Furkan Çavuşoğlu · [GitHub](https://github.com/furkancvsg) · [LinkedIn](https://www.linkedin.com/in/furkan-%C3%A7avu%C5%9Fo%C4%9Flu-b972112bb/)
