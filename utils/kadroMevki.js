// Maç kadrolarından (API-Football /fixtures/lineups) oyuncuların gerçek mevkisini çıkarır.
// Ağ isteği yapmaz; örnek kadrolarla test edilebilir.
//
// API ilk 11'deki her oyuncu için sahadaki yerini "satır:sütun" (grid) olarak verir:
// 1. satır kaleci, 2. satır defans hattı, son satır en öndeki hat. Sütunlar hattın
// bir ucundan diğerine sıralıdır; uçtakiler kenar oyuncusudur.
//
// Kurallar:
//   Kaleci satırı                -> Kaleci
//   Defans hattı 4-5 kişi        -> uçlar Bek, ortadakiler Stoper
//   Defans hattı 3 kişi          -> hepsi Stoper (kenarı ilk orta saha hattının uçları tutar: Bek)
//   En öndeki hat                -> 3+ kişiyse uçlar Kanat, ortadakiler Forvet; 1-2 kişiyse Forvet
//   Orta saha hatları (aradakiler):
//     4+ kişilik hat             -> uçlar Kanat (3'lü defansta Bek), ortadakiler Orta Saha
//     tek hat, 1-3 kişi          -> Orta Saha
//     birden fazla hat varsa     -> en geri hat 1-2 kişiyse Defansif Orta Saha,
//                                   en ileri hat Ofansif Orta Saha (3+ kişiyse uçları Kanat),
//                                   aradakiler Orta Saha

function hatlaraAyir(ilk11) {
  const hatlar = new Map();
  for (const kayit of ilk11 || []) {
    const p = kayit.player || kayit;
    if (!p || !p.grid) continue;
    const [satir, sutun] = String(p.grid).split(":").map(Number);
    if (!satir || !sutun) continue;
    if (!hatlar.has(satir)) hatlar.set(satir, []);
    hatlar.get(satir).push({ apiId: p.id, sutun });
  }
  return [...hatlar.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, oyuncular]) => oyuncular.sort((a, b) => a.sutun - b.sutun));
}

const ucta = (hat, i) => i === 0 || i === hat.length - 1;

// Tek bir takımın kadrosu -> [{ apiId, mevki }]
function kadrodanMevkiler(ilk11) {
  const hatlar = hatlaraAyir(ilk11);
  if (hatlar.length < 3) return []; // konum verisi eksik
  const sonuc = [];
  const ata = (oyuncu, mevki) => sonuc.push({ apiId: oyuncu.apiId, mevki });

  const [kaleciHatti, defans, ...gerisi] = hatlar;
  const forvetHatti = gerisi.pop();
  const ortaHatlar = gerisi;
  const ucluDefans = defans.length <= 3;

  kaleciHatti.forEach((o) => ata(o, "Kaleci"));
  defans.forEach((o, i) => ata(o, !ucluDefans && ucta(defans, i) ? "Bek" : "Stoper"));

  ortaHatlar.forEach((hat, h) => {
    const enGeri = h === 0;
    const enIleri = h === ortaHatlar.length - 1;
    hat.forEach((o, i) => {
      const kenar = hat.length >= 3 && ucta(hat, i);
      let mevki;
      if (hat.length >= 4 && kenar) {
        // 3'lü defansta en geri orta saha hattının uçları kanat bekidir
        mevki = ucluDefans && enGeri ? "Bek" : "Kanat";
      } else if (ortaHatlar.length === 1) {
        mevki = "Orta Saha";
      } else if (enGeri && hat.length <= 2) {
        mevki = "Defansif Orta Saha";
      } else if (enIleri) {
        mevki = kenar ? "Kanat" : "Ofansif Orta Saha";
      } else {
        mevki = "Orta Saha";
      }
      ata(o, mevki);
    });
  });

  forvetHatti.forEach((o, i) =>
    ata(o, forvetHatti.length >= 3 && ucta(forvetHatti, i) ? "Kanat" : "Forvet"),
  );
  return sonuc;
}

// /fixtures/lineups cevabı (iki takım) -> [{ apiId, mevki }]
function mactanMevkiler(cevap) {
  return ((cevap && cevap.response) || []).flatMap((takim) => kadrodanMevkiler(takim.startXI));
}

// { Bek: 12, Stoper: 3 } ya da Map -> en sık mevki (eşitlikte alfabetik ilk)
function enCokMevki(sayilar) {
  if (!sayilar) return null;
  const girdiler = sayilar instanceof Map ? [...sayilar.entries()] : Object.entries(sayilar);
  const sirali = girdiler
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "tr"));
  return sirali.length ? sirali[0][0] : null;
}

// Maç başına [{ apiId, mevki }] listeleri -> apiId -> { mevki: maç sayısı }
function mevkiSayilariniTopla(maclar) {
  const toplam = new Map();
  for (const liste of maclar) {
    for (const { apiId, mevki } of liste) {
      if (!toplam.has(apiId)) toplam.set(apiId, {});
      const s = toplam.get(apiId);
      s[mevki] = (s[mevki] || 0) + 1;
    }
  }
  return toplam;
}

module.exports = { kadrodanMevkiler, mactanMevkiler, enCokMevki, mevkiSayilariniTopla };
