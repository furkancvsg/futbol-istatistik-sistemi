const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
  username: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  role: {
    type: String,
    enum: ["Kullanıcı", "Admin", "Süper Admin", "Kurucu Admin"],
    default: "Kullanıcı",
  },
  responsibleTeam: { type: String, default: "" }, // Örn: "Galatasaray", "Fenerbahçe" veya boş (Süper Admin için)
  adminRequested: { type: Boolean, default: false },
  adminApproved: { type: Boolean, default: false },
  adminReason: { type: String, default: "" },
});

module.exports = mongoose.model("User", userSchema);
