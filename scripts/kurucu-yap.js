// Kayıtlı bir kullanıcıyı Kurucu Admin yapar. Güvenlik gereği kayıt formundan
// Kurucu Admin olunamadığı için ilk Kurucu Admin bu komutla atanır.
// Kullanım: npm run kurucu -- ornek@mail.com
require("dotenv").config();
const mongoose = require("mongoose");
const User = require("../models/User");

const uri =
  process.env.MONGO_URI || "mongodb://127.0.0.1:27017/futbol_kariyer_yeni_db";
const email = (process.argv[2] || "").trim();

(async () => {
  if (!email) {
    console.log("Kullanım: npm run kurucu -- ornek@mail.com");
    return;
  }
  try {
    await mongoose.connect(uri);
    // E-posta kayıtta nasıl yazıldıysa öyle saklanıyor; büyük/küçük harf farkını yok say
    const kacisli = email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const user = await User.findOne({ email: new RegExp(`^${kacisli}$`, "i") });
    if (!user) {
      console.log(`${email} ile kayıtlı kullanıcı bulunamadı. Önce sitede kayıt olun.`);
      return;
    }
    user.role = "Kurucu Admin";
    user.adminRequested = false;
    user.responsibleTeam = "";
    await user.save();
    console.log(`${user.username} (${email}) artık Kurucu Admin. Çıkış yapıp tekrar giriş yapın.`);
  } catch (err) {
    console.error("İşlem başarısız:", err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
