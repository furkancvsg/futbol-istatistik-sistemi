const Team = require("../models/Teams");

// 1. Tüm Takımları Puan Sıralamasına Göre Listele
exports.getAllTeams = async (req, res) => {
  try {
    // Puanı en yüksek olan, puan eşitse averajı yüksek olan üste gelir (Aynen FBref!)
    const teams = await Team.find().sort({ p: -1, av: -1 });
    res.status(200).json(teams);
  } catch (err) {
    res.status(500).json({ error: "Takımlar getirilemedi." });
  }
};

// 2. Yeni Takım Ekle (Sadece Kurucu Admin ve Süper Admin)
exports.createTeam = async (req, res) => {
  try {
    const userRole = req.user.role;

    // Yetki Kontrolü: Düz takım adminleri takım ekleyemez kanka!
    if (userRole !== "Kurucu Admin" && userRole !== "Süper Admin") {
      return res.status(403).json({
        error:
          "Yetki Reddedildi! Sadece Kurucu ve Süper Admin takım ekleyebilir.",
      });
    }

    const { name, g, b, m, ag, yg } = req.body;

    const o = parseInt(g) + parseInt(b) + parseInt(m);
    const av = parseInt(ag) - parseInt(yg);
    const p = parseInt(g) * 3 + parseInt(b);

    const newTeam = new Team({
      name,
      o,
      g,
      b,
      m,
      ag,
      yg,
      av,
      p,
    });

    await newTeam.save();
    res
      .status(201)
      .json({ message: `${name} başarıyla lige eklendi! 🛡️`, team: newTeam });
  } catch (err) {
    res
      .status(400)
      .json({ error: "Takım eklenirken hata oluştu. İsim benzersiz olmalı!" });
  }
};
// 3. Takımı Ligden Çıkar / Sil (Sadece Kurucu ve Süper Admin)
exports.deleteTeam = async (req, res) => {
  try {
    const userRole = req.user.role;

    // Yetki Kontrolü: Yetkisiz adam takımı silemez kanka
    if (userRole !== "Kurucu Admin" && userRole !== "Süper Admin") {
      return res.status(403).json({
        error:
          "Yetki Reddedildi! Sadece Kurucu ve Süper Admin takım silebilir.",
      });
    }

    const { teamId } = req.params;

    const deletedTeam = await Team.findByIdAndDelete(teamId);
    if (!deletedTeam) {
      return res
        .status(404)
        .json({ error: "Silinmek istenen takım bulunamadı!" });
    }

    res
      .status(200)
      .json({ message: `${deletedTeam.name} başarıyla ligden çıkarıldı! ❌` });
  } catch (err) {
    res.status(500).json({ error: "Takım silinirken bir hata oluştu." });
  }
};
