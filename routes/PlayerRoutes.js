const express = require("express");
const router = express.Router();
const playerController = require("../controllers/playerController");
const teamController = require("../controllers/teamController");

// ÇOK KRİTİK ADIM: Eksik olan authMiddleware bileşenini buraya dahil ediyoruz kanka
const authMiddleware = require("../middlewares/authMiddleware");

// 1. Genel Rotalar (Giriş Yapmayan Herkes Görebilir)
router.get("/", playerController.getAllPlayers);
router.get("/teams", teamController.getAllTeams);

// 2. Korunan Rotalar (Sadece Giriş Yapmış Yetkili Adminler İşlem Yapabilir)
// Araya authMiddleware çaktık ki req.user nesnesi dolsun, sistem 'role' okurken patlamasın bro!
router.post("/", authMiddleware, playerController.createPlayer);
router.put("/:id", authMiddleware, playerController.updatePlayer);
router.delete("/:id", authMiddleware, playerController.deletePlayer);

// 3. Dinamik Takım Yönetim Rotaları (Süreç Yönetimi)
router.post("/teams", authMiddleware, teamController.createTeam);
router.delete("/teams/:teamId", authMiddleware, teamController.deleteTeam);

module.exports = router;
