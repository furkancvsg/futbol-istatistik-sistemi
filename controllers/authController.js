const User = require("../models/User");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const { getJwtSecret } = require("../config/jwt");
const { normalizeTeam } = require("../utils/takim");

// Kurucu Admin'in bir başvuruyu onaylarken verebileceği roller
const APPROVABLE_ROLES = ["Admin", "Süper Admin"];

// 1. HEM YENİ KAYITLARI ALAN HEM DE PANEL BAŞVURULARINI KİLİTLEYEN KURSUN GEÇİRMEZ SÜRÜM
exports.register = async (req, res) => {
  try {
    const { name, email, password, requestAdmin, adminReason, requestedTeam } =
      req.body;

    // 1. Temel alan kontrolü
    if (!name || !email || !password) {
      return res.status(400).json({ error: "Lütfen tüm alanları doldurun!" });
    }

    // 2. E-posta kontrolü (Önce veritabanında bu e-posta var mı diye bakıyoruz kanka)
    let userByEmail = await User.findOne({ email });

    // Bu e-posta zaten kayıtlıysa reddet. (Önceden e-postayı bilen herkes, şifre
    // sormadan başkasının hesabı adına yöneticilik başvurusu yapabiliyordu.
    // Giriş yapmış kullanıcılar başvuruyu /send-panel-request üzerinden yapar.)
    if (userByEmail) {
      return res
        .status(400)
        .json({ error: "Bu e-posta adresi zaten kayıtlı!" });
    }

    // 3. Kullanıcı adı kontrolü (Yeni kayıt olan adamın ismi sistemde başkasıyla çakışmasın)
    let userByName = await User.findOne({ username: name });
    if (userByName) {
      return res
        .status(400)
        .json({ error: "Bu kullanıcı adı sistemde zaten alınmış bro!" });
    }

    // 4. SIFIRDAN YENİ KAYIT OLAN USER SENARYOSU
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const newUser = new User({
      username: name,
      email: email,
      password: hashedPassword,
      role: "Kullanıcı",
      adminRequested: requestAdmin ? true : false,
      adminApproved: false,
      responsibleTeam: requestAdmin ? requestedTeam : "",
      adminReason: requestAdmin ? adminReason : "",
    });

    await newUser.save(); // Aslanlar gibi veritabanına yazar!

    return res.status(201).json({
      message: requestAdmin
        ? "Kullanıcı başarıyla oluşturuldu! Kurucu Admin onayı bekleniyor."
        : "Kaydınız başarıyla tamamlandı kanka! Giriş yapabilirsiniz. 🎉",
    });
  } catch (error) {
    console.error("🚨 FURKAN KANKAMIN KAYIT HATASI:", error);
    return res
      .status(500)
      .json({ error: "Kayıt sırasında teknik bir hata oluştu." });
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
      {
        id: user._id,
        role: user.role,
        username: user.username,
        responsibleTeam: user.responsibleTeam,
      },
      getJwtSecret(),
      { expiresIn: "1d" },
    );

    res.status(200).json({
      token,
      role: user.role,
      username: user.username,
      responsibleTeam: user.responsibleTeam,
    });
  } catch (error) {
    console.error("Giriş Hatası:", error);
    res.status(500).json({ error: "Giriş yapılırken sunucu hatası oluştu." });
  }
};

// 3. BEKLEYEN ADMİNLİK BAŞVURULARINI LİSTELE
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

