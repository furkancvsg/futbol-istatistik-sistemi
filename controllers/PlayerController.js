const Player = require("../models/Player");

// 1. Tüm Futbolcuları Listele (READ)
exports.getAllPlayers = async (req, res) => {
  try {
    const players = await Player.find();
    res.status(200).json(players);
  } catch (err) {
    res.status(500).json({ error: "Veriler alınamadı." });
  }
};

// 2. Yeni Futbolcu Ekle (CREATE) - Sadece Admin/Kurucu/Süper Admin
exports.createPlayer = async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: "Oturum doğrulaması başarısız. Lütfen tekrar giriş yapınız.",
      });
    }

    const userRole = req.user.role;
    const userTeam = req.user.responsibleTeam;
    const { name, team, position } = req.body;

    // --- ROL BAZLI YETKİLENDİRME (RBAC) DUVARI ---
    if (userRole === "Admin") {
      const temizAdminTakim = userTeam
        .toString()
        .trim()
        .toLowerCase()
        .replace(/ğ/g, "g")
        .replace(/ü/g, "u")
        .replace(/ş/g, "s")
        .replace(/ı/g, "i")
        .replace(/ö/g, "o")
        .replace(/ç/g, "c")
        .replace(/[^a-z0-9]/g, "");

      const temizOyuncuTakim = team
        .toString()
        .trim()
        .toLowerCase()
        .replace(/ğ/g, "g")
        .replace(/ü/g, "u")
        .replace(/ş/g, "s")
        .replace(/ı/g, "i")
        .replace(/ö/g, "o")
        .replace(/ç/g, "c")
        .replace(/[^a-z0-9]/g, "");

      if (!userTeam || temizAdminTakim !== temizOyuncuTakim) {
        return res.status(403).json({
          error: `Yetki Reddedildi! Siz sadece (${userTeam}) takımına oyuncu ekleyebilirsiniz. Başka takımların verisini değiştiremezsiniz! ❌`,
        });
      }
    }

    // --- VERİ HAZIRLAMA KATMANI ---
    const parseStat = (val) => {
      if (val === undefined || val === null || val === "") return undefined;
      return val.toString().includes(".") ? parseFloat(val) : parseInt(val);
    };

    const newPlayer = new Player({
      name,
      team,
      position,
      totalMatches: parseStat(req.body.totalMatches),
      starts11: parseStat(req.body.starts11),
      goals: parseStat(req.body.goals),
      assists: parseStat(req.body.assists),
      xG: parseStat(req.body.xG),
      dribbles: parseStat(req.body.dribbles),
      crosses: parseStat(req.body.crosses),
      keyPasses: parseStat(req.body.keyPasses),
      passAccuracy: parseStat(req.body.passAccuracy),
      tackles: parseStat(req.body.tackles),
      interceptions: parseStat(req.body.interceptions),
      duelsWon: parseStat(req.body.duelsWon),
      longPassAccuracy: parseStat(req.body.longPassAccuracy),
      ballRecoveries: parseStat(req.body.ballRecoveries),
      foulsCommitted: parseStat(req.body.foulsCommitted),
      // Kaleciye özel istatistikler jilet gibi bağlandı:
      saves: parseStat(req.body.saves),
      cleanSheets: parseStat(req.body.cleanSheets),
      goalsConceded: parseStat(req.body.goalsConceded),
      penaltiesSaved: parseStat(req.body.penaltiesSaved),
    });

    await newPlayer.save();
    return res
      .status(201)
      .json({ message: "Oyuncu başarıyla eklendi! 📋", player: newPlayer });
  } catch (err) {
    console.error("Oyuncu ekleme hatası backend detay:", err);
    return res.status(400).json({
      error: `Veritabanı Kayıt Hatası: ${err.message || "Eksik veya hatalı veri formatı!"}`,
    });
  }
};

