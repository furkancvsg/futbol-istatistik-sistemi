// API-Football'dan Süper Lig puan tablosunu ve oyuncu istatistiklerini çekip
// veritabanına yazar. Tekrar çalıştırılınca kayıtları günceller, çoğaltmaz.
//
// Kullanım:
//   npm run veri-cek                       -> puan tablosu + tüm oyuncular
//   npm run veri-cek -- --sadece-tablo     -> sadece puan tablosu (1-2 istek)
//   npm run veri-cek -- --sezon 2025       -> belirli bir sezon
//   npm run veri-cek -- --takimdan 12      -> oyunculara 12. takımdan devam et
//   npm run veri-cek -- --ara icardi       -> tek bir oyuncuyu isimle ara ve kaydet
//                                             (ücretsiz planın 3 sayfa sınırına takılan oyuncular için)
//
// Ücretsiz plan sadece 2022-2024 sezonlarını ve en fazla 3 sayfayı verir; bu yüzden
// oyuncular lig yerine takım takım çekilir (takım başına 1-2 istek).
//
// Gerekli: .env içinde API_FOOTBALL_KEY. Ücretsiz plan günde 100 istek ve
// dakikada 10 istek verir; bu yüzden istekler arasında beklenir.
require("dotenv").config();
const mongoose = require("mongoose");
const Team = require("../models/Teams");
const Player = require("../models/Player");
const User = require("../models/User");
const { isSameTeam } = require("../utils/takim");
const {
  oyuncuVerisiniHazirla,
  tutarlilikHatasi,
  mevkiDisiAlanlariTemizle,
} = require("../utils/oyuncuVerisi");
const { mevkileriGuncelle } = require("../utils/mevkiTahmini");
const {
  superLigiBul,
  puanTablosunuCevir,
  oyuncuyuCevir,
  oyuncuKarari,
} = require("../utils/apiFootball");

const API_ADRESI = "https://v3.football.api-sports.io";
const ISTEKLER_ARASI_MS = 6500; // dakikada 10 istek sınırının altında kalmak için
const MIN_KALAN_ISTEK = 2; // günlük hak bu sayıya düşünce dur
const UCRETSIZ_MAKS_SAYFA = 3; // ücretsiz plan page parametresine en fazla 3 izin veriyor

const argumanlar = process.argv.slice(2);
const arguman = (ad) => {
  const i = argumanlar.indexOf(ad);
  return i === -1 ? undefined : argumanlar[i + 1];
};
const sadeceTablo = argumanlar.includes("--sadece-tablo");
const baslangicTakimi = Number(arguman("--takimdan")) || 1;
const aranan = (arguman("--ara") || "").trim();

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

// Takımın adını Türkçe yazılışa çevirir ("Besiktas" -> "Beşiktaş"). Oyuncular
// takıma kimlikle bağlı olduğu için etkilenmez; takım adminlerinin sorumlu
// olduğu takım adı birlikte güncellenir.
async function takimiYenidenAdlandir(takim, yeniAd, mevcutlar) {
  if (mevcutlar.some((t) => t !== takim && t.name === yeniAd)) {
    console.warn(`  "${takim.name}" yeniden adlandırılamadı: "${yeniAd}" adında başka bir takım var.`);
    return;
  }
  const eskiAd = takim.name;
  // Önce takım kaydedilir; başarısız olursa adminler eski adda kalır
  takim.name = yeniAd;
  await takim.save();
  await User.updateMany({ responsibleTeam: eskiAd }, { $set: { responsibleTeam: yeniAd } });
  console.log(`  ${eskiAd} -> ${yeniAd}`);
}

// Bir oyuncunun neden kaydedilmeyeceğini söyler (sorun yoksa null)
function atlamaSebebi(kayit, ligId, takimlar) {
  const ligdekiler = (kayit.statistics || []).filter((s) => s.league && s.league.id === ligId);
  if (ligdekiler.length === 0) return "bu lig için istatistiği yok.";
  const cevrilen = oyuncuyuCevir(kayit, ligId);
  if (!cevrilen) {
    return "API'ye göre bu ligde hiç maça çıkmamış ya da mevkisi tanınmıyor.";
  }
  if (!takimlar.get(cevrilen.apiTeamId)) {
    return `takımı (API kimliği ${cevrilen.apiTeamId}) bizim puan tablomuzda yok.`;
  }
  return null;
}