// 4. ADMİNLİK BAŞVURUSUNU ONAYLA (👑 HATA TAMAMEN DÜZELTİLDİ BRO)
exports.approveAdmin = async (req, res) => {
  try {
    const { userId } = req.params;
    const targetRole = req.body.targetRole || "Admin";

    if (!APPROVABLE_ROLES.includes(targetRole)) {
      return res.status(400).json({
        error: "Geçersiz rol! Sadece Takım Admini veya Süper Admin verilebilir.",
      });
    }

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ error: "Kullanıcı bulunamadı!" });

    if (!user.adminRequested || user.role !== "Kullanıcı") {
      return res
        .status(400)
        .json({ error: "Bu kullanıcının bekleyen bir başvurusu yok." });
    }

    user.role = targetRole;

    if (targetRole === "Süper Admin") {
      user.responsibleTeam = "";
    } else if (targetRole === "Admin") {
      user.responsibleTeam = user.responsibleTeam
        ? normalizeTeam(user.responsibleTeam)
        : "Belirtilmedi";
    }
    user.adminApproved = true;
    user.adminRequested = false; // Talebi listeden düşürdük kanka

    // Değişiklikleri Mongoose'a zorla işaretletiyoruz
    user.markModified("role");
    user.markModified("responsibleTeam");
    await user.save();

    res.status(200).json({
      message: `${user.username} başarıyla onaylandı! Rolü: ${user.role} ${user.responsibleTeam ? `(${user.responsibleTeam})` : ""}`,
    });
  } catch (error) {
    console.error("Onay Hatası:", error);
    res.status(500).json({ error: "Onaylama sırasında hata oluştu." });
  }
};

// 5. ADMİNLİK BAŞVURUSUNU REDDET (Akıllı Sürüm: Hesabı silmez, sadece talebi temizler kanka)
exports.rejectAdmin = async (req, res) => {
  try {
    const { userId } = req.params;

    const user = await User.findById(userId);
    if (!user || !user.adminRequested) {
      return res.status(404).json({ error: "Bekleyen başvuru bulunamadı!" });
    }

    // Adamın düz kullanıcı hesabını silmek yerine sadece başvurusunu sıfırlıyoruz bro
    user.adminRequested = false;
    user.adminReason = "";
    user.responsibleTeam = "";
    await user.save();

    res.status(200).json({
      message: "Başvuru reddedildi ve onay listesinden temizlendi. ❌",
    });
  } catch (error) {
    console.error("Reddetme Hatası:", error);
    res.status(500).json({ error: "İşlem sırasında bir hata oluştu." });
  }
};

// 6. AKTİF ADMİNLERİ LİSTELE
exports.getActiveAdmins = async (req, res) => {
  try {
    const activeAdmins = await User.find({
      role: { $in: ["Admin", "Süper Admin"] },
    }).select("-password");
    res.status(200).json(activeAdmins);
  } catch (error) {
    console.error("Aktif adminler getirilemedi:", error);
    res.status(500).json({ error: "Yönetici listesi alınamadı." });
  }
};

// 7. KURUCU PANELİ: ADMİN TAKIMI GÜNCELLEME (OTOMATİK SÜPER ADMİN GEÇİŞLİ SÜRÜM)
exports.updateAdminTeam = async (req, res) => {
  try {
    const { userId } = req.params;
    const { newTeam } = req.body; // Frontend'den (modal-new-team-select) gelen değer

    // 1. Önce güncellenecek kullanıcıyı veritabanından çekiyoruz kanka
    const user = await User.findById(userId);

    // Sadece aktif Takım Admini / Süper Admin hesapları düzenlenebilir
    // (Kurucu Admin'in ya da normal kullanıcıların rolü buradan değiştirilemez).
    if (!user || !["Admin", "Süper Admin"].includes(user.role)) {
      return res
        .status(404)
        .json({ error: "Güncellenmek istenen yönetici kaydı bulunamadı." });
    }

    // 🚨 İŞTE SÜPER ADMİN GEÇİŞ SİHİRBAZI BURASI KANKA:
    if (newTeam === "" || newTeam === null || newTeam === undefined) {
      // Kurucu "Tüm Takımlar (Genel Yönetim)" seçeneğini seçtiyse takım alanını boşalt ve SÜPER ADMİN yap!
      user.responsibleTeam = "";
      user.role = "Süper Admin";
    } else {
      // Normal bir takım seçtiyse o takımı ata ve rolünü normal Takım Admini (Admin) yap kanka
      user.responsibleTeam = newTeam;
      user.role = "Admin";
    }

    // Mongoose'a bu alanların zorunlu olarak değiştiğini ve kaydedilmesi gerektiğini söylüyoruz
    user.markModified("responsibleTeam");
    user.markModified("role");

    // Değişiklikleri veritabanına aslanlar gibi kaydediyoruz bro
    await user.save();

    res.status(200).json({
      message:
        user.role === "Süper Admin"
          ? "Yönetici başarıyla Genel Yönetime çekildi ve rolü Süper Admin olarak güncellendi! 🛡️"
          : "Yöneticinin sorumlu olduğu kulüp ve rolü başarıyla güncellenmiştir. 💾",
    });
  } catch (err) {
    console.error("Admin takım güncelleme hatası:", err);
    res
      .status(500)
      .json({ error: "Sistem hatası. Kulüp güncelleme işlemi başarısız." });
  }
};

