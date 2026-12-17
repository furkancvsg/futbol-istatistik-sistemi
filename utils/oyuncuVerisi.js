// Oyuncu ekleme ve güncellemede istekten gelen veriyi tek yerden doğrular.
// Hem createPlayer hem updatePlayer bunu kullanır; böylece bir alan birinde
// kaydedilip diğerinde kaybolmaz.

// Kaydedilebilecek istatistik alanları ve ekranda görünen adları.
// Hepsi API-Football'dan gelir; admin elle de düzeltebilir.
//
// API'nin vermediği xG, kafa şutu, isabetli orta, uzun pas %, top kazanma ve
// gol yemeden maç alanları bilerek listede yok: şemada duruyorlar (eski veriler
// silinmesin diye) ama formda, listede ve doğrulamada kullanılmıyorlar.
// Hangisinde kaç oyuncunun verisi olduğunu görmek için: npm run veri-durumu
const ISTATISTIK_ALANLARI = {
  totalMatches: "Toplam Maç",
  starts11: "11 Başlama",
  minutes: "Dakika",
  rating: "Reyting",
  goals: "Gol",
  assists: "Asist",
  dribbles: "Çalım",
  keyPasses: "Kilit Pas",
  passAccuracy: "Pas %",
  shotsOnTarget: "İsabetli Şut",
  shotAccuracy: "Şut İsabeti %",
  foulsCommitted: "Yapılan Faul",
  tackles: "Top Çalma",
  interceptions: "Pas Arası",
  duelsWon: "İkili Mücadele %",
  saves: "Kurtarış",
  goalsConceded: "Yenilen Gol",
  yellowCards: "Sarı Kart",
  redCards: "Kırmızı Kart",
};

// Her mevkide olan genel alanlar
const GENEL_ALANLAR = ["totalMatches", "starts11", "minutes", "rating"];

// Her mevkide gösterilen ve girilen istatistikler (genel alanlara ek olarak).
// Ön yüzdeki public/app.js içindeki MEVKI_ALANLARI ile aynı tutulmalı.
const KARTLAR = ["yellowCards", "redCards"];
const MEVKI_ALANLARI = {
  Kaleci: ["saves", "goalsConceded", ...KARTLAR],
  Defans: ["goals", "assists", "tackles", "interceptions", "passAccuracy", "foulsCommitted", "duelsWon", ...KARTLAR],
  Bek: ["goals", "assists", "keyPasses", "tackles", "interceptions", "dribbles", "foulsCommitted", "duelsWon", ...KARTLAR],
  "Orta Saha": ["goals", "assists", "keyPasses", "passAccuracy", "dribbles", "tackles", "foulsCommitted", "duelsWon", ...KARTLAR],
  Kanat: ["goals", "assists", "keyPasses", "dribbles", "shotsOnTarget", "shotAccuracy", "foulsCommitted", "duelsWon", ...KARTLAR],
  Forvet: ["goals", "assists", "shotsOnTarget", "shotAccuracy", "keyPasses", "dribbles", "foulsCommitted", "duelsWon", ...KARTLAR],
};

// Mevkide kullanılmayan istatistikleri boşaltır (ör. kalecinin gol alanı)
function mevkiDisiAlanlariTemizle(veri) {
  const gecerli = [...GENEL_ALANLAR, ...(MEVKI_ALANLARI[veri.position] || [])];
  const sonuc = { ...veri };
  for (const alan of Object.keys(ISTATISTIK_ALANLARI)) {
    if (!gecerli.includes(alan)) sonuc[alan] = null;
  }
  return sonuc;
}

// 0 ile 100 arasında olması gereken yüzde alanları
const YUZDE_ALANLARI = ["passAccuracy", "duelsWon", "shotAccuracy"];

// Ondalıklı olabilen alanlar (yüzdeler ve reyting); geri kalanlar tam sayı olmalı
const ONDALIKLI_ALANLAR = ["rating", ...YUZDE_ALANLARI];

// Üst sınırı olan diğer alanlar
const UST_SINIRLAR = { rating: 10 };

const METIN_ALANLARI = ["name", "team", "position"];

// İstekten gelen gövdeyi temizler.
// Dönüş: { veri } ya da { hata }. Listede olmayan alanlar (_id, createdAt vb.) atılır.
// sadeceGelenler=true ise (güncelleme) gövdede olmayan alanlar veriye eklenmez.
function oyuncuVerisiniHazirla(govde = {}, { sadeceGelenler = false } = {}) {
  const veri = {};

  for (const alan of METIN_ALANLARI) {
    if (!(alan in govde)) continue;
    const deger = govde[alan];
    veri[alan] = typeof deger === "string" ? deger.trim() : deger;
  }

  for (const [alan, etiket] of Object.entries(ISTATISTIK_ALANLARI)) {
    if (!(alan in govde)) {
      if (!sadeceGelenler) veri[alan] = null;
      continue;
    }

    const ham = govde[alan];
    if (ham === undefined || ham === null || ham === "") {
      veri[alan] = null; // Boş bırakılan alan "Veri Yok" olarak görünür
      continue;
    }

    const sayi = Number(ham);
    if (!Number.isFinite(sayi)) {
      return { hata: `${etiket} bir sayı olmalıdır.` };
    }
    if (sayi < 0) {
      return { hata: `${etiket} negatif olamaz.` };
    }
    if (!ONDALIKLI_ALANLAR.includes(alan) && !Number.isInteger(sayi)) {
      return { hata: `${etiket} tam sayı olmalıdır.` };
    }
    if (YUZDE_ALANLARI.includes(alan) && sayi > 100) {
      return { hata: `${etiket} 100'den büyük olamaz.` };
    }
    if (alan in UST_SINIRLAR && sayi > UST_SINIRLAR[alan]) {
      return { hata: `${etiket} ${UST_SINIRLAR[alan]}'dan büyük olamaz.` };
    }
    veri[alan] = sayi;
  }

  return { veri };
}

// Alanlar arası tutarlılık: oyuncunun son halinde (eski + yeni veri) kontrol edilir.
function tutarlilikHatasi(oyuncu) {
  const { totalMatches, starts11, minutes } = oyuncu;
  const varMi = (x) => x !== undefined && x !== null;

  if (varMi(totalMatches) && varMi(starts11) && starts11 > totalMatches) {
    return "11'de başladığı maç sayısı toplam maç sayısından büyük olamaz.";
  }
  // Uzatmalarla bir maç en fazla 120 dakika
  if (varMi(totalMatches) && varMi(minutes) && minutes > totalMatches * 120) {
    return "Dakika, oynadığı maç sayısına göre fazla (maç başına en fazla 120).";
  }
  return null;
}

module.exports = {
  ISTATISTIK_ALANLARI,
  GENEL_ALANLAR,
  MEVKI_ALANLARI,
  mevkiDisiAlanlariTemizle,
  oyuncuVerisiniHazirla,
  tutarlilikHatasi,
};
