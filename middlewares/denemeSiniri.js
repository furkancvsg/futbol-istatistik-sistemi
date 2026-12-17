// Giriş ve kayıt uçları için IP başına istek sınırı (kaba kuvvet şifre denemesine karşı).
// Sınır aşılınca 429 döner; mesaj ön yüzde bildirim olarak gösterilir.
const { rateLimit } = require("express-rate-limit");

const sinirla = ({ dakika, adet, mesaj, ek = {} }) =>
  rateLimit({
    windowMs: dakika * 60 * 1000,
    limit: adet,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    ...ek,
    handler: (req, res) => res.status(429).json({ error: mesaj }),
  });

// 15 dakikada en fazla 10 hatalı giriş denemesi (başarılı girişler sayılmaz)
const girisSiniri = sinirla({
  dakika: 15,
  adet: 10,
  mesaj: "Çok fazla hatalı giriş denemesi yaptın. 15 dakika sonra tekrar dene.",
  ek: { skipSuccessfulRequests: true },
});

// 1 saatte en fazla 5 yeni hesap
const kayitSiniri = sinirla({
  dakika: 60,
  adet: 5,
  mesaj: "Bu bağlantıdan çok fazla kayıt yapıldı. Bir saat sonra tekrar dene.",
});

module.exports = { girisSiniri, kayitSiniri };
