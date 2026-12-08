const mongoose = require("mongoose");

const playerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    team: { type: String, required: true },
    position: {
      type: String,
      enum: ["Kaleci", "Defans", "Bek", "Orta Saha", "Kanat", "Forvet"],
      required: true,
    },
    // Default: 0 kısıtlamaları kaldırıldı ki girilmeyen alanlar DB'ye null gitsin ve frontend "Veri Yok" diyebilsin kanka!
    totalMatches: { type: Number, required: false },
    starts11: { type: Number, required: false },
    goals: { type: Number, required: false },
    assists: { type: Number, required: false },
    xG: { type: Number, required: false },
    dribbles: { type: Number, required: false },
    crosses: { type: Number, required: false },
    keyPasses: { type: Number, required: false },
    passAccuracy: { type: Number, required: false },
    shotsOnTarget: { type: Number, required: false },
    headerShots: { type: Number, required: false },
    foulsCommitted: { type: Number, required: false },
    tackles: { type: Number, required: false },
    interceptions: { type: Number, required: false },
    duelsWon: { type: Number, required: false },
    ballRecoveries: { type: Number, required: false },
    longPassAccuracy: { type: Number, required: false },
    blockedShots: { type: Number, required: false },
    saves: { type: Number, required: false },
    cleanSheets: { type: Number, required: false },
    goalsConceded: { type: Number, required: false },
  },
  { timestamps: true },
);

module.exports = mongoose.model("Player", playerSchema);
