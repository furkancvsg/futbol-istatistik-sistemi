const jwt = require("jsonwebtoken");

module.exports = (req, res, next) => {
  const authHeader = req.header("Authorization");

  if (!authHeader) {
    return res
      .status(401)
      .json({ error: "Yetkilendirme reddedildi. Token bulunamadı!" });
  }

  const token = authHeader.split(" ")[1];

  if (!token) {
    return res.status(401).json({ error: "Token formatı geçersiz!" });
  }

  try {
    const decoded = jwt.verify(token, "futbol_istatistik_gizli_anahtar_jwt");
    req.user = decoded; // İçinde id, role ve responsibleTeam var kanka
    next();
  } catch (err) {
    console.error("Middleware Token Hatası:", err);
    res.status(401).json({ error: "Geçersiz veya süresi dolmuş oturum!" });
  }
};
