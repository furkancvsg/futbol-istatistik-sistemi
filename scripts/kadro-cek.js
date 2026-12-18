// Maç kadrolarından (ilk 11'deki saha konumu) her oyuncunun gerçek mevkisini bulur:
// Stoper, Bek, Defansif / Ofansif Orta Saha, Kanat, Forvet... Oyuncunun en sık
// oynadığı yer mevkisi olur. Kurallar: utils/kadroMevki.js
//
// Her maç 1 istek. Sezon ~342 maç, ücretsiz plan günde 100 istek: komut her gün
// kaldığı yerden devam eder (en yeni maçtan geriye doğru). Çekilen kadrolar
// veri/kadrolar-<sezon>.json dosyasında saklanır; bu yüzden başka bir veritabanına
// (ör. Atlas) uygulamak istek harcamaz.
//
// Kullanım:
//   npm run kadro-cek -- --sezon 2024                  -> çek + veritabanına uygula
//   npm run kadro-cek -- --sezon 2024 --sadece-uygula  -> istek yok, dosyadakini uygula
//   npm run kadro-cek -- --sezon 2024 --en-fazla 20    -> bu çalıştırmada en fazla 20 maç
//
// Admin'in elle düzenlediği oyuncunun mevkisine dokunulmaz. Hiç ilk 11'de
// başlamamış oyuncu API'nin mevkisinde (Defans / Orta Saha / Forvet) kalır.
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const { mactanMevkiler, mevkiSayilariniTopla, enCokMevki } = require("../utils/kadroMevki");

const API_ADRESI = "https://v3.football.api-sports.io";
const LIG_ID = Number(process.env.LIG_ID) || 203; // Süper Lig
const ISTEKLER_ARASI_MS = 6500; // dakikada 10 istek sınırı
const MIN_KALAN_ISTEK = 2;

const argumanlar = process.argv.slice(2);
const arguman = (ad) => {
  const i = argumanlar.indexOf(ad);
  return i === -1 ? undefined : argumanlar[i + 1];
};
const sezon = Number(arguman("--sezon")) || 2024;
const sadeceUygula = argumanlar.includes("--sadece-uygula");
const enFazla = Number(arguman("--en-fazla")) || Infinity;

const dosya = path.join(__dirname, "..", "veri", `kadrolar-${sezon}.json`);
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));

function onbellekOku() {
  try {
    return JSON.parse(fs.readFileSync(dosya, "utf8"));
  } catch {
    return { sezon, maclar: [], kadrolar: {} };
  }
}

function onbellekYaz(veri) {
  fs.mkdirSync(path.dirname(dosya), { recursive: true });
  fs.writeFileSync(dosya, JSON.stringify(veri));
}

let sonIstek = 0;
let kalanIstek = null;
async function istek(yol, parametreler) {
  const fark = Date.now() - sonIstek;
  if (fark < ISTEKLER_ARASI_MS) await bekle(ISTEKLER_ARASI_MS - fark);
  sonIstek = Date.now();
  const url = new URL(API_ADRESI + yol);
  for (const [k, v] of Object.entries(parametreler)) url.searchParams.set(k, v);
  const cevap = await fetch(url, { headers: { "x-apisports-key": process.env.API_FOOTBALL_KEY } });
  const kalan = cevap.headers.get("x-ratelimit-requests-remaining");
  if (kalan !== null) kalanIstek = Number(kalan);
  if (!cevap.ok) throw new Error(`API ${cevap.status} döndü: ${yol}`);
  const veri = await cevap.json();
  const hatalar = veri.errors;
  if (hatalar && (Array.isArray(hatalar) ? hatalar.length : Object.keys(hatalar).length)) {
    throw new Error(`API hatası: ${JSON.stringify(hatalar)}`);
  }
  return veri;
}

