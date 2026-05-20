const express = require("express");
const router = express.Router();
const authController = require("../controllers/authController");

// Giriş ve Kayıt Rotaları
router.post("/register", authController.register);
router.post("/login", authController.login);

// Kurucu Admin İçin Onay ve Reddetme Rotaları
router.get("/pending-admins", authController.getPendingAdmins);
router.put("/approve-admin/:userId", authController.approveAdmin);
router.put("/reject-admin/:userId", authController.rejectAdmin);
router.get("/active-admins", authController.getActiveAdmins);
module.exports = router;
