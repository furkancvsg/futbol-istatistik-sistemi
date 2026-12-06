const express = require("express");
const router = express.Router();
const authController = require("../controllers/authController");
const authMiddleware = require("../middlewares/authMiddleware");
const requireRole = require("../middlewares/requireRole");

// Herkese açık: kayıt ve giriş
router.post("/register", authController.register);
router.post("/login", authController.login);

// Giriş yapmış her kullanıcı: kendi bilgileri ve yöneticilik başvurusu
router.get("/me", authMiddleware, authController.getMe);
router.post(
  "/send-panel-request",
  authMiddleware,
  authController.sendPanelRequest,
);

// Sadece Kurucu Admin: başvuruları ve yöneticileri yönetme
const onlyFounder = [authMiddleware, requireRole("Kurucu Admin")];

router.get("/pending-admins", onlyFounder, authController.getPendingAdmins);
router.put("/approve-admin/:userId", onlyFounder, authController.approveAdmin);
router.put("/reject-admin/:userId", onlyFounder, authController.rejectAdmin);
router.get("/active-admins", onlyFounder, authController.getActiveAdmins);
router.put(
  "/update-admin-team/:userId",
  onlyFounder,
  authController.updateAdminTeam,
);
router.delete("/remove-admin/:userId", onlyFounder, authController.removeAdmin);

module.exports = router;
