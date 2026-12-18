# Futbolcu Performans Takip ve Scout Yönetim Sistemi

Süper Lig takımlarının puan durumunu ve oyuncuların mevkiye özel istatistiklerini takip eden, rol bazlı yetkilendirmeye sahip bir web uygulaması. Backend Node.js/Express ile yazılmış bir REST API, veriler MongoDB'de tutuluyor.

<!-- Yayına alındıktan sonra adresi yazıp satırı açın -->
<!-- **Canlı demo:** https://super-lig-scout.onrender.com · İlk açılış yaklaşık 1 dakika sürebilir (ücretsiz sunucu uykudan uyanıyor). -->

<!-- Ekran görüntüleri: docs/ klasörüne ekleyip aşağıdaki satırları açın -->
<!-- ![Puan tablosu](docs/puan-tablosu.png) -->
<!-- ![Oyuncu istatistikleri](docs/oyuncu-istatistikleri.png) -->
<!-- ![Kurucu Admin paneli](docs/admin-paneli.png) -->

## Özellikler

- **Kayıt ve giriş:** Şifreler bcrypt ile hashlenir, oturum JWT ile yönetilir. Kaba kuvvet denemelerine karşı IP başına sınır vardır (15 dakikada 10 hatalı giriş, saatte 5 kayıt).
- **4 rollü yetkilendirme:** Tüm kontroller sunucu tarafında, middleware ve controller katmanında yapılır.
- **Admin başvuru akışı:** Kullanıcı giriş yaptıktan sonra panelden takım ve gerekçe belirterek adminlik ister; Kurucu Admin başvuruyu Takım Admini ya da Süper Admin olarak onaylar veya reddeder.
- **Yönetici yönetimi:** Kurucu Admin, adminlerin sorumlu olduğu takımı değiştirebilir veya yetkilerini kaldırabilir. Rol her istekte veritabanından okunduğu için değişiklik anında geçerli olur.
- **Detaylı mevkiler (maç kadrolarından):** API'nin oyuncu istatistikleri sadece Kaleci / Defans / Orta Saha / Forvet ayrımı yapar. `npm run kadro-cek` her maçın ilk 11'indeki saha konumundan (grid) mevkiyi bulur: dörtlü defansın uçları Bek, ortası Stoper; ikili pivot Defansif Orta Saha; 4-2-3-1'in 10 numarası Ofansif Orta Saha; üçlü hücumun uçları Kanat. Oyuncunun en sık oynadığı yer mevkisi olur; oyuncu adının üzerine gelince dağılım görünür. Admin elle düzeltebilir.
- **Mevkiye özel istatistikler:** Her oyuncuda maç, ilk 11, dakika ve reyting; kalecide kurtarış ve yenilen gol, defansta top çalma ve pas arası, orta sahada kilit pas ve pas isabeti, forvet ve kanatta isabetli şut ve şut isabeti %. Tüm mevkilerde sarı/kırmızı kart.
- **Oyuncu karşılaştırma:** İki oyuncu radar grafiğinde (Chart.js) yan yana görünür. Her eksen, oyuncunun mevkisinde en az 450 dakika oynamış oyuncular arasındaki yüzdelik dilimidir; sayım istatistikleri 90 dakika başına çevrilerek kıyaslanır.
- **Toplam / 90 dakika başı:** Oyuncu listesi tek tıkla 90 dakika başı değerlere geçer; sıralama da buna göre yapılır. 450 dakikadan az oynayanlar bu görünümde soluk gösterilir ve sona alınır. Seçim tarayıcıda hatırlanır.
- **Puan tablosu:** Takımlar puan ve averaja göre sıralanır; bir takıma tıklayınca oyuncuları listelenir, filtrelenir ve sıralanır.
- **API dokümantasyonu:** Swagger UI (`/api-docs`); 18 endpoint, istek/cevap şemaları ve JWT ile denenebilir.
- **İlişkisel bağ:** Oyuncu takımına `teamId` (ObjectId) ile bağlıdır; takım adı API cevabına Mongoose `populate` ile eklenir. Takım yeniden adlandırılınca oyuncular etkilenmez.
- **Veri doğrulama:** Negatif istatistik, %100'ü aşan yüzde, toplam maçtan fazla 11 başlama ve ligde olmayan takım reddedilir.
- **Testler:** Jest ve mock nesnelerle controller ve middleware testleri, Supertest ile uçtan uca sunucu testleri.

