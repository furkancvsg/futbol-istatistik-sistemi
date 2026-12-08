const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { getJwtSecret } = require("../config/jwt");

// İsteğin Authorization başlığındaki "Bearer <token>" değerini doğrular.
// Rol ve takım bilgisi token'dan değil veritabanından okunur: böylece Kurucu Admin
// birinin yetkisini kaldırdığında ya da takımını değiştirdiğinde bu anında geçerli olur.
module.exports = async (req, res, next) => {
  const authHeader = req.header("Authorization");

  if (!authHeader) {
    return res
      .status(401)
      .json({ error: "Yetkilendirme reddedildi. Token bulunamadı!" });
  }

  const [scheme, token] = authHeader.split(" ");

  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({ error: "Token formatı geçersiz!" });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, getJwtSecret());
  } catch (err) {
    return res
      .status(401)
      .json({ error: "Geçersiz veya süresi dolmuş oturum!" });
  }

  try {
    const user = await User.findById(decoded.id).select("-password");
    if (!user) {
      return res
        .status(401)
        .json({ error: "Hesap bulunamadı. Lütfen tekrar giriş yapın." });
    }

    req.user = {
      id: user._id.toString(),
      username: user.username,
      role: user.role,
      responsibleTeam: user.responsibleTeam,
    };
    next();
  } catch (err) {
    console.error("Middleware kullanıcı okuma hatası:", err);
    res.status(500).json({ error: "Oturum doğrulanırken hata oluştu." });
  }
};
