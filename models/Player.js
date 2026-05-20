const mongoose = require("mongoose");

const playerSchema = new mongoose.Schema({
  name: { type: String, required: true },
  team: { type: String, required: true },
  position: {
    type: String,
    enum: ["Kaleci", "Defans", "Orta Saha", "Forvet"],
    required: true,
  },
  totalMatches: { type: Number, default: 0 }, // Toplam oynadığı maç sayısı
  starts11: { type: Number, default: 0 }, // İlk 11 başladığı maç sayısı
  goals: { type: Number, default: 0 },
  assists: { type: Number, default: 0 },
  xG: { type: Number, default: 0 },
  dribbles: { type: Number, default: 0 }, // Başarılı çalım (Kanatlar için)
  crosses: { type: Number, default: 0 }, // İsabetli orta (Kanat ve Bekler için)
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
