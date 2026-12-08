// API-Football'dan Süper Lig puan tablosunu ve oyuncu istatistiklerini çekip
// veritabanına yazar. Tekrar çalıştırılınca kayıtları günceller, çoğaltmaz.
//
// Kullanım:
//   npm run veri-cek                       -> puan tablosu + tüm oyuncular
//   npm run veri-cek -- --sadece-tablo     -> sadece puan tablosu (1-2 istek)
//   npm run veri-cek -- --sezon 2025       -> belirli bir sezon
//   npm run veri-cek -- --sayfa 12         -> oyuncuları 12. sayfadan devam ettir
//
// Gerekli: .env içinde API_FOOTBALL_KEY. Ücretsiz plan günde 100 istek ve
// dakikada 10 istek verir; bu yüzden istekler arasında beklenir.
require("dotenv").config();
const mongoose = require("mongoose");
const Team = require("../models/Teams");
const Player = require("../models/Player");
const { isSameTeam } = require("../utils/takim");
const {
  oyuncuVerisiniHazirla,
  tutarlilikHatasi,
} = require("../utils/oyuncuVerisi");
const {
  superLigiBul,
  puanTablosunuCevir,
  oyuncuyuCevir,
} = require("../utils/apiFootball");

const API_ADRESI = "https://v3.football.api-sports.io";
const ISTEKLER_ARASI_MS = 6500; // dakikada 10 istek sınırının altında kalmak için
const MIN_KALAN_ISTEK = 2; // günlük hak bu sayıya düşünce dur

const argumanlar = process.argv.slice(2);
const arguman = (ad) => {
  const i = argumanlar.indexOf(ad);
  return i === -1 ? undefined : argumanlar[i + 1];
};
const sadeceTablo = argumanlar.includes("--sadece-tablo");
const baslangicSayfasi = Number(arguman("--sayfa")) || 1;

const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
let sonIstekZamani = 0;
let kalanIstek = null;

async function istek(yol, parametreler = {}) {
  if (kalanIstek !== null && kalanIstek <= MIN_KALAN_ISTEK) {
    throw new GunlukSinirHatasi();
  }
  const fark = Date.now() - sonIstekZamani;
  if (fark < ISTEKLER_ARASI_MS) await bekle(ISTEKLER_ARASI_MS - fark);
  sonIstekZamani = Date.now();

  const url = new URL(API_ADRESI + yol);
  for (const [k, v] of Object.entries(parametreler)) url.searchParams.set(k, v);

  const cevap = await fetch(url, {
    headers: { "x-apisports-key": process.env.API_FOOTBALL_KEY },
  });
  const kalan = cevap.headers.get("x-ratelimit-requests-remaining");
  if (kalan !== null) kalanIstek = Number(kalan);

  if (!cevap.ok) throw new Error(`API ${cevap.status} döndü: ${yol}`);
  const veri = await cevap.json();

  // API hataları 200 ile ve "errors" alanında döner
  const hatalar = veri.errors;
  const hataVar = Array.isArray(hatalar)
    ? hatalar.length > 0
    : hatalar && Object.keys(hatalar).length > 0;
  if (hataVar) {
    throw new Error(`API hatası (${yol}): ${JSON.stringify(hatalar)}`);
  }
  return veri;
}

class GunlukSinirHatasi extends Error {
  constructor() {
    super("Günlük istek hakkı bitti.");
  }
}

// Puan tablosunu yazar; API takım kimliği -> bizdeki takım adı eşlemesini döndürür
async function puanTablosunuYaz(ligId, sezon) {
  const satirlar = puanTablosunuCevir(
    await istek("/standings", { league: ligId, season: sezon }),
  );
  if (satirlar.length === 0) {
    throw new Error(
      `${sezon} sezonu için puan tablosu boş geldi. Ücretsiz plan bu sezonu kapsamıyor olabilir; --sezon ile başka bir sezon deneyin.`,
    );
  }

  const mevcutlar = await Team.find();
  const takimAdlari = new Map();
  let eklenen = 0;
  let guncellenen = 0;

  for (const satir of satirlar) {
    const { apiId, name, ...skor } = satir;
    let takim =
      mevcutlar.find((t) => t.apiId === apiId) ||
      mevcutlar.find((t) => isSameTeam(t.name, name));

    if (takim) {
      Object.assign(takim, skor, { apiId }); // Elle girilmiş takımın adı korunur
      await takim.save();
      guncellenen++;
    } else {
      takim = await Team.create({ name, apiId, ...skor });
      eklenen++;
    }
    takimAdlari.set(apiId, takim.name);
  }

  console.log(
    `Puan tablosu: ${satirlar.length} takım (${eklenen} yeni, ${guncellenen} güncellendi).`,
  );
  return takimAdlari;
}

