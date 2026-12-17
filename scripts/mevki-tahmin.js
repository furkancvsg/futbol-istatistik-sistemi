// API'nin kaba mevkilerini (Defans / Orta Saha / Forvet) istatistiklere bakarak
// detaylı mevkilere ayırır: Stoper, Bek, Defansif / Ofansif Orta Saha, Kanat.
// API isteği harcamaz, sadece veritabanındaki istatistikleri kullanır.
// Admin'in elle düzenlediği oyunculara dokunulmaz.
//
// Kullanım:
//   npm run mevki-tahmin           -> sadece sonucu gösterir, hiçbir şey değişmez
//   npm run mevki-tahmin -- --evet -> uygular
// Not: npm run veri-cek tam çalıştığında bu tahmin sonunda kendiliğinden yapılır.
require("dotenv").config();
const mongoose = require("mongoose");
const { mevkileriGuncelle, MIN_DAKIKA } = require("../utils/mevkiTahmini");

const uri =
  process.env.MONGO_URI || "mongodb://127.0.0.1:27017/futbol_kariyer_yeni_db";
const onaylandi = process.argv.includes("--evet");

(async () => {
  try {
    await mongoose.connect(uri);
    console.log(`Veritabanı: ${mongoose.connection.name}\n`);
    const koleksiyon = mongoose.connection.db.collection("players");
    const { kararlar, oyuncular } = await mevkileriGuncelle(koleksiyon, { uygula: onaylandi });

    const adet = {};
    for (const k of kararlar) adet[k.yeni] = (adet[k.yeni] || 0) + 1;
    console.log("Tahmin sonrası mevkiler:");
    for (const [mevki, n] of Object.entries(adet)) console.log(`  ${mevki.padEnd(20)} ${n}`);

    const azOynayan = kararlar.filter((k) => !k.tahmin).length;
    const elle = oyuncular.filter((o) => o.elleDuzenlendi).length;
    console.log(`\n${azOynayan} oyuncu ${MIN_DAKIKA} dakikadan az oynadığı için kaba mevkide kaldı.`);
    console.log(`${elle} oyuncu elle düzenlendiği için dokunulmadı.`);

    const degisen = kararlar.filter((k) => k.eski !== k.yeni);
    console.log(`\nMevkisi değişecek oyuncu: ${degisen.length}. Örnekler:`);
    const isim = new Map(oyuncular.map((o) => [String(o._id), o.name]));
    for (const k of degisen.slice(0, 15)) {
      console.log(`  ${isim.get(String(k._id))}: ${k.eski} -> ${k.yeni}`);
    }

    console.log(
      onaylandi
        ? "\nMevkiler güncellendi."
        : "\nHiçbir şey değişmedi. Uygulamak için: npm run mevki-tahmin -- --evet",
    );
  } catch (err) {
    console.error("İşlem başarısız:", err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
