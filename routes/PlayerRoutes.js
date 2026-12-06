const express = require("express");
const router = express.Router();
const playerController = require("../controllers/playerController");
const teamController = require("../controllers/teamController");
const authMiddleware = require("../middlewares/authMiddleware");

// 1. Genel Veri Rotaları
router.get("/", playerController.getAllPlayers);
router.get("/teams", teamController.getAllTeams);

// 2. Oyuncu Manipülasyon Rotaları
router.post("/", authMiddleware, playerController.createPlayer);
router.put("/:id", authMiddleware, playerController.updatePlayer);
router.delete("/:id", authMiddleware, playerController.deletePlayer);

// 3. Dinamik Takım Yönetim Rotaları
router.post("/teams", authMiddleware, teamController.createTeam);
router.delete("/teams/:teamId", authMiddleware, teamController.deleteTeam);

module.exports = router;
