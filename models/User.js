const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
  username: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  role: {
    type: String,
    enum: ["Kullanıcı", "Admin", "Kurucu Admin"],
    default: "Kullanıcı",
  },
  adminRequested: { type: Boolean, default: false },
  adminApproved: { type: Boolean, default: false },
  // YENİ: Başvuru gerekçesini tutacak alan
  adminReason: { type: String, default: "" },
});

module.exports = mongoose.model("User", userSchema);
