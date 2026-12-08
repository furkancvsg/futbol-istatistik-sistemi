const Player = require("../models/Player");
const { isSameTeam, resmiTakimAdi } = require("../utils/takim");
const {
  oyuncuVerisiniHazirla,
  tutarlilikHatasi,
} = require("../utils/oyuncuVerisi");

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
    const userRole = req.user.role;
    const userTeam = req.user.responsibleTeam;

    const { veri, hata } = oyuncuVerisiniHazirla(req.body);
    if (hata) return res.status(400).json({ error: hata });

    if (!veri.name || !veri.team || !veri.position) {
      return res
        .status(400)
        .json({ error: "Oyuncu adı, takımı ve mevkisi zorunludur." });
    }

    // Oyuncu sadece ligde kayıtlı bir takıma eklenebilir; adı da takımın
    // resmi adıyla kaydedilir ("fenerbahce" -> "Fenerbahçe").
    const takim = await resmiTakimAdi(veri.team);
    if (!takim) {
      return res
        .status(400)
        .json({ error: `"${veri.team}" adında bir takım ligde kayıtlı değil.` });
    }
    veri.team = takim;

    // --- ROL BAZLI YETKİLENDİRME (RBAC) DUVARI ---
    if (userRole === "Admin" && !isSameTeam(userTeam, takim)) {
      return res.status(403).json({
        error: `Yetki Reddedildi! Siz sadece (${userTeam}) takımına oyuncu ekleyebilirsiniz. Başka takımların verisini değiştiremezsiniz! ❌`,
      });
    }

    const tutarsizlik = tutarlilikHatasi(veri);
    if (tutarsizlik) return res.status(400).json({ error: tutarsizlik });

    const newPlayer = await Player.create(veri);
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

// 3. Oyuncu Güncelle (UPDATE)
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

    // Sadece bilinen alanlar alınır; _id, createdAt gibi alanlar yok sayılır.
    const { veri, hata } = oyuncuVerisiniHazirla(req.body, {
      sadeceGelenler: true,
    });
    if (hata) return res.status(400).json({ error: hata });

    for (const alan of ["name", "team", "position"]) {
      if (alan in veri && !veri[alan]) {
        return res.status(400).json({ error: "Oyuncu adı, takımı ve mevkisi boş bırakılamaz." });
      }
    }

    if (veri.team) {
      const takim = await resmiTakimAdi(veri.team);
      if (!takim) {
        return res
          .status(400)
          .json({ error: `"${veri.team}" adında bir takım ligde kayıtlı değil.` });
      }
      veri.team = takim;
    }

    // Takım Admini sadece kendi takımının oyuncusunu güncelleyebilir ve
    // oyuncuyu başka bir takıma taşıyamaz.
    if (currentRole === "Admin") {
      const yeniTakim = veri.team || playerToUpdate.team;
      if (
        !isSameTeam(currentResponsibleTeam, playerToUpdate.team) ||
        !isSameTeam(currentResponsibleTeam, yeniTakim)
      ) {
        return res.status(403).json({
          error: `Erişim Engellendi! Yalnızca sorumlu olduğunuz (${currentResponsibleTeam}) kulübünün sporcu bilgilerini güncelleyebilirsiniz.`,
        });
      }
    }

    // Tutarlılık oyuncunun güncelleme sonrası haline göre kontrol edilir
    const eskiHali =
      typeof playerToUpdate.toObject === "function"
        ? playerToUpdate.toObject()
        : playerToUpdate;
    const tutarsizlik = tutarlilikHatasi({ ...eskiHali, ...veri });
    if (tutarsizlik) return res.status(400).json({ error: tutarsizlik });

    const updatedPlayer = await Player.findByIdAndUpdate(
      id,
      { $set: veri },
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
      if (!isSameTeam(userTeam, player.team)) {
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
