const express = require("express");
const router = express.Router();
const playerController = require("../controllers/playerController");
const teamController = require("../controllers/teamController");
const authMiddleware = require("../middlewares/authMiddleware");
const requireRole = require("../middlewares/requireRole");

// 1. Genel Rotalar (Giriş yapmayan herkes görebilir)
router.get("/", playerController.getAllPlayers);
router.get("/teams", teamController.getAllTeams);

// 2. Oyuncu işlemleri: Takım Admini, Süper Admin ve Kurucu Admin.
// Takım Admini'nin sadece kendi takımında işlem yapabilmesi controller'da kontrol edilir.
const anyAdmin = [
  authMiddleware,
  requireRole("Admin", "Süper Admin", "Kurucu Admin"),
];

router.post("/", anyAdmin, playerController.createPlayer);
router.put("/:id", anyAdmin, playerController.updatePlayer);
router.delete("/:id", anyAdmin, playerController.deletePlayer);

// 3. Takım ekleme/silme: sadece Süper Admin ve Kurucu Admin
const seniorAdmin = [authMiddleware, requireRole("Süper Admin", "Kurucu Admin")];

router.post("/teams", seniorAdmin, teamController.createTeam);
router.delete("/teams/:teamId", seniorAdmin, teamController.deleteTeam);

module.exports = router;