// 3. Oyuncu Güncelle (UPDATE) - 👑 KESİN ÇÖZÜM KATMANI 👑
exports.updatePlayer = async (req, res) => {
  try {
    const { id } = req.params;
    const currentRole = req.user.role;
    const currentResponsibleTeam = req.user.responsibleTeam;

    const playerToUpdate = await Player.findById(id);
    if (!playerToUpdate) {
      return res
        .status(404)
        .json({ error: "Güncellenmek istenen oyuncu sistemde bulunamadı." });
    }

    if (currentRole === "Admin") {
      if (
        !currentResponsibleTeam ||
        currentResponsibleTeam.toLowerCase().trim() !==
          playerToUpdate.team.toLowerCase().trim()
      ) {
        return res.status(403).json({
          error: `Erişim Engellendi! Yalnızca sorumlu olduğunuz (${currentResponsibleTeam}) kulübünün sporcu bilgilerini güncelleyebilirsiniz.`,
        });
      }
    }

    // --- 🚨 SAYI VE BOŞ VERİ AYRIŞTIRMA SİHİRBAZI 🚨 ---
    const updateData = {};

    // req.body içindeki tüm alanları güvenli veri tipine çevirip güncellenecek listeye alıyoruz bro:
    Object.keys(req.body).forEach((key) => {
      const val = req.body[key];

      if (val === undefined || val === null || val === "") {
        updateData[key] = null; // Boş bırakılanları DB'de null yap ki frontend "Veri Yok" desin
      } else if (key === "name" || key === "team" || key === "position") {
        updateData[key] = val; // String alanları olduğu gibi bırak kanka
      } else {
        // İstatistik sayılarını güvenli bir şekilde Number yapıyoruz:
        updateData[key] = val.toString().includes(".")
          ? parseFloat(val)
          : parseInt(val);
      }
    });

    // Güncellemeyi temizlenmiş ve sayıya zorlanmış verilerle çakıyoruz bro:
    const updatedPlayer = await Player.findByIdAndUpdate(
      id,
      { $set: updateData },
      { returnDocument: "after", runValidators: true },
    );

    res.status(200).json({
      message: "Oyuncu bilgileri başarıyla güncellendi.",
      player: updatedPlayer,
    });
  } catch (err) {
    console.error("Oyuncu güncelleme hatası backend:", err);
    res.status(400).json({
      error:
        "İşlem başarısız. Lütfen girilen verilerin doğruluğunu kontrol ediniz.",
    });
  }
};
// 4. Oyuncu Sil (DELETE)
exports.deletePlayer = async (req, res) => {
  try {
    const { id } = req.params;
    const userRole = req.user.role;
    const userTeam = req.user.responsibleTeam;

    const player = await Player.findById(id);
    if (!player) {
      return res
        .status(404)
        .json({ error: "Silinmek istenen sporcu kaydı sistemde bulunamadı." });
    }

    if (userRole === "Admin") {
      if (
        !userTeam ||
        userTeam.toLowerCase().trim() !== player.team.toLowerCase().trim()
      ) {
        return res.status(403).json({
          error: `Erişim Engellendi! Yalnızca sorumlu olduğunuz (${userTeam}) kulübünün sporcu kayıtlarını silebilirsiniz.`,
        });
      }
    }

    await Player.findByIdAndDelete(id);
    res
      .status(200)
      .json({ message: "Sporcu kaydı sistemden başarıyla kaldırılmıştır." });
  } catch (err) {
    console.error("Oyuncu silme hatası backend:", err);
    res
      .status(400)
      .json({ error: "Sistem hatası. Silme işlemi gerçekleştirilemedi." });
  }
};

// 5. VERİTABANINDAKİ BENZERSİZ TAKIMLARI GETİR
exports.getDistinctTeams = async (req, res) => {
  try {
    const teams = await Player.distinct("team");
    res.status(200).json(teams);
  } catch (error) {
    console.error("Takımlar getirilemedi:", error);
    res.status(500).json({ error: "Takım listesi alınamadı." });
  }
};