## Roller

| Rol | Yetkiler |
| --- | --- |
| Kurucu Admin | Admin başvurularını onaylar/reddeder, adminlerin takımını değiştirir veya yetkisini kaldırır, her takımda tüm işlemleri yapar |
| Süper Admin | Takım ekler/siler, tüm takımların oyuncularını yönetir |
| Takım Admini | Yalnızca sorumlu olduğu takımın oyuncularını ekler, günceller, siler |
| Kullanıcı | İstatistikleri görüntüler, yöneticilik başvurusu yapar |

## Teknolojiler

**Backend:** Node.js, Express, MongoDB, Mongoose, JWT, bcrypt, Swagger
**Frontend:** JavaScript, HTML5, CSS3, Bootstrap, Chart.js
**Test:** Jest, node-mocks-http, Supertest
**Yayın:** Render, MongoDB Atlas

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
| `NODE_ENV` | Yayında `production`; bu durumda `MONGO_URI` zorunludur |

**İlk Kurucu Admin:** Güvenlik nedeniyle kayıt formundan Kurucu Admin olunamaz. Sitede normal bir hesapla kayıt olun, sonra:

```bash
npm run kurucu -- ornek@mail.com
```

**Eski veritabanını güncellemek:** Oyuncular takımlarına kimlikle (`teamId`) bağlıdır. Bu değişiklikten önce oluşturulmuş bir veritabanında oyuncular takıma isimle bağlıysa bir kez şunu çalıştırın (önce `--evet` olmadan çalıştırıp ne değişeceğine bakın):

```bash
npm run takim-bagla -- --evet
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
- Sadece API'nin verdiği istatistikler kullanılır. Oyuncunun hiç yapmadığı sayımlar (golsüz oyuncunun golü) API'den boş gelir ve 0 kaydedilir; yüzdeler (pas isabeti gibi) API vermediyse boş kalır. Hangi alanda kaç oyuncunun verisi olduğunu `npm run veri-durumu` gösterir. API bek/kanat ayrımı yapmadığı için mevkiler Kaleci, Defans, Orta Saha ve Forvet olarak gelir.
- Bir admin oyuncuyu elle ekler ya da düzenlerse oyuncu işaretlenir; komut tekrar çalıştırıldığında bu oyuncunun üzerine yazmaz.
- Takım adları Türkçe yazımla kaydedilir ("Besiktas" yerine "Beşiktaş"). Daha önce İngilizce yazımla kaydedilmiş takımlar, komut bir kez daha çalıştırılınca yeniden adlandırılır; oyuncular takıma kimlikle bağlı olduğu için etkilenmez, takım adminlerinin kulüp adı birlikte güncellenir.

## Yayına alma (Render + MongoDB Atlas)

Site Render'ın ücretsiz planında, veritabanı MongoDB Atlas'ın ücretsiz kümesinde çalışır. Depodaki `render.yaml` Render ayarlarını hazır tutar.

**1. MongoDB Atlas**

1. [cloud.mongodb.com](https://cloud.mongodb.com) üzerinde ücretsiz bir küme (Free / M0) oluşturun, bölge olarak Frankfurt seçin.
2. *Database Access* bölümünde bir veritabanı kullanıcısı ekleyin.
3. *Network Access* bölümüne `0.0.0.0/0` ekleyin (Render'ın ücretsiz planında sabit IP yok).
4. *Connect > Drivers* ekranındaki bağlantı adresini kopyalayın ve `?` işaretinden önce veritabanı adını ekleyin:
   `mongodb+srv://KULLANICI:SIFRE@kume.xxxxx.mongodb.net/super-lig-scout?retryWrites=true&w=majority`
   Şifrede `@`, `:` ya da `/` varsa adreste sorun çıkar; sadece harf ve rakam kullanmak en kolayı.

