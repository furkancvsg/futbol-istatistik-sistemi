const mongoose = require("mongoose");

const teamSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true },
  apiId: { type: Number, index: true }, // API-Football takım kimliği (elle eklenenlerde boş)
  o: { type: Number, default: 0 }, // Oynadığı Maç
  g: { type: Number, default: 0 }, // Galibiyet
  b: { type: Number, default: 0 }, // Beraberlik
  m: { type: Number, default: 0 }, // Mağlubiyet
  ag: { type: Number, default: 0 }, // Atılan Gol
  yg: { type: Number, default: 0 }, // Yenilen Gol
  av: { type: Number, default: 0 }, // Averaj
  p: { type: Number, default: 0 }, // Puan
});

module.exports = mongoose.model("Team", teamSchema);
