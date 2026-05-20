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
    const { name, team, position, totalMatches, starts11 } = req.body;
    const userRole = req.user.role;
    const userTeam = req.user.responsibleTeam;

    if (userRole === "Admin" && userTeam.toLowerCase() !== team.toLowerCase()) {
      return res.status(403).json({
        error: `Yetki Reddedildi! Siz sadece ${userTeam} takımını yönetebilirsiniz.`,
      });
    }

    // Yeni oyuncuyu yeni maç alanlarıyla birlikte veritabanına kaydet kanka
    const newPlayer = new Player({
      name,
      team,
      position,
      totalMatches: parseInt(totalMatches) || 0,
      starts11: parseInt(starts11) || 0,
      ...req.body, // Geri kalan gol, asist vb. alanlar otomatik gelsin kanka
    });

    await newPlayer.save();
    res.status(201).json(newPlayer);
  } catch (err) {
    console.error("Oyuncu ekleme hatası backend:", err);
    res.status(400).json({ error: "Ekleme başarısız. Verileri kontrol et." });
  }
};

exports.updatePlayer = async (req, res) => {
  try {
    const updatedPlayer = await Player.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true },
    );
    res.status(200).json(updatedPlayer);
  } catch (err) {
    res.status(400).json({ error: "Güncelleme başarısız." });
  }
};

exports.deletePlayer = async (req, res) => {
  try {
    const player = await Player.findById(req.params.id);
    if (!player) return res.status(404).json({ error: "Oyuncu bulunamadı" });

    const userRole = req.user.role;
    const userTeam = req.user.responsibleTeam;

    // Admin silmeye çalışıyorsa, oyuncunun takımı ile adminin takımı uyuşmalı
    if (
      userRole === "Admin" &&
      userTeam.toLowerCase() !== player.team.toLowerCase()
    ) {
      return res.status(403).json({
        error: `Yetki Reddedildi! Sadece ${userTeam} oyuncularını silebilirsiniz.`,
      });
    }
  } catch (err) {
    res.status(400).json({ error: "Silme işlemi başarısız." });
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
