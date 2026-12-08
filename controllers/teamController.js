const Team = require("../models/Teams");
const Player = require("../models/Player");
const User = require("../models/User");
const { isSameTeam } = require("../utils/takim");

// 1. Tüm Takımları Puan Sıralamasına Göre Listele
exports.getAllTeams = async (req, res) => {
  try {
    // Puanı en yüksek olan üste gelir; puan eşitse averaj, o da eşitse atılan gol
    const teams = await Team.find().sort({ p: -1, av: -1, ag: -1 });
    res.status(200).json(teams);
  } catch (err) {
    res.status(500).json({ error: "Takımlar getirilemedi." });
  }
};

// Galibiyet, beraberlik vb. alanları 0 veya pozitif tam sayıya çevirir.
// Hatalıysa hata mesajını döndürür.
function skorlariHazirla(govde) {
  const etiketler = {
    g: "Galibiyet",
    b: "Beraberlik",
    m: "Mağlubiyet",
    ag: "Atılan gol",
    yg: "Yenilen gol",
  };
  const skor = {};
  for (const [alan, etiket] of Object.entries(etiketler)) {
    const ham = govde[alan];
    const sayi = ham === undefined || ham === null || ham === "" ? 0 : Number(ham);
    if (!Number.isInteger(sayi) || sayi < 0) {
      return { hata: `${etiket} 0 veya pozitif bir tam sayı olmalıdır.` };
    }
    skor[alan] = sayi;
  }
  return { skor };
}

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

    const name = (req.body.name || "").toString().trim();
    if (!name) {
      return res.status(400).json({ error: "Takım adı boş bırakılamaz." });
    }

    const { skor, hata } = skorlariHazirla(req.body);
    if (hata) return res.status(400).json({ error: hata });

    // "Fenerbahçe" varken "fenerbahce" ya da "FENERBAHÇE" eklenmesin
    const mevcutlar = await Team.find({}, "name");
    const ayniIsimli = mevcutlar.find((t) => isSameTeam(t.name, name));
    if (ayniIsimli) {
      return res
        .status(400)
        .json({ error: `${ayniIsimli.name} zaten ligde kayıtlı.` });
    }

    const { g, b, m, ag, yg } = skor;
    const newTeam = new Team({
      name,
      o: g + b + m,
      g,
      b,
      m,
      ag,
      yg,
      av: ag - yg,
      p: g * 3 + b,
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
    const team = await Team.findById(teamId);
    if (!team) {
      return res
        .status(404)
        .json({ error: "Silinmek istenen takım bulunamadı!" });
    }

    // Takım silinince oyuncuları ve takım adminleri sahipsiz kalmasın:
    // önce onların taşınması / silinmesi gerekir.
    const oyuncular = await Player.find({}, "team");
    const oyuncuSayisi = oyuncular.filter((p) =>
      isSameTeam(p.team, team.name),
    ).length;

    const adminler = await User.find({ role: "Admin" }, "responsibleTeam");
    const adminSayisi = adminler.filter((u) =>
      isSameTeam(u.responsibleTeam, team.name),
    ).length;

    if (oyuncuSayisi > 0 || adminSayisi > 0) {
      const engeller = [];
      if (oyuncuSayisi > 0) engeller.push(`${oyuncuSayisi} oyuncusu`);
      if (adminSayisi > 0) engeller.push(`${adminSayisi} takım admini`);
      return res.status(409).json({
        error: `${team.name} silinemez: ${engeller.join(" ve ")} var. Önce oyuncuları silin ya da başka takıma taşıyın, adminleri de başka takıma atayın.`,
      });
    }

    await Team.findByIdAndDelete(teamId);
    res
      .status(200)
      .json({ message: `${team.name} başarıyla ligden çıkarıldı! ❌` });
  } catch (err) {
    res.status(500).json({ error: "Takım silinirken bir hata oluştu." });
  }
};
