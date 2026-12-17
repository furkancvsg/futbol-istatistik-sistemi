const express = require("express");
const router = express.Router();
const authController = require("../controllers/authController");
const authMiddleware = require("../middlewares/authMiddleware");
const requireRole = require("../middlewares/requireRole");
const { girisSiniri, kayitSiniri } = require("../middlewares/denemeSiniri");

/**
 * @swagger
 * tags:
 *   - name: Kimlik
 *     description: Kayıt, giriş ve kullanıcının kendi bilgileri
 *   - name: Yönetici Başvuruları
 *     description: Adminlik başvurusu ve Kurucu Admin işlemleri
 * components:
 *   schemas:
 *     Kullanici:
 *       type: object
 *       properties:
 *         _id: { type: string }
 *         username: { type: string }
 *         email: { type: string }
 *         role: { type: string, enum: [Kullanıcı, Admin, Süper Admin, Kurucu Admin] }
 *         responsibleTeam: { type: string, example: Fenerbahçe }
 *         adminRequested: { type: boolean }
 *         adminReason: { type: string }
 */

/**
 * @swagger
 * /api/auth/register:
 *   post:
 *     tags: [Kimlik]
 *     summary: Yeni kullanıcı kaydı (yöneticilik başvurusu giriş yaptıktan sonra yapılır)
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, email, password]
 *             properties:
 *               name: { type: string, example: furkan }
 *               email: { type: string, example: furkan@ornek.com }
 *               password: { type: string, minLength: 6, example: gizli123 }
 *               passwordConfirm: { type: string, description: "Şifre tekrarı; gönderilirse password ile aynı olmalı" }
 *     responses:
 *       201: { description: Kayıt oluşturuldu }
 *       400: { description: "Eksik alan, kısa şifre veya kayıtlı e-posta/kullanıcı adı" }
 *       429: { description: Bir saatte 5 kayıttan fazlası }
 */
router.post("/register", kayitSiniri, authController.register);

/**
 * @swagger
 * /api/auth/login:
 *   post:
 *     tags: [Kimlik]
 *     summary: Giriş yapar ve 1 gün geçerli JWT döndürür
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password]
 *             properties:
 *               email: { type: string }
 *               password: { type: string }
 *     responses:
 *       200:
 *         description: Giriş başarılı
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 token: { type: string }
 *                 role: { type: string }
 *                 username: { type: string }
 *                 responsibleTeam: { type: string }
 *       400: { description: E-posta veya şifre hatalı }
 *       429: { description: 15 dakikada 10 denemeden fazlası }
 */
router.post("/login", girisSiniri, authController.login);

/**
 * @swagger
 * /api/auth/me:
 *   get:
 *     tags: [Kimlik]
 *     summary: Giriş yapmış kullanıcının güncel rolü, takımı ve başvuru durumu
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         description: Kullanıcı bilgileri
 *         content: { application/json: { schema: { $ref: "#/components/schemas/Kullanici" } } }
 *       401: { description: Token yok veya geçersiz }
 */
router.get("/me", authMiddleware, authController.getMe);

/**
 * @swagger
 * /api/auth/send-panel-request:
 *   post:
 *     tags: [Yönetici Başvuruları]
 *     summary: Giriş yapmış kullanıcı adminlik başvurusu yapar
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [requestedTeam, adminReason]
 *             properties:
 *               requestedTeam: { type: string, example: Galatasaray }
 *               adminReason: { type: string }
 *     responses:
 *       200: { description: Başvuru alındı }
 *       400: { description: "Gerekçe yok, takım ligde yok, zaten yönetici ya da bekleyen başvuru var" }
 *       401: { description: Giriş yapılmamış }
 */
router.post(
  "/send-panel-request",
  authMiddleware,
  authController.sendPanelRequest,
);

// Sadece Kurucu Admin: başvuruları ve yöneticileri yönetme
const onlyFounder = [authMiddleware, requireRole("Kurucu Admin")];

/**
 * @swagger
 * /api/auth/pending-admins:
 *   get:
 *     tags: [Yönetici Başvuruları]
 *     summary: Bekleyen adminlik başvuruları (Kurucu Admin)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         description: Başvuru listesi
 *         content:
 *           application/json:
 *             schema: { type: array, items: { $ref: "#/components/schemas/Kullanici" } }
 *       401: { description: Giriş yapılmamış }
 *       403: { description: Kurucu Admin değil }
 */
router.get("/pending-admins", onlyFounder, authController.getPendingAdmins);

/**
 * @swagger
 * /api/auth/approve-admin/{userId}:
 *   put:
 *     tags: [Yönetici Başvuruları]
 *     summary: Başvuruyu Takım Admini ya da Süper Admin olarak onaylar (Kurucu Admin)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: userId, required: true, schema: { type: string } }
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               targetRole: { type: string, enum: [Admin, Süper Admin], default: Admin }
 *     responses:
 *       200: { description: Onaylandı }
 *       400: { description: "Geçersiz rol, bekleyen başvuru yok ya da başvurulan takım ligde yok" }
 *       403: { description: Kurucu Admin değil }
 *       404: { description: Kullanıcı bulunamadı }
 */
router.put("/approve-admin/:userId", onlyFounder, authController.approveAdmin);

/**
 * @swagger
 * /api/auth/reject-admin/{userId}:
 *   put:
 *     tags: [Yönetici Başvuruları]
 *     summary: Başvuruyu reddeder, hesap silinmez (Kurucu Admin)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: userId, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: Reddedildi }
 *       403: { description: Kurucu Admin değil }
 *       404: { description: Bekleyen başvuru yok }
 */
router.put("/reject-admin/:userId", onlyFounder, authController.rejectAdmin);

/**
 * @swagger
 * /api/auth/active-admins:
 *   get:
 *     tags: [Yönetici Başvuruları]
 *     summary: Aktif Takım Adminleri ve Süper Adminler (Kurucu Admin)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         description: Yönetici listesi
 *         content:
 *           application/json:
 *             schema: { type: array, items: { $ref: "#/components/schemas/Kullanici" } }
 *       403: { description: Kurucu Admin değil }
 */
router.get("/active-admins", onlyFounder, authController.getActiveAdmins);

/**
 * @swagger
 * /api/auth/update-admin-team/{userId}:
 *   put:
 *     tags: [Yönetici Başvuruları]
 *     summary: Yöneticinin takımını değiştirir, boş takım Süper Admin yapar (Kurucu Admin)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: userId, required: true, schema: { type: string } }
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               newTeam: { type: string, description: "Ligde kayıtlı takım; boş bırakılırsa Süper Admin" }
 *     responses:
 *       200: { description: Güncellendi }
 *       400: { description: Takım ligde yok }
 *       403: { description: Kurucu Admin değil }
 *       404: { description: Aktif yönetici bulunamadı }
 */
router.put(
  "/update-admin-team/:userId",
  onlyFounder,
  authController.updateAdminTeam,
);

/**
 * @swagger
 * /api/auth/remove-admin/{userId}:
 *   delete:
 *     tags: [Yönetici Başvuruları]
 *     summary: Yöneticinin yetkisini kaldırır, hesap Kullanıcı olur (Kurucu Admin)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: userId, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: Yetki kaldırıldı }
 *       403: { description: Kurucu Admin değil }
 *       404: { description: Aktif yönetici bulunamadı }
 */
router.delete("/remove-admin/:userId", onlyFounder, authController.removeAdmin);

module.exports = router;