async function oyunculariYaz(ligId, sezon, takimAdlari) {
  const mevcutlar = await Player.find();
  const sayac = { yeni: 0, guncellenen: 0, atlanan: 0 };
  let sayfa = baslangicSayfasi;
  let toplamSayfa = sayfa;

  try {
    while (sayfa <= toplamSayfa) {
      const veri = await istek("/players", {
        league: ligId,
        season: sezon,
        page: sayfa,
      });
      toplamSayfa = (veri.paging && veri.paging.total) || sayfa;

      for (const kayit of veri.response || []) {
        const cevrilen = oyuncuyuCevir(kayit, ligId);
        const takimAdi = cevrilen && takimAdlari.get(cevrilen.apiTeamId);
        if (!cevrilen || !takimAdi) {
          sayac.atlanan++;
          continue;
        }

        const { apiId, apiTeamId, ...ham } = cevrilen;
        const { veri: oyuncu, hata } = oyuncuVerisiniHazirla({
          ...ham,
          team: takimAdi,
        });
        const sorun = hata || tutarlilikHatasi(oyuncu);
        if (sorun) {
          console.warn(`  Atlandı: ${ham.name} (${takimAdi}) - ${sorun}`);
          sayac.atlanan++;
          continue;
        }

        // Önce API kimliğiyle, yoksa aynı takımdaki aynı isimle (elle eklenmiş) eşleştir
        const kayitli =
          mevcutlar.find((p) => p.apiId === apiId) ||
          mevcutlar.find(
            (p) =>
              !p.apiId &&
              isSameTeam(p.name, oyuncu.name) &&
              isSameTeam(p.team, oyuncu.team),
          );

        if (kayitli) {
          Object.assign(kayitli, oyuncu, { apiId });
          await kayitli.save();
          sayac.guncellenen++;
        } else {
          mevcutlar.push(await Player.create({ ...oyuncu, apiId }));
          sayac.yeni++;
        }
      }

      console.log(
        `  Sayfa ${sayfa}/${toplamSayfa} işlendi (kalan günlük istek: ${kalanIstek ?? "?"})`,
      );
      sayfa++;
    }
  } catch (err) {
    if (!(err instanceof GunlukSinirHatasi)) throw err;
    console.warn(
      `\nGünlük istek hakkı bitti. Yarın kaldığın yerden devam etmek için:\n  npm run veri-cek -- --sezon ${sezon} --sayfa ${sayfa}`,
    );
  }

  console.log(
    `Oyuncular: ${sayac.yeni} yeni, ${sayac.guncellenen} güncellendi, ${sayac.atlanan} atlandı.`,
  );
}

(async () => {
  if (!process.env.API_FOOTBALL_KEY) {
    console.error(".env dosyasında API_FOOTBALL_KEY yok.");
    process.exitCode = 1;
    return;
  }

  try {
    await mongoose.connect(
      process.env.MONGO_URI || "mongodb://127.0.0.1:27017/futbol_kariyer_yeni_db",
    );

    let ligId = Number(process.env.LIG_ID) || null;
    let sezon = Number(arguman("--sezon")) || null;
    if (!ligId || !sezon) {
      const lig = superLigiBul(
        await istek("/leagues", { country: "Turkey", type: "league" }),
      );
      if (!lig) throw new Error("Süper Lig, API'nin lig listesinde bulunamadı.");
      ligId = ligId || lig.ligId;
      sezon = sezon || lig.sezon;
      console.log(`${lig.ligAdi} (lig ${ligId}), sezon ${sezon}`);
    }

    const takimAdlari = await puanTablosunuYaz(ligId, sezon);
    if (!sadeceTablo) await oyunculariYaz(ligId, sezon, takimAdlari);
  } catch (err) {
    console.error("\nVeri çekilemedi:", err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
