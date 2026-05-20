const mongoose = require("mongoose");

const playerSchema = new mongoose.Schema({
  name: { type: String, required: true },
  team: { type: String, required: true },
  position: {
    type: String,
    enum: ["Kaleci", "Defans", "Orta Saha", "Forvet"],
    required: true,
  },
  // Hücum İstatistikleri (Forvet & Orta Saha)
  goals: { type: Number, default: 0 },
  assists: { type: Number, default: 0 },
  xG: { type: Number, default: 0 },

  // Oyun Kurma İstatistikleri (Orta Saha)
  keyPasses: { type: Number, default: 0 },
  passAccuracy: { type: Number, default: 0 }, // Örn: 85.5

  // Savunma İstatistikleri (Defans)
  tackles: { type: Number, default: 0 },
  interceptions: { type: Number, default: 0 },

  // Kaleci İstatistikleri (Kaleci)
  saves: { type: Number, default: 0 },
  cleanSheets: { type: Number, default: 0 },
});

module.exports = mongoose.model("Player", playerSchema);