**2. Atlas'a veri yükleme (kendi bilgisayarınızdan)**

`.env` içindeki `MONGO_URI` satırına geçici olarak Atlas adresini yazın, sonra:

```bash
npm run veri-cek -- --sezon 2024
```

**3. Render**

1. [render.com](https://render.com)'da GitHub ile giriş yapın, *New > Blueprint* ile bu depoyu seçin.
2. Sorulan `MONGO_URI` değerine Atlas adresini girin. `JWT_SECRET` otomatik üretilir.
3. Kurulum bitince site `https://super-lig-scout.onrender.com` benzeri bir adreste açılır. `/api/saglik` adresi `{"durum":"ok"}` dönmelidir.

**4. Kurucu Admin**

Yayındaki sitede kayıt olun, sonra `.env` hâlâ Atlas'ı gösterirken:

```bash
npm run kurucu -- ornek@mail.com
```

İş bitince yerel geliştirmeye dönmek için `.env` içindeki `MONGO_URI` satırını tekrar boşaltın.

> Ücretsiz Render servisi 15 dakika istek almazsa uykuya geçer; sonraki ilk açılış yaklaşık bir dakika sürer. `main` dalına her push'ta site otomatik yeniden yayınlanır.

## Detaylı mevkiler: `npm run kadro-cek`

```bash
npm run kadro-kontrol -- --sezon 2024                  # kadrolarda saha konumu geliyor mu (2 istek)
npm run kadro-cek -- --sezon 2024                      # kadroları çek ve veritabanına uygula
npm run kadro-cek -- --sezon 2024 --sadece-uygula      # istek harcamadan, çekilmiş kadroları uygula
```

- Her maç 1 istek; sezon yaklaşık 342 maç. Ücretsiz planda günde 100 istek olduğu için komut her gün en yeni maçtan geriye doğru kaldığı yerden devam eder. İlk gün son ~10 haftanın kadroları çekilir ve mevkiler o maçlara göre belirlenir; sonraki günlerde tüm sezona tamamlanır.
- Çekilen kadrolar `veri/kadrolar-2024.json` dosyasında saklanır (git'e eklenmez). Başka bir veritabanına (ör. Atlas) uygulamak için `--sadece-uygula` yeterli, istek harcanmaz.
- `npm run veri-cek` tekrar çalıştığında kadrodan bulunan mevkiyi ezmez.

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
| GET | `/api/saglik` | Herkes (sunucu ve veritabanı durumu) |

## Proje yapısı

```
app.js              Sunucu, Swagger ve MongoDB bağlantısı
render.yaml         Render yayın ayarları
config/             JWT ayarları
utils/              Ortak yardımcılar (takım adı karşılaştırma, oyuncu verisi doğrulama)
scripts/            Geliştirme komutları (veri çekme, veritabanı sıfırlama, Kurucu Admin atama, takım kimliği taşıma)
controllers/        İş mantığı (auth, oyuncu, takım)
middlewares/        authMiddleware (JWT doğrulama), requireRole (rol kontrolü), denemeSiniri (istek sınırı)
models/             Mongoose şemaları (User, Player, Team)
routes/             API rotaları
public/             Frontend (HTML, CSS, JavaScript)
tests/              Jest testleri
```

## Geliştirici

Furkan Çavuşoğlu · [GitHub](https://github.com/furkancvsg) · [LinkedIn](https://www.linkedin.com/in/furkan-%C3%A7avu%C5%9Fo%C4%9Flu-b972112bb/)
