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

// 2. Yeni Futbolcu Ekle (CREATE) - Sadece Admin/Kurucu
exports.createPlayer = async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: "Oturum doğrulaması başarısız. Lütfen tekrar giriş yapınız.",
      });
    }
    const { name, team, position, totalMatches, starts11, dribbles, crosses } =
      req.body;
    const userRole = req.user.role; // JWT token'dan çözülen rol kanka
    const userTeam = req.user.responsibleTeam; // Adminin sorumlu olduğu gerçek takım

    // KRİTİK GÜVENLİK DUVARI:
    // 1. Kurucu Admin ve Süper Admin her takıma ekleme yapabilir, geçiş serbest.
    // 2. Eğer rol "Admin" (Düz Mod) ise, eklemeye çalıştığı takım ile sorumlu olduğu takım BİREBİR uyuşmak zorunda kanka!
    if (userRole === "Admin") {
      if (
        !userTeam ||
        userTeam.toLowerCase().trim() !== team.toLowerCase().trim()
      ) {
        return res.status(403).json({
          error: `Yetki Reddedildi! Siz sadece (${userTeam}) takımına oyuncu ekleyebilirsiniz. Başka takımların verisini değiştiremezsiniz! ❌`,
        });
      }
    }

    // Doğrulama başarılıysa oyuncuyu veritabanına jilet gibi kaydet kanka
    const newPlayer = new Player({
      name,
      team, // Selectbox'tan seçilen takım
      position,
      totalMatches: parseInt(totalMatches) || 0,
      starts11: parseInt(starts11) || 0,
      dribbles: parseInt(dribbles) || 0,
      crosses: parseInt(crosses) || 0,
      goals: parseInt(req.body.goals) || 0,
      assists: parseInt(req.body.assists) || 0,
      xG: parseFloat(req.body.xG) || 0,
      keyPasses: parseInt(req.body.keyPasses) || 0,
      passAccuracy: parseFloat(req.body.passAccuracy) || 0,
      tackles: parseInt(req.body.tackles) || 0,
      interceptions: parseInt(req.body.interceptions) || 0,
      saves: parseInt(req.body.saves) || 0,
      cleanSheets: parseInt(req.body.cleanSheets) || 0,
    });

    await newPlayer.save();
    res
      .status(201)
      .json({ message: "Oyuncu başarıyla eklendi! 📋", player: newPlayer });
  } catch (err) {
    console.error("Oyuncu ekleme hatası backend:", err);
    res
      .status(400)
      .json({ error: "Ekleme başarısız. Bunun için yetkiniz yok." });
  }
};

exports.updatePlayer = async (req, res) => {
  try {
    const { id } = req.params; // Güncellenecek oyuncunun ID'si
    const { team, userRole, userTeam } = req.body; // Gelen veriler

    const currentRole = req.user.role;
    const currentResponsibleTeam = req.user.responsibleTeam;

    // RESMİ YETKİ KONTROLÜ: Takım admini başka takımın oyuncusunu güncelleyemez
    if (currentRole === "Admin") {
      if (
        !currentResponsibleTeam ||
        currentResponsibleTeam.toLowerCase().trim() !==
          req.body.team.toLowerCase().trim()
      ) {
        return res.status(403).json({
          error: `Erişim Engellendi! Yalnızca sorumlu olduğunuz (${currentResponsibleTeam}) kulübünün sporcu bilgilerini güncelleyebilirsiniz.`,
        });
      }
    }

    // Güncelleme işlemini veritabanına yansıt bro
    const updatedPlayer = await Player.findByIdAndUpdate(
      id,
      { $set: req.body },
      { new: true, runValidators: true },
    );

    if (!updatedPlayer) {
      return res
        .status(404)
        .json({ error: "Güncellenmek istenen oyuncu sistemde bulunamadı." });
    }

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

// Üst üste binen async kelimesini tek ve temiz hale getirdik kanka
exports.deletePlayer = async (req, res) => {
  try {
    const { id } = req.params;
    const userRole = req.user.role; // JWT'den gelen rol
    const userTeam = req.user.responsibleTeam; // Adminin sorumlu olduğu takım

    // 1. Silinmek istenen oyuncuyu veritabanında bulalım
    const player = await Player.findById(id);
    if (!player) {
      return res
        .status(404)
        .json({ error: "Silinmek istenen sporcu kaydı sistemde bulunamadı." });
    }

    // 2. RESMİ YETKİ KONTROLÜ (GÜVENLİK DUVARI):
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

    // 3. Yetki kontrolü başarılıysa oyuncuyu tamamen uçur kanka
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
// VERİTABANINDAKİ BENZERSİZ TAKIMLARI GETİR
exports.getDistinctTeams = async (req, res) => {
  try {
    // MongoDB'nin distinct özelliği sayesinde oyuncular tablosundaki tüm benzersiz takımları çekeriz
    const teams = await Player.distinct("team");
    res.status(200).json(teams);
  } catch (error) {
    console.error("Takımlar getirilemedi:", error);
    res.status(500).json({ error: "Takım listesi alınamadı." });
  }
};