// 8. KURUCU PANELİ: ADMİN YETKİSİ İPTAL ETME
exports.removeAdmin = async (req, res) => {
  try {
    const { userId } = req.params;

    const user = await User.findById(userId);
    // Sadece Takım Admini / Süper Admin yetkisi kaldırılabilir, Kurucu Admin'inki değil.
    if (!user || !["Admin", "Süper Admin"].includes(user.role)) {
      return res.status(404).json({ error: "Yönetici kaydı bulunamadı." });
    }

    // Yetki iptalinde adamı komple silmek yerine rolünü tekrar Kullanıcı yapıyoruz kanka
    user.role = "Kullanıcı";
    user.responsibleTeam = "";
    user.adminApproved = false;
    await user.save();

    res.status(200).json({
      message:
        "İlgili kullanıcının yönetici yetkileri iptal edilmiş ve rolü Kullanıcıya çekilmiştir. ❌",
    });
  } catch (err) {
    console.error("Admin silme hatası:", err);
    res
      .status(500)
      .json({ error: "Sistem hatası. Yönetici kaldırma işlemi başarısız." });
  }
};
// 👑 YENİ NESİL PANEL BAŞVURU SİSTEMİ (SAHTE E-POSTALARA SON!)
exports.sendPanelRequest = async (req, res) => {
  try {
    // req.user, authMiddleware üzerinden token'dan çözülen giriş yapmış gerçek adamdır kanka
    const userId = req.user.id;
    const { adminReason, requestedTeam } = req.body;

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ error: "Kullanıcı bulunamadı!" });

    // 1. Zaten Adminse engelle
    if (user.role !== "Kullanıcı") {
      return res
        .status(400)
        .json({ error: "Zaten aktif bir yöneticiliğiniz var bro!" });
    }

    // 2. Zaten onay bekleyen bir isteği varsa engelle
    if (user.adminRequested) {
      return res.status(400).json({
        error: `Zaten onay bekleyen bir (${user.responsibleTeam}) başvurunuz var kanka! Yenisini atamazsın.`,
      });
    }

    // 3. Her şey temizse adamın GERÇEK HESABINI güncelle kanka!
    user.adminRequested = true;
    user.adminReason = adminReason;
    user.responsibleTeam = requestedTeam; // İstediği takımı doğrudan kendi alanına yazıyoruz

    await user.save();

    return res.status(200).json({
      message:
        "Yöneticilik başvurunuz Kurucu Admin onay listesine kendi hesabınız üzerinden başarıyla gönderildi! 👑",
    });
  } catch (error) {
    console.error("Panel Başvuru Hatası:", error);
    return res.status(500).json({ error: "Sistem hatası oluştu bro." });
  }
};

// 10. GİRİŞ YAPMIŞ KULLANICININ KENDİ BİLGİLERİ
// Frontend, tüm admin listesini çekmek yerine kendi rolünü, takımını ve
// bekleyen başvurusu olup olmadığını buradan öğrenir.
exports.getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select(
      "username email role responsibleTeam adminRequested",
    );
    if (!user) return res.status(404).json({ error: "Kullanıcı bulunamadı!" });
    res.status(200).json(user);
  } catch (error) {
    console.error("Profil getirme hatası:", error);
    res.status(500).json({ error: "Kullanıcı bilgileri alınamadı." });
  }
};
