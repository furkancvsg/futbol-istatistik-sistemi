const express = require("express");
const router = express.Router();
const playerController = require("../controllers/playerController");
const teamController = require("../controllers/teamController");
const authMiddleware = require("../middlewares/authMiddleware");
const requireRole = require("../middlewares/requireRole");

/**
 * @swagger
 * tags:
 *   - name: Oyuncular
 *     description: Oyuncu istatistikleri
 *   - name: Takımlar
 *     description: Puan tablosu
 * components:
 *   schemas:
 *     Oyuncu:
 *       type: object
 *       required: [name, team, position]
 *       properties:
 *         name: { type: string, example: Deneme Oyuncu }
 *         team: { type: string, description: "Ligde kayıtlı bir takımın adı. Sunucu bunu takımın kimliğine çevirip teamId olarak saklar", example: Galatasaray }
 *         teamId: { type: string, readOnly: true, description: Takımın kimliği (Team._id) }
 *         position: { type: string, enum: [Kaleci, Stoper, Bek, Defans, Defansif Orta Saha, Orta Saha, Ofansif Orta Saha, Kanat, Forvet], example: Forvet, description: "Maç kadrolarındaki saha konumundan bulunur ya da admin seçer; kadro verisi yoksa API'nin kaba mevkisi" }
 *         apiMevki: { type: string, readOnly: true, enum: [Kaleci, Defans, Orta Saha, Forvet], description: API'nin verdiği kaba mevki }
 *         mevkiSayilari: { type: object, readOnly: true, additionalProperties: { type: integer }, example: { Bek: 12, Stoper: 3 }, description: Maç kadrolarına göre hangi mevkide kaç maç ilk 11'de başladığı }
 *         totalMatches: { type: integer, minimum: 0, nullable: true, example: 10 }
 *         starts11: { type: integer, minimum: 0, nullable: true, example: 8, description: totalMatches'tan büyük olamaz }
 *         minutes: { type: integer, minimum: 0, nullable: true, example: 720, description: Maç başına en fazla 120 }
 *         rating: { type: number, minimum: 0, maximum: 10, nullable: true, example: 7.12, description: Ortalama maç reytingi }
 *         goals: { type: integer, minimum: 0, nullable: true, example: 3 }
 *         assists: { type: integer, minimum: 0, nullable: true }
 *         shotsOnTarget: { type: integer, minimum: 0, nullable: true }
 *         shotAccuracy: { type: number, minimum: 0, maximum: 100, nullable: true, description: İsabetli şut / toplam şut }
 *         dribbles: { type: integer, minimum: 0, nullable: true }
 *         keyPasses: { type: integer, minimum: 0, nullable: true }
 *         passAccuracy: { type: number, minimum: 0, maximum: 100, nullable: true }
 *         duelsWon: { type: number, minimum: 0, maximum: 100, nullable: true }
 *         tackles: { type: integer, minimum: 0, nullable: true }
 *         interceptions: { type: integer, minimum: 0, nullable: true }
 *         foulsCommitted: { type: integer, minimum: 0, nullable: true }
 *         saves: { type: integer, minimum: 0, nullable: true }
 *         goalsConceded: { type: integer, minimum: 0, nullable: true }
 *         yellowCards: { type: integer, minimum: 0, nullable: true }
 *         redCards: { type: integer, minimum: 0, nullable: true }
 *     Takim:
 *       type: object
 *       properties:
 *         _id: { type: string }
 *         name: { type: string }
 *         o: { type: integer, description: Oynanan maç }
 *         g: { type: integer, description: Galibiyet }
 *         b: { type: integer, description: Beraberlik }
 *         m: { type: integer, description: Mağlubiyet }
 *         ag: { type: integer, description: Atılan gol }
 *         yg: { type: integer, description: Yenilen gol }
 *         av: { type: integer, description: Averaj }
 *         p: { type: integer, description: Puan }
 */

/**
 * @swagger
 * /api/players:
 *   get:
 *     tags: [Oyuncular]
 *     summary: Tüm oyuncular
 *     responses:
 *       200:
 *         description: Oyuncu listesi
 *         content:
 *           application/json:
 *             schema: { type: array, items: { $ref: '#/components/schemas/Oyuncu' } }
 */
