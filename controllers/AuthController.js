const User = require("../models/User");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

function backendTemizleMetin(metin) {
  if (!metin) return "";
  return metin
    .toString()
    .trim()
    .toLowerCase()
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ı/g, "i")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/İ/g, "i")
    .replace(/[^a-z0-9]/g, "");
}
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

    // Eğer bu e-posta adresiyle bir kullanıcı ZATEN VARSA (Yani panelden istek atan mevcut kullanıcıysa):
    if (userByEmail) {
      if (requestAdmin) {
        // Zaten aktif adminse engelle kanka
        if (userByEmail.role === "Admin") {
          return res.status(400).json({
            error:
              "Zaten aktif bir yöneticiliğiniz var bro! İki takımı birden yönetemezsin.",
          });
        }

        // Zaten onay bekleyen isteği varsa engelle kanka
        if (userByEmail.adminRequested) {
          return res.status(400).json({
            error: `Zaten onay bekleyen bir (${userByEmail.responsibleTeam}) başvurunuz var kanka! Kurucu Admin onu onaylamadan başka takıma istek atamazsın.`,
          });
        }

        // Eğer bekleyen isteği yoksa mevcut hesabını güncelle bro:
        userByEmail.adminRequested = true;
        userByEmail.adminReason = adminReason;
        userByEmail.responsibleTeam = requestedTeam;
        await userByEmail.save();
        return res.status(200).json({
          message:
            "Yöneticilik başvurunuz Kurucu Admin onay listesine başarıyla gönderildi! 👑",
        });
      }

      return res
        .status(400)
        .json({ error: "Bu e-posta adresi zaten kayıtlı!" });
    }

    // 3. Kullanıcı adı kontrolü (Yeni kayıt olan adamın ismi sistemde başkasıyla çakışmasın)
    let userByName = await User.findOne({ username: name });
    if (userByName && !requestAdmin) {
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
      "futbol_istatistik_gizli_anahtar_jwt",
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

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ error: "Kullanıcı bulunamadı!" });

    user.role = targetRole;

    if (targetRole === "Süper Admin") {
      user.responsibleTeam = "";
    } else if (targetRole === "Admin") {
      user.responsibleTeam = user.responsibleTeam
        ? backendTemizleMetin(user.responsibleTeam)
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
    if (!user) return res.status(404).json({ error: "Kullanıcı bulunamadı!" });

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

    if (!user) {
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
    if (!user)
      return res.status(404).json({ error: "Yönetici kaydı bulunamadı." });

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
    if (user.role === "Admin") {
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
