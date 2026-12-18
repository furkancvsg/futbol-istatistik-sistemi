const Player = require("../models/Player");
const { isSameTeam, takimBul, takimAdi } = require("../utils/takim");
const {
  oyuncuVerisiniHazirla,
  tutarlilikHatasi,
} = require("../utils/oyuncuVerisi");
const { oyuncuCiktisi } = require("../utils/oyuncuCiktisi");

// 1. Tüm Futbolcuları Listele (READ)
exports.getAllPlayers = async (req, res) => {
  try {
    // Takım adı, teamId üzerinden Team koleksiyonundan doldurulur
    const players = await Player.find().populate("teamId", "name").lean();
    res.status(200).json(players.map((p) => oyuncuCiktisi(p)));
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

    // Oyuncu sadece ligde kayıtlı bir takıma eklenebilir ve takımına
    // kimliğiyle bağlanır ("fenerbahce" -> Fenerbahçe takımının _id'si).
    const takim = await takimBul(veri.team);
    if (!takim) {
      return res
        .status(400)
        .json({ error: `"${veri.team}" adında bir takım ligde kayıtlı değil.` });
    }
    delete veri.team;
    veri.teamId = takim._id;

    // --- ROL BAZLI YETKİLENDİRME (RBAC) DUVARI ---
    if (userRole === "Admin" && !isSameTeam(userTeam, takim.name)) {
      return res.status(403).json({
        error: `Yetki Reddedildi! Siz sadece (${userTeam}) takımına oyuncu ekleyebilirsiniz. Başka takımların verisini değiştiremezsiniz! ❌`,
      });
    }

    const tutarsizlik = tutarlilikHatasi(veri);
    if (tutarsizlik) return res.status(400).json({ error: tutarsizlik });

    const newPlayer = await Player.create({ ...veri, elleDuzenlendi: true, mevkiTahmini: false });
    return res.status(201).json({
      message: "Oyuncu başarıyla eklendi! 📋",
      player: oyuncuCiktisi(newPlayer, takim.name),
    });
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

    const mevcutTakimAdi = await takimAdi(playerToUpdate.teamId);
    let yeniTakimAdi = mevcutTakimAdi;

    if (veri.team) {
      const takim = await takimBul(veri.team);
      if (!takim) {
        return res
          .status(400)
          .json({ error: `"${veri.team}" adında bir takım ligde kayıtlı değil.` });
      }
      delete veri.team;
      veri.teamId = takim._id;
      yeniTakimAdi = takim.name;
    }

    // Takım Admini sadece kendi takımının oyuncusunu güncelleyebilir ve
    // oyuncuyu başka bir takıma taşıyamaz.
    if (currentRole === "Admin") {
      if (
        !isSameTeam(currentResponsibleTeam, mevcutTakimAdi) ||
        !isSameTeam(currentResponsibleTeam, yeniTakimAdi)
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

    // Admin mevkiyi kendisi seçtiyse artık tahmin değildir
    if ("position" in veri) veri.mevkiTahmini = false;

    const updatedPlayer = await Player.findByIdAndUpdate(
      id,
      { $set: { ...veri, elleDuzenlendi: true } }, // veri çekme komutu artık ezmez
      { returnDocument: "after", runValidators: true },
    );

    res.status(200).json({
      message: "Oyuncu bilgileri başarıyla güncellendi.",
      player: oyuncuCiktisi(updatedPlayer, yeniTakimAdi),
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
      if (!isSameTeam(userTeam, await takimAdi(player.teamId))) {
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