router.get("/", playerController.getAllPlayers);

/**
 * @swagger
 * /api/players/teams:
 *   get:
 *     tags: [Takımlar]
 *     summary: Puan tablosu (puan, averaj ve atılan gole göre sıralı)
 *     responses:
 *       200:
 *         description: Takım listesi
 *         content:
 *           application/json:
 *             schema: { type: array, items: { $ref: '#/components/schemas/Takim' } }
 */
router.get("/teams", teamController.getAllTeams);

// Oyuncu işlemleri: Takım Admini, Süper Admin ve Kurucu Admin.
// Takım Admini'nin sadece kendi takımında işlem yapabilmesi controller'da kontrol edilir.
const anyAdmin = [
  authMiddleware,
  requireRole("Admin", "Süper Admin", "Kurucu Admin"),
];

/**
 * @swagger
 * /api/players:
 *   post:
 *     tags: [Oyuncular]
 *     summary: Oyuncu ekler (Takım Admini sadece kendi takımına)
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content: { application/json: { schema: { $ref: '#/components/schemas/Oyuncu' } } }
 *     responses:
 *       201: { description: Oyuncu eklendi }
 *       400: { description: Eksik veya geçersiz veri, ligde olmayan takım }
 *       401: { description: Giriş yapılmamış }
 *       403: { description: Yetki yok ya da başka takım }
 */
router.post("/", anyAdmin, playerController.createPlayer);

/**
 * @swagger
 * /api/players/{id}:
 *   put:
 *     tags: [Oyuncular]
 *     summary: Oyuncuyu günceller; sadece gönderilen alanlar değişir
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     requestBody:
 *       content: { application/json: { schema: { $ref: '#/components/schemas/Oyuncu' } } }
 *     responses:
 *       200: { description: Güncellendi }
 *       400: { description: Geçersiz veri }
 *       403: { description: Takım Admini başka takımın oyuncusunu güncelleyemez ya da taşıyamaz }
 *       404: { description: Oyuncu bulunamadı }
 *   delete:
 *     tags: [Oyuncular]
 *     summary: Oyuncuyu siler
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: Silindi }
 *       403: { description: Takım Admini başka takımın oyuncusunu silemez }
 *       404: { description: Oyuncu bulunamadı }
 */
router.put("/:id", anyAdmin, playerController.updatePlayer);
router.delete("/:id", anyAdmin, playerController.deletePlayer);

// Takım ekleme/silme: sadece Süper Admin ve Kurucu Admin
const seniorAdmin = [authMiddleware, requireRole("Süper Admin", "Kurucu Admin")];

/**
 * @swagger
 * /api/players/teams:
 *   post:
 *     tags: [Takımlar]
 *     summary: Lige takım ekler; oynanan maç, averaj ve puan otomatik hesaplanır
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name]
 *             properties:
 *               name: { type: string, example: Samsunspor }
 *               g: { type: integer, minimum: 0 }
 *               b: { type: integer, minimum: 0 }
 *               m: { type: integer, minimum: 0 }
 *               ag: { type: integer, minimum: 0 }
 *               yg: { type: integer, minimum: 0 }
 *     responses:
 *       201: { description: Takım eklendi }
 *       400: { description: Geçersiz değer ya da takım zaten var }
 *       403: { description: Süper Admin veya Kurucu Admin değil }
 */
router.post("/teams", seniorAdmin, teamController.createTeam);

/**
 * @swagger
 * /api/players/teams/{teamId}:
 *   delete:
 *     tags: [Takımlar]
 *     summary: Takımı ligden çıkarır; oyuncusu veya admini varsa silinmez
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: teamId, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: Silindi }
 *       403: { description: Süper Admin veya Kurucu Admin değil }
 *       404: { description: Takım bulunamadı }
 *       409: { description: Takımın oyuncusu veya admini var }
 */
router.delete("/teams/:teamId", seniorAdmin, teamController.deleteTeam);

module.exports = router;
