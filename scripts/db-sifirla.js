// Geliştirme veritabanını tamamen siler (kullanıcılar, oyuncular, takımlar).
// Kullanım:
//   npm run db:sifirla          -> sadece hangi veritabanının silineceğini gösterir
//   npm run db:sifirla -- --evet -> veritabanını gerçekten siler
require("dotenv").config();
const mongoose = require("mongoose");

const uri =
  process.env.MONGO_URI || "mongodb://127.0.0.1:27017/futbol_kariyer_yeni_db";
const onaylandi = process.argv.includes("--evet");

(async () => {
  try {
    await mongoose.connect(uri);
    const db = mongoose.connection.db;
    const koleksiyonlar = await db.listCollections().toArray();

    console.log(`Veritabanı: ${mongoose.connection.name}`);
    for (const k of koleksiyonlar) {
      const adet = await db.collection(k.name).countDocuments();
      console.log(`  - ${k.name}: ${adet} kayıt`);
    }

    if (!onaylandi) {
      console.log(
        "\nHiçbir şey silinmedi. Silmek için: npm run db:sifirla -- --evet",
      );
    } else {
      await db.dropDatabase();
      console.log("\nVeritabanı silindi. Sistem bomboş başlayacak.");
    }
  } catch (err) {
    console.error("Veritabanına bağlanılamadı:", err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
