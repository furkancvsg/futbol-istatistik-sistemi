const User = require("../models/User");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

// 1. GEREKÇE DESTEKLİ KULLANICI KAYDI
exports.register = async (req, res) => {
  try {
    const { name, email, password, requestAdmin, adminReason } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ error: "Lütfen tüm alanları doldurun!" });
    }

    let user = await User.findOne({ email });
    if (user) {
      return res
        .status(400)
        .json({ error: "Bu e-posta adresi zaten kayıtlı!" });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Herkes 'Kullanıcı' olarak başlar, adminlik istediyse bayrak kalkar ve gerekçe yazılır
    user = new User({
      username: name,
      email: email,
      password: hashedPassword,
      role: "Kullanıcı",
      adminRequested: requestAdmin ? true : false,
      adminApproved: false,
      adminReason: requestAdmin ? adminReason : "",
    });

    await user.save();
    res.status(201).json({
      message:
        "Kullanıcı başarıyla oluşturuldu! Kurucu Admin onayı bekleniyor.",
    });
  } catch (error) {
    console.error("Kayıt Hatası:", error);
    res.status(500).json({ error: "Kayıt sırasında hata oluştu." });
  }
};

// 2. KULLANICI GİRİŞİ
exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: "E-posta ve şifre zorunludur!" });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ error: "E-posta veya şifre hatalı!" });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ error: "E-posta veya şifre hatalı!" });
    }

    const token = jwt.sign(
      { id: user._id, role: user.role },
      "futbol_istatistik_gizli_anahtar_jwt",
      { expiresIn: "1d" },
    );

    res.status(200).json({ token, role: user.role });
  } catch (error) {
    console.error("Giriş Hatası:", error);
    res.status(500).json({ error: "Giriş yapılırken sunucu hatası oluştu." });
  }
};

// 3. BEKLEYEN ADMİNLİK BAŞVURULARINI LİSTELE (Kurucu Admin İçeriktir)
exports.getPendingAdmins = async (req, res) => {
  try {
    const pendingUsers = await User.find({
      adminRequested: true,
      role: "Kullanıcı",
    }).select("-password");
    res.status(200).json(pendingUsers);
  } catch (error) {
    console.error("Başvuru Listeleme Hatası:", error);
    res.status(500).json({ error: "Başvurular getirilemedi." });
  }
};

// 4. ADMİNLİK BAŞVURUSUNU ONAYLA
exports.approveAdmin = async (req, res) => {
  try {
    const { userId } = req.params;
    const user = await User.findById(userId);

    if (!user) return res.status(404).json({ error: "Kullanıcı bulunamadı!" });

    user.role = "Admin";
    user.adminApproved = true;
    await user.save();

    res
      .status(200)
      .json({ message: `${user.username} artık resmi bir Admin! 👑` });
  } catch (error) {
    console.error("Onay Hatası:", error);
    res.status(500).json({ error: "Onaylama sırasında hata oluştu." });
  }
};

// 5. YENİ: ADMİNLİK BAŞVURUSUNU REDDET
exports.rejectAdmin = async (req, res) => {
  try {
    const { userId } = req.params;
    const user = await User.findById(userId);

    if (!user) return res.status(404).json({ error: "Kullanıcı bulunamadı!" });

    // İstek durumlarını sıfırlayıp listeden düşürüyoruz
    user.adminRequested = false;
    user.adminReason = "";
    await user.save();

    res.status(200).json({
      message: `${user.username} isimli kullanıcının başvurusu reddedildi. ❌`,
    });
  } catch (error) {
    console.error("Reddetme Hatası:", error);
    res.status(500).json({ error: "Reddetme sırasında hata oluştu." });
  }
};
