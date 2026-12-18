const mongoose = require("mongoose");
const { MEVKILER } = require("../utils/oyuncuVerisi");

const playerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    // Oyuncunun takımı kimlikle bağlıdır; takım adı değişince oyuncular etkilenmez.
    // API çıktısında takım adı "team" alanıyla eklenir (bkz. utils/oyuncuCiktisi.js).
    teamId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Team",
      required: true,
      index: true,
    },
    // API-Football'dan çekilen oyuncuların kimliği (elle eklenenlerde boş)
    apiId: { type: Number, index: true },
    // Bir admin oyuncuyu elle ekleyip düzenlediyse true olur; veri çekme komutu
    // bu oyuncunun üzerine yazmaz (son söz adminde).
    elleDuzenlendi: { type: Boolean, default: false },
    position: {
      type: String,
      enum: MEVKILER,
      required: true,
    },
    // API'nin verdiği kaba mevki (Kaleci / Defans / Orta Saha / Forvet).
    // Admin detaylı mevki (ör. Bek) seçse bile API'nin söylediği burada kalır.
    apiMevki: { type: String, enum: ["Kaleci", "Defans", "Orta Saha", "Forvet"] },
    // Maç kadrolarına göre hangi mevkide kaç maç ilk 11'de başladığı
    // ({ Bek: 12, Stoper: 3 }). Mevki bunların en sıkı olur (npm run kadro-cek).
    mevkiSayilari: { type: Map, of: Number },
    // Varsayılan değer yok: girilmeyen alan null kalır ve ekranda "Veri Yok" görünür
    totalMatches: { type: Number, required: false, min: 0 },
    minutes: { type: Number, required: false, min: 0 },
    rating: { type: Number, required: false, min: 0, max: 10 },
    shotAccuracy: { type: Number, required: false, min: 0, max: 100 },
    yellowCards: { type: Number, required: false, min: 0 },
    redCards: { type: Number, required: false, min: 0 },
    // Aşağıdaki xG, crosses, headerShots, ballRecoveries, longPassAccuracy ve
    // cleanSheets API'de yok; artık kullanılmıyor, eski veriler silinmesin diye duruyor.
    starts11: { type: Number, required: false, min: 0 },
    goals: { type: Number, required: false, min: 0 },
    assists: { type: Number, required: false, min: 0 },
    xG: { type: Number, required: false, min: 0 },
    dribbles: { type: Number, required: false, min: 0 },
    crosses: { type: Number, required: false, min: 0 },
    keyPasses: { type: Number, required: false, min: 0 },
    passAccuracy: { type: Number, required: false, min: 0, max: 100 },
    shotsOnTarget: { type: Number, required: false, min: 0 },
    headerShots: { type: Number, required: false, min: 0 },
    foulsCommitted: { type: Number, required: false, min: 0 },
    tackles: { type: Number, required: false, min: 0 },
    interceptions: { type: Number, required: false, min: 0 },
    duelsWon: { type: Number, required: false, min: 0, max: 100 },
    ballRecoveries: { type: Number, required: false, min: 0 },
    longPassAccuracy: { type: Number, required: false, min: 0, max: 100 },
    saves: { type: Number, required: false, min: 0 },
    cleanSheets: { type: Number, required: false, min: 0 },
    goalsConceded: { type: Number, required: false, min: 0 },
  },
  { timestamps: true },
);

module.exports = mongoose.model("Player", playerSchema);
