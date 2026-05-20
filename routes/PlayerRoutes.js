const express = require("express");
const router = express.Router();
const playerController = require("../controllers/playerController");
const teamController = require("../controllers/teamController");
const authMiddleware = require("../middlewares/authMiddleware");

// Futbolcu Listeleme
router.get("/", playerController.getAllPlayers);

// Futbolcu Ekleme
router.post("/", playerController.createPlayer);

// Futbolcu Güncelleme
router.put("/:id", playerController.updatePlayer);

// Futbolcu Silme
router.delete("/:id", playerController.deletePlayer);

// Veritabanındaki benzersiz takımları getiren rota
router.get("/distinct-teams", playerController.getDistinctTeams);

router.get("/teams", teamController.getAllTeams);
router.post("/teams", authMiddleware, teamController.createTeam); // authMiddleware ile koruyoruz
router.delete("/teams/:teamId", authMiddleware, teamController.deleteTeam);
module.exports = router;
