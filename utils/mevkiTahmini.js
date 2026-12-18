// API-Football oyuncuları sadece Kaleci / Defans / Orta Saha / Forvet olarak verir.
// Bu dosya, oyuncunun 90 dakika başı istatistiklerinden detaylı mevkisini tahmin eder:
//
//   Defans    -> Stoper ya da Bek
//   Orta Saha -> Defansif Orta Saha, Orta Saha ya da Ofansif Orta Saha
//   Forvet    -> Kanat ya da Forvet
//
// Yöntem: her kaba mevki grubunda istatistikler 90 dakikaya çevrilir ve z-skoruna
// dönüştürülür (grubun ortalamasına göre kaç standart sapma yukarıda/aşağıda).
// Bunlardan bir "profil skoru" hesaplanır, oyuncular bu skora göre sıralanır ve
// grubun belirli bir oranı detaylı mevkiye atanır. Örneğin defanslarda top süren,
// kilit pas ve asist yapan, pas arası daha az yapan oyuncular Bek olur.
//
// Bu bir tahmindir: admin elle düzenlediği oyuncunun mevkisine dokunulmaz, az
// oynamış oyuncular (MIN_DAKIKA altı) kaba mevkide kalır.

const { KABA_MEVKI } = require("./oyuncuVerisi");

const MIN_DAKIKA = 270; // 3 tam maç; altında istatistikler güvenilir değil

// Kaba mevki grubu -> profil skoru ve atanacak mevkiler.
// skor yüksekse "yuksek" mevkisi, düşükse "dusuk" mevkisi; aradakiler "orta".
// oranlar: grubun ne kadarı yüksek / düşük uca atanır.
const KURALLAR = {
  Defans: {
    // Kenar oyuncusu: top sürer, kilit pas ve asist yapar; stoper pas arası ve ikili mücadele kazanır
    skor: { dribbles: 1, keyPasses: 1, assists: 1, interceptions: -1, duelsWon: -0.5 },
    yuksek: { mevki: "Bek", oran: 0.45 },
    dusuk: { mevki: "Stoper", oran: 0.55 },
  },
  "Orta Saha": {
    // Hücum ağırlıklı: kilit pas, şut, çalım, gol, asist; savunma ağırlıklı: top çalma, pas arası
    skor: { keyPasses: 1, shotsOnTarget: 1, dribbles: 1, goals: 1, assists: 1, tackles: -1.25, interceptions: -1.25 },
    yuksek: { mevki: "Ofansif Orta Saha", oran: 0.35 },
    orta: { mevki: "Orta Saha" },
    dusuk: { mevki: "Defansif Orta Saha", oran: 0.3 },
  },
  Forvet: {
    // Kanat: çalım, kilit pas, asist; santrfor: isabetli şut ve gol
    skor: { dribbles: 1, keyPasses: 1, assists: 1, shotsOnTarget: -1, goals: -1 },
    yuksek: { mevki: "Kanat", oran: 0.5 },
    dusuk: { mevki: "Forvet", oran: 0.5 },
  },
};

// Yüzdeler 90 dakikaya çevrilmez
const YUZDELER = ["duelsWon", "passAccuracy", "shotAccuracy"];

function doksanDakika(oyuncu, alan) {
  const x = oyuncu[alan];
  if (x === undefined || x === null) return null;
  if (YUZDELER.includes(alan)) return Number(x);
  return (Number(x) / Number(oyuncu.minutes)) * 90;
}

// Oyuncunun kaba mevkisi: kayıtlıysa apiMevki, değilse mevcut mevkiden
function kabaMevki(oyuncu) {
  return oyuncu.apiMevki || KABA_MEVKI[oyuncu.position] || null;
}

// Gruptaki her oyuncunun profil skoru (z-skorlarının ağırlıklı toplamı)
function profilSkorlari(grup, agirliklar) {
  const skorlar = grup.map(() => 0);
  for (const [alan, agirlik] of Object.entries(agirliklar)) {
    const degerler = grup.map((o) => doksanDakika(o, alan));
    const dolu = degerler.filter((x) => x !== null);
    if (dolu.length < 2) continue;
    const ort = dolu.reduce((a, b) => a + b, 0) / dolu.length;
    const sapma = Math.sqrt(dolu.reduce((a, b) => a + (b - ort) ** 2, 0) / dolu.length);
    if (!sapma) continue;
    // Verisi olmayan oyuncu bu istatistikte ortalama kabul edilir (z = 0)
    degerler.forEach((x, i) => {
      if (x !== null) skorlar[i] += agirlik * ((x - ort) / sapma);
    });
  }
  return skorlar;
}

// Oyuncu listesi -> her biri için { _id, eski, yeni, apiMevki } kararı.
// Elle düzenlenmiş oyuncular ve kaleciler listeye girmez.
function mevkileriTahminEt(oyuncular) {
  const kararlar = [];
  for (const [kaba, kural] of Object.entries(KURALLAR)) {
    const hepsi = oyuncular.filter((o) => !o.elleDuzenlendi && kabaMevki(o) === kaba);
    const yeterli = hepsi.filter((o) => Number(o.minutes) >= MIN_DAKIKA);
    const az = hepsi.filter((o) => !(Number(o.minutes) >= MIN_DAKIKA));

    // Az oynayanlar kaba mevkide kalır
    for (const o of az) kararlar.push({ _id: o._id, eski: o.position, yeni: kaba, apiMevki: kaba, tahmin: false });

    const skorlar = profilSkorlari(yeterli, kural.skor);
    const sirali = yeterli
      .map((o, i) => ({ o, skor: skorlar[i] }))
      .sort((a, b) => b.skor - a.skor);

    const yuksekAdet = Math.round(sirali.length * kural.yuksek.oran);
    const dusukAdet = kural.orta
      ? Math.round(sirali.length * kural.dusuk.oran)
      : sirali.length - yuksekAdet;

    sirali.forEach(({ o }, sira) => {
      let yeni;
      if (sira < yuksekAdet) yeni = kural.yuksek.mevki;
      else if (sira >= sirali.length - dusukAdet) yeni = kural.dusuk.mevki;
      else yeni = kural.orta.mevki;
      kararlar.push({ _id: o._id, eski: o.position, yeni, apiMevki: kaba, tahmin: true });
    });
  }
  return kararlar;
}

// Veritabanındaki oyunculara tahmini uygular. players koleksiyonunu (MongoDB
// native) alır; uygula=false ise sadece kararları döndürür.
async function mevkileriGuncelle(koleksiyon, { uygula = false } = {}) {
  const oyuncular = await koleksiyon
    .find(
      { position: { $ne: "Kaleci" } },
      {
        projection: {
          name: 1, position: 1, apiMevki: 1, elleDuzenlendi: 1, minutes: 1,
          dribbles: 1, keyPasses: 1, assists: 1, interceptions: 1, duelsWon: 1,
          shotsOnTarget: 1, goals: 1, tackles: 1,
        },
      },
    )
    .toArray();
  const kararlar = mevkileriTahminEt(oyuncular);

  if (uygula && kararlar.length) {
    await koleksiyon.bulkWrite(
      kararlar.map((k) => ({
        updateOne: {
          filter: { _id: k._id },
          update: { $set: { position: k.yeni, apiMevki: k.apiMevki, mevkiTahmini: k.tahmin } },
        },
      })),
    );
  }
  return { kararlar, oyuncular };
}

module.exports = { mevkileriTahminEt, mevkileriGuncelle, MIN_DAKIKA, KURALLAR };
