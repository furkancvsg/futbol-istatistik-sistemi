// Eski kayıtlarda oyuncunun takımı isimle ("team": "Fenerbahçe") tutuluyordu.
// Bu komut her oyuncuya takımının kimliğini (teamId) yazar ve eski "team" alanını siler.
// Bir kez çalıştırmak yeterli; tekrar çalıştırmak zarar vermez.
//
// Kullanım:
//   npm run takim-bagla           -> sadece ne yapılacağını gösterir, hiçbir şey değişmez
//   npm run takim-bagla -- --evet -> değişiklikleri uygular
require("dotenv").config();
const mongoose = require("mongoose");
const Team = require("../models/Teams");
const { takimEslestir } = require("../utils/takimBagla");

const uri =
  process.env.MONGO_URI || "mongodb://127.0.0.1:27017/futbol_kariyer_yeni_db";
const onaylandi = process.argv.includes("--evet");

(async () => {
  try {
    await mongoose.connect(uri);
    console.log(`Veritabanı: ${mongoose.connection.name}`);

    // Şemada artık "team" alanı olmadığı için eski alan doğrudan koleksiyondan okunur
    const oyuncular = mongoose.connection.db.collection("players");
    const eskiler = await oyuncular
      .find({ teamId: { $exists: false } }, { projection: { name: 1, team: 1 } })
      .toArray();

    if (eskiler.length === 0) {
      console.log("Bütün oyuncular takımlarına kimlikle bağlı. Yapılacak bir şey yok.");
      return;
    }

    const takimlar = await Team.find({}, "name");
    const { eslesenler, eslesmeyenler } = takimEslestir(eskiler, takimlar);

    console.log(`Takım kimliği olmayan oyuncu: ${eskiler.length}`);
    console.log(`  Takımı bulunan: ${eslesenler.length}`);
    if (eslesmeyenler.length) {
      console.log(`  Takımı ligde olmayan: ${eslesmeyenler.length} (dokunulmaz, elle düzeltin ya da silin)`);
      for (const o of eslesmeyenler) console.log(`    - ${o.name} ("${o.team ?? "takım yok"}")`);
    }

    if (!onaylandi) {
      console.log("\nHiçbir şey değişmedi. Uygulamak için: npm run takim-bagla -- --evet");
      return;
    }

    if (eslesenler.length) {
      const sonuc = await oyuncular.bulkWrite(
        eslesenler.map(({ _id, teamId }) => ({
          updateOne: {
            filter: { _id },
            update: { $set: { teamId }, $unset: { team: "" } },
          },
        })),
      );
      console.log(`\n${sonuc.modifiedCount} oyuncu takımına kimlikle bağlandı.`);
    }
  } catch (err) {
    console.error("İşlem başarısız:", err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