// İsimle tek oyuncu arar (1 istek). Takımlar daha önce çekilmiş olmalı.
async function oyuncuAra(ligId, sezon, isim) {
  if (isim.length < 4) throw new Error("--ara için en az 4 harf yazın (API kuralı).");

  const takimlar = await Team.find({ apiId: { $exists: true } });
  if (takimlar.length === 0) {
    throw new Error("Önce puan tablosunu çekin: npm run veri-cek -- --sezon " + sezon + " --sadece-tablo");
  }
  const takimHaritasi = new Map(takimlar.map((t) => [t.apiId, t]));

  const veri = await istek("/players", { league: ligId, season: sezon, search: isim });
  const bulunanlar = veri.response || [];
  if (bulunanlar.length === 0) {
    console.log(`"${isim}" için ${sezon} sezonunda oyuncu bulunamadı.`);
    return;
  }

  const mevcutlar = await Player.find();
  const sayac = { yeni: 0, guncellenen: 0, korunan: 0, atlanan: 0 };
  for (const kayit of bulunanlar) {
    console.log(`  Bulundu: ${kayit.player.name} (API kimliği ${kayit.player.id})`);
    // Teşhis için API'nin bu oyuncu hakkında söylediklerini yaz
    for (const s of kayit.statistics || []) {
      const g = s.games || {};
      console.log(
        `    lig ${s.league && s.league.id}, takım ${s.team && s.team.name} (${s.team && s.team.id}), ` +
          `maç ${g.appearences}, ilk 11 ${g.lineups}, mevki ${g.position}`,
      );
    }
    const sebep = atlamaSebebi(kayit, ligId, takimHaritasi);
    if (sebep) console.log(`    Kaydedilmedi: ${sebep}`);
    await oyuncuyuYaz(kayit, ligId, takimHaritasi, mevcutlar, sayac);
  }
  console.log(
    `Oyuncular: ${sayac.yeni} yeni, ${sayac.guncellenen} güncellendi, ${sayac.korunan} korundu, ${sayac.atlanan} atlandı.`,
  );
}

// Puan tablosunu yazar; API takım kimliği -> bizdeki takım kaydı eşlemesini döndürür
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
  const takimHaritasi = new Map();
  let eklenen = 0;
  let guncellenen = 0;

  for (const satir of satirlar) {
    const { apiId, name, apiAdi, ...skor } = satir;
    let takim =
      mevcutlar.find((t) => t.apiId === apiId) ||
      mevcutlar.find((t) => isSameTeam(t.name, name) || isSameTeam(t.name, apiAdi));

    if (takim) {
      if (takim.name !== name) await takimiYenidenAdlandir(takim, name, mevcutlar);
      Object.assign(takim, skor, { apiId });
      await takim.save();
      guncellenen++;
    } else {
      takim = await Team.create({ name, apiId, ...skor });
      mevcutlar.push(takim);
      eklenen++;
    }
    takimHaritasi.set(apiId, takim);
  }

  console.log(
    `Puan tablosu: ${satirlar.length} takım (${eklenen} yeni, ${guncellenen} güncellendi).`,
  );
  return takimHaritasi;
}

