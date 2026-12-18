// Önceki sürümdeki "istatistikten mevki tahmini" (npm run mevki-tahmin) bazı
// oyuncuları yanlış mevkiye koydu. Bu komut tahminle değiştirilmiş mevkileri
// API'nin verdiği mevkiye (Kaleci / Defans / Orta Saha / Forvet) geri çevirir.
// Admin'in elle seçtiği mevkilere dokunmaz. Bir kez çalıştırmak yeterli.
//
// Kullanım:
//   npm run mevki-geri-al           -> sadece ne değişeceğini gösterir
//   npm run mevki-geri-al -- --evet -> uygular
require("dotenv").config();
const mongoose = require("mongoose");
const { KABA_MEVKI } = require("../utils/oyuncuVerisi");

const uri =
  process.env.MONGO_URI || "mongodb://127.0.0.1:27017/futbol_kariyer_yeni_db";
const onaylandi = process.argv.includes("--evet");

(async () => {
  try {
    await mongoose.connect(uri);
    console.log(`Veritabanı: ${mongoose.connection.name}\n`);
    const oyuncular = mongoose.connection.db.collection("players");

    // Tahmin edilmiş (mevkiTahmini alanı olan) her oyuncu
    const tahminliler = await oyuncular
      .find({ mevkiTahmini: { $exists: true } }, { projection: { name: 1, position: 1, apiMevki: 1, mevkiTahmini: 1 } })
      .toArray();

    const degisecek = tahminliler
      .filter((o) => o.mevkiTahmini === true)
      .map((o) => ({ ...o, yeni: o.apiMevki || KABA_MEVKI[o.position] }))
      .filter((o) => o.yeni && o.yeni !== o.position);

    console.log(`API mevkisine dönecek oyuncu: ${degisecek.length}`);
    for (const o of degisecek.slice(0, 15)) console.log(`  ${o.name}: ${o.position} -> ${o.yeni}`);
    if (degisecek.length > 15) console.log(`  ... ve ${degisecek.length - 15} oyuncu daha`);

    if (!onaylandi) {
      console.log("\nHiçbir şey değişmedi. Uygulamak için: npm run mevki-geri-al -- --evet");
      return;
    }

    const islemler = degisecek.map((o) => ({
      updateOne: { filter: { _id: o._id }, update: { $set: { position: o.yeni } } },
    }));
    if (islemler.length) await oyuncular.bulkWrite(islemler);
    // Artık kullanılmayan işaret alanı tüm oyunculardan kaldırılır
    await oyuncular.updateMany({ mevkiTahmini: { $exists: true } }, { $unset: { mevkiTahmini: "" } });
    console.log(`\n${islemler.length} oyuncunun mevkisi geri alındı.`);
  } catch (err) {
    console.error("İşlem başarısız:", err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
