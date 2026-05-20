const jwt = require("jsonwebtoken");

module.exports = (req, res, next) => {
  // Gelen isteğin başlığındaki (header) token'ı yakala kanka
  const authHeader = req.header("Authorization");

  if (!authHeader) {
    return res
      .status(401)
      .json({ error: "Yetkilendirme reddedildi. Token bulunamadı!" });
  }

  // 'Bearer <token>' yapısındaki token kısmını cımbızla çekiyoruz
  const token = authHeader.split(" ")[1];

  if (!token) {
    return res.status(401).json({ error: "Token formatı geçersiz!" });
  }

  try {
    // Giriş yaparken AuthController'a yazdığın o gizli anahtarla token'ı çöz kanka
    const decoded = jwt.verify(token, "futbol_istatistik_gizli_anahtar_jwt");

    // Çözülen kullanıcı bilgilerini (id, role, responsibleTeam) isteğe göm
    req.user = decoded;

    next(); // Her şey yolunda, rotadaki bir sonraki fonksiyona geçebilirsin kanka!
  } catch (err) {
    res.status(401).json({ error: "Geçersiz veya süresi dolmuş token!" });
  }
};
