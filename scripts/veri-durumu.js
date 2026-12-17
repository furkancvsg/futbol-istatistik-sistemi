// Her istatistik alanında kaç oyuncunun verisi olduğunu gösterir.
// API'de olmadığı için artık gösterilmeyen eski alanlar (xG, kafa şutu vb.)
// ayrıca listelenir: elle girilmiş değer varsa burada görünür.
// Kullanım: npm run veri-durumu
require("dotenv").config();
const mongoose = require("mongoose");
const { ISTATISTIK_ALANLARI } = require("../utils/oyuncuVerisi");

const uri =
  process.env.MONGO_URI || "mongodb://127.0.0.1:27017/futbol_kariyer_yeni_db";

const ESKI_ALANLAR = {
  xG: "xG",
  headerShots: "Kafa Şutu",
  crosses: "İsabetli Orta",
  longPassAccuracy: "Uzun Pas %",
  ballRecoveries: "Top Kazanma",
  cleanSheets: "Gol Yememe",
};

(async () => {
  try {
    await mongoose.connect(uri);
    const oyuncular = mongoose.connection.db.collection("players");
    const toplam = await oyuncular.countDocuments();
    console.log(`Veritabanı: ${mongoose.connection.name} · ${toplam} oyuncu\n`);

    const yaz = async (alanlar) => {
      for (const [alan, etiket] of Object.entries(alanlar)) {
        const dolu = await oyuncular.countDocuments({ [alan]: { $ne: null } });
        console.log(`  ${etiket.padEnd(18)} ${String(dolu).padStart(4)} oyuncu`);
      }
    };

    console.log("Kullanılan alanlar:");
    await yaz(ISTATISTIK_ALANLARI);
    console.log("\nGizlenen eski alanlar (API'de yok, ekranda görünmez):");
    await yaz(ESKI_ALANLAR);
  } catch (err) {
    console.error("Veritabanına bağlanılamadı:", err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
