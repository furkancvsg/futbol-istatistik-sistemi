const express = require("express");
const router = express.Router();
const authController = require("../controllers/authController");
const authMiddleware = require("../middlewares/authMiddleware");

router.post("/register", authController.register);
router.post("/login", authController.login);
router.get("/pending-admins", authController.getPendingAdmins);
router.put("/approve-admin/:userId", authController.approveAdmin);
router.put("/reject-admin/:userId", authController.rejectAdmin);
router.get("/active-admins", authController.getActiveAdmins);
router.put("/update-admin-team/:userId", authController.updateAdminTeam);
router.delete("/remove-admin/:userId", authController.removeAdmin);
router.post(
  "/send-panel-request",
  authMiddleware,
  authController.sendPanelRequest,
);
module.exports = router;
