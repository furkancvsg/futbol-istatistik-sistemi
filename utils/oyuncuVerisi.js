// Oyuncu ekleme ve güncellemede istekten gelen veriyi tek yerden doğrular.
// Hem createPlayer hem updatePlayer bunu kullanır; böylece bir alan birinde
// kaydedilip diğerinde kaybolmaz.

// Kaydedilebilecek istatistik alanları ve ekranda görünen adları
const ISTATISTIK_ALANLARI = {
  totalMatches: "Toplam Maç",
  starts11: "11 Başlama",
  goals: "Gol",
  assists: "Asist",
  xG: "xG",
  dribbles: "Çalım",
  crosses: "İsabetli Orta",
  keyPasses: "Kilit Pas",
  passAccuracy: "Pas %",
  shotsOnTarget: "İsabetli Şut",
  headerShots: "Kafa Şutu",
  foulsCommitted: "Yapılan Faul",
  tackles: "Top Çalma",
  interceptions: "Pas Arası",
  duelsWon: "İkili Mücadele %",
  ballRecoveries: "Top Kazanma",
  longPassAccuracy: "Uzun Pas %",
  saves: "Kurtarış",
  cleanSheets: "Gol Yememe",
  goalsConceded: "Yenilen Gol",
};

// Her mevkide gösterilen ve girilen istatistikler (maç ve ilk 11 hepsinde var).
// Ön yüzdeki public/app.js içindeki MEVKI_ALANLARI ile aynı tutulmalı.
const MEVKI_ALANLARI = {
  Kaleci: ["saves", "goalsConceded", "cleanSheets"],
  Defans: ["goals", "assists", "tackles", "interceptions", "passAccuracy", "crosses", "foulsCommitted", "duelsWon"],
  Bek: ["goals", "assists", "tackles", "interceptions", "crosses", "dribbles", "foulsCommitted", "duelsWon"],
  "Orta Saha": ["goals", "assists", "keyPasses", "passAccuracy", "longPassAccuracy", "ballRecoveries", "dribbles", "tackles", "foulsCommitted", "duelsWon"],
  Kanat: ["goals", "assists", "keyPasses", "dribbles", "crosses", "shotsOnTarget", "foulsCommitted", "duelsWon"],
  Forvet: ["goals", "assists", "xG", "shotsOnTarget", "headerShots", "keyPasses", "dribbles", "foulsCommitted", "duelsWon"],
};

// Mevkide kullanılmayan istatistikleri boşaltır (ör. kalecinin gol alanı)
function mevkiDisiAlanlariTemizle(veri) {
  const gecerli = ["totalMatches", "starts11", ...(MEVKI_ALANLARI[veri.position] || [])];
  const sonuc = { ...veri };
  for (const alan of Object.keys(ISTATISTIK_ALANLARI)) {
    if (!gecerli.includes(alan)) sonuc[alan] = null;
  }
  return sonuc;
}

// 0 ile 100 arasında olması gereken yüzde alanları
const YUZDE_ALANLARI = ["passAccuracy", "longPassAccuracy", "duelsWon"];

// Ondalıklı olabilen alanlar (yüzdeler ve xG); geri kalanlar tam sayı olmalı
const ONDALIKLI_ALANLAR = ["xG", ...YUZDE_ALANLARI];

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
    veri[alan] = sayi;
  }

  return { veri };
}

// Alanlar arası tutarlılık: oyuncunun son halinde (eski + yeni veri) kontrol edilir.
function tutarlilikHatasi(oyuncu) {
  const { totalMatches, starts11, cleanSheets } = oyuncu;
  const varMi = (x) => x !== undefined && x !== null;

  if (varMi(totalMatches) && varMi(starts11) && starts11 > totalMatches) {
    return "11'de başladığı maç sayısı toplam maç sayısından büyük olamaz.";
  }
  if (varMi(totalMatches) && varMi(cleanSheets) && cleanSheets > totalMatches) {
    return "Gol yemediği maç sayısı toplam maç sayısından büyük olamaz.";
  }
  return null;
}

module.exports = {
  ISTATISTIK_ALANLARI,
  MEVKI_ALANLARI,
  mevkiDisiAlanlariTemizle,
  oyuncuVerisiniHazirla,
  tutarlilikHatasi,
};