async function kadrolariCek(onbellek) {
  if (!process.env.API_FOOTBALL_KEY) throw new Error(".env dosyasında API_FOOTBALL_KEY yok.");

  if (onbellek.maclar.length === 0) {
    console.log(`${sezon} sezonunun maç listesi alınıyor (1 istek)...`);
    const liste = (await istek("/fixtures", { league: LIG_ID, season: sezon })).response || [];
    onbellek.maclar = liste
      .filter((m) => m.fixture && m.fixture.status && m.fixture.status.short === "FT")
      .sort((a, b) => b.fixture.timestamp - a.fixture.timestamp) // en yeni önce
      .map((m) => m.fixture.id);
    onbellekYaz(onbellek);
  }

  const kalanlar = onbellek.maclar.filter((id) => !(id in onbellek.kadrolar));
  console.log(`Kadrosu çekilmemiş maç: ${kalanlar.length} / ${onbellek.maclar.length}`);

  let cekilen = 0;
  for (const id of kalanlar) {
    if (cekilen >= enFazla) break;
    if (kalanIstek !== null && kalanIstek <= MIN_KALAN_ISTEK) {
      console.log("Günlük istek hakkı bitti; yarın aynı komutla kaldığı yerden devam eder.");
      break;
    }
    const mevkiler = mactanMevkiler(await istek("/fixtures/lineups", { fixture: id }));
    onbellek.kadrolar[id] = mevkiler.map(({ apiId, mevki }) => [apiId, mevki]);
    onbellekYaz(onbellek); // her maçtan sonra kaydet: yarıda kesilirse emek kaybolmaz
    cekilen++;
    if (cekilen % 10 === 0) {
      console.log(`  ${cekilen} maç çekildi (kalan günlük istek: ${kalanIstek ?? "?"})`);
    }
  }
  console.log(`Bu çalıştırmada ${cekilen} maç çekildi.`);
}

async function veritabaninaUygula(onbellek) {
  const toplam = mevkiSayilariniTopla(
    Object.values(onbellek.kadrolar).map((liste) =>
      liste.map(([apiId, mevki]) => ({ apiId, mevki })),
    ),
  );

  await mongoose.connect(
    process.env.MONGO_URI || "mongodb://127.0.0.1:27017/futbol_kariyer_yeni_db",
  );
  console.log(`\nVeritabanı: ${mongoose.connection.name}`);
  const oyuncular = mongoose.connection.db.collection("players");
  const apiOyunculari = await oyuncular
    .find({ apiId: { $exists: true } }, { projection: { apiId: 1, position: 1, elleDuzenlendi: 1 } })
    .toArray();

  const islemler = [];
  const sayac = { degisen: 0, ayni: 0, elle: 0, kadrosuz: 0 };
  for (const o of apiOyunculari) {
    const sayilar = toplam.get(o.apiId);
    if (!sayilar) {
      sayac.kadrosuz++;
      continue;
    }
    const guncelleme = { mevkiSayilari: sayilar };
    if (o.elleDuzenlendi) {
      sayac.elle++; // sayıları bilgi olarak saklanır, mevkisine dokunulmaz
    } else {
      const mevki = enCokMevki(sayilar);
      guncelleme.position = mevki;
      if (mevki !== o.position) sayac.degisen++;
      else sayac.ayni++;
    }
    islemler.push({ updateOne: { filter: { _id: o._id }, update: { $set: guncelleme } } });
  }
  if (islemler.length) await oyuncular.bulkWrite(islemler);

  const islenen = Object.keys(onbellek.kadrolar).length;
  console.log(`Kullanılan maç: ${islenen} / ${onbellek.maclar.length || "?"}`);
  console.log(`  Mevkisi güncellenen: ${sayac.degisen} (zaten doğru: ${sayac.ayni})`);
  console.log(`  Elle düzenlendiği için dokunulmayan: ${sayac.elle}`);
  console.log(`  Bu maçlarda ilk 11'de başlamamış (API mevkisinde kaldı): ${sayac.kadrosuz}`);
}

(async () => {
  const onbellek = onbellekOku();
  try {
    if (!sadeceUygula) await kadrolariCek(onbellek);
    if (Object.keys(onbellek.kadrolar).length === 0) {
      console.log("Henüz çekilmiş kadro yok.");
      return;
    }
    await veritabaninaUygula(onbellek);
  } catch (err) {
    console.error("\nİşlem başarısız:", err.message);
    process.exitCode = 1;
  } finally {
    if (mongoose.connection.readyState) await mongoose.disconnect();
  }
})();