async function oyunculariYaz(ligId, sezon, takimHaritasi) {
  const mevcutlar = await Player.find();
  const islenenler = new Set(); // Transfer olan oyuncu iki takımda da çıkabilir
  const sayac = { yeni: 0, guncellenen: 0, korunan: 0, atlanan: 0 };
  const takimlar = [...takimHaritasi.entries()].map(([apiId, t]) => [apiId, t.name]);
  let sira = baslangicTakimi;

  try {
    for (; sira <= takimlar.length; sira++) {
      const [apiTakimId, takimAdi] = takimlar[sira - 1];
      let sayfa = 1;
      let toplamSayfa = 1;

      while (sayfa <= Math.min(toplamSayfa, UCRETSIZ_MAKS_SAYFA)) {
        const veri = await istek("/players", {
          league: ligId,
          season: sezon,
          team: apiTakimId,
          page: sayfa,
        });
        toplamSayfa = (veri.paging && veri.paging.total) || sayfa;

        for (const kayit of veri.response || []) {
          if (islenenler.has(kayit.player.id)) continue;
          islenenler.add(kayit.player.id);
          await oyuncuyuYaz(kayit, ligId, takimHaritasi, mevcutlar, sayac);
        }
        sayfa++;
      }

      if (toplamSayfa > UCRETSIZ_MAKS_SAYFA) {
        console.warn(`  ${takimAdi}: kadro ${toplamSayfa} sayfa, ücretsiz planda ilk ${UCRETSIZ_MAKS_SAYFA} sayfa alındı.`);
      }
      console.log(
        `  ${sira}/${takimlar.length} ${takimAdi} işlendi (kalan günlük istek: ${kalanIstek ?? "?"})`,
      );
    }
  } catch (err) {
    if (!(err instanceof GunlukSinirHatasi)) throw err;
    console.warn(
      `\nGünlük istek hakkı bitti. Yarın kaldığın yerden devam etmek için:\n  npm run veri-cek -- --sezon ${sezon} --takimdan ${sira}`,
    );
  }

  console.log(
    `Oyuncular: ${sayac.yeni} yeni, ${sayac.guncellenen} güncellendi, ${sayac.korunan} elle düzenlendiği için korundu, ${sayac.atlanan} atlandı.`,
  );

  // Güncel istatistiklere göre detaylı mevkiler (Bek, Kanat, ...) yeniden tahmin edilir
  const { kararlar } = await mevkileriGuncelle(mongoose.connection.db.collection("players"), {
    uygula: true,
  });
  console.log(`Detaylı mevki tahmini: ${kararlar.filter((k) => k.tahmin).length} oyuncu.`);
}

async function oyuncuyuYaz(apiKaydi, ligId, takimHaritasi, mevcutlar, sayac) {
  const cevrilen = oyuncuyuCevir(apiKaydi, ligId);
  const takim = cevrilen && takimHaritasi.get(cevrilen.apiTeamId);
  if (!cevrilen || !takim) {
    sayac.atlanan++;
    return;
  }

  const { apiId, apiTeamId, ...ham } = cevrilen;
  const { veri, hata } = oyuncuVerisiniHazirla(ham);
  const sorun = hata || tutarlilikHatasi(veri);
  if (sorun) {
    console.warn(`  Atlandı: ${ham.name} (${takim.name}) - ${sorun}`);
    sayac.atlanan++;
    return;
  }
  // Oyuncu takımına kimlikle bağlanır. API'nin kaba mevkisi apiMevki'de saklanır.
  const oyuncu = {
    ...mevkiDisiAlanlariTemizle(veri),
    teamId: takim._id,
    apiMevki: veri.position,
  };

  const { islem, kayit } = oyuncuKarari(mevcutlar, oyuncu, apiId, isSameTeam);
  if (islem === "koru") {
    sayac.korunan++;
  } else if (islem === "guncelle") {
    // Daha önce detaylı mevkiye ayrılmış oyuncunun mevkisi, API'nin kaba mevkisi
    // değişmediyse korunur (sonradan tahmin yeniden yapılır).
    if (kayit.mevkiTahmini && kayit.apiMevki === oyuncu.apiMevki) {
      oyuncu.position = kayit.position;
    }
    Object.assign(kayit, oyuncu);
    await kayit.save();
    sayac.guncellenen++;
  } else {
    mevcutlar.push(await Player.create({ ...oyuncu, apiId }));
    sayac.yeni++;
  }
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

    // Takıma isimle bağlı eski oyuncular varken veri çekilirse elle eklenen
    // oyuncular tanınmaz ve çoğalır: önce taşıma komutu çalıştırılmalı.
    const baglanmamis = await mongoose.connection.db
      .collection("players")
      .countDocuments({ teamId: { $exists: false } });
    if (baglanmamis > 0) {
      throw new Error(
        `${baglanmamis} oyuncu takımına kimlikle bağlı değil. Önce şunu çalıştırın: npm run takim-bagla -- --evet`,
      );
    }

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

    if (aranan) return await oyuncuAra(ligId, sezon, aranan);

    const takimHaritasi = await puanTablosunuYaz(ligId, sezon);
    if (!sadeceTablo) await oyunculariYaz(ligId, sezon, takimHaritasi);
  } catch (err) {
    console.error("\nVeri çekilemedi:", err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
