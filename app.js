require("dotenv").config();

// Gerekli ortam değişkenleri yoksa sunucu hiç başlamasın (bkz. .env.example)
if (!process.env.JWT_SECRET) {
  console.error("JWT_SECRET tanımlı değil. .env dosyanızı kontrol edin.");
  process.exit(1);
}
const express = require("express");
const mongoose = require("mongoose");
const path = require("path");
// SWAAGER EKLEMELERİ
const swaggerUi = require("swagger-ui-express");
const swaggerJsdoc = require("swagger-jsdoc");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, "public")));

// --- SWAGGER AYARLARI ---
const swaggerOptions = {
  swaggerDefinition: {
    openapi: "3.0.0",
    info: {
      title: "Futbol İstatistik Takip API",
      version: "1.0.0",
      description:
        "Galatasaray ve Süper Lig Oyuncu Performans Takip Sistemi API Dokümantasyonu",
    },
    servers: [
      {
        url: `http://localhost:${PORT}`,
      },
    ],
  },
  apis: ["./routes/*.js"],
};

const swaggerDocs = swaggerJsdoc(swaggerOptions);
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerDocs));
// ------------------------

const authRoutes = require("./routes/authRoutes");
const playerRoutes = require("./routes/playerRoutes");

app.use("/api/auth", authRoutes);
app.use("/api/players", playerRoutes);

// --- 🛡️ TEST VERİLERİNİ VE SİSTEMİ GÜVENLE BAŞLATAN ANA FONKSİYON 🛡️ ---
async function sistemiVeVerileriHazirla() {
  try {
    const Player = require("./models/Player");
    const count = await Player.countDocuments();

    if (count === 0) {
      console.log(
        "Veritabanı boş, efsanevi Süper Lig test verileri yükleniyor... ⚽🔥",
      );

      const dummyPlayers = [
        // Forvetler
        {
          name: "Mauro Icardi",
          team: "Galatasaray",
          position: "Forvet",
          goals: 23,
          assists: 8,
          xG: 19.85,
        },
        {
          name: "Victor Osimhen",
          team: "Galatasaray",
          position: "Forvet",
          goals: 18,
          assists: 4,
          xG: 19.1,
        },
        {
          name: "Edin Dzeko",
          team: "Fenerbahçe",
          position: "Forvet",
          goals: 20,
          assists: 5,
          xG: 21.4,
        },

        // Orta Sahalar
        {
          name: "Dusan Tadic",
          team: "Fenerbahçe",
          position: "Orta Saha",
          goals: 12,
          assists: 14,
          xG: 10.5,
          keyPasses: 65,
          passAccuracy: 82.4,
        },
        {
          name: "Lucas Torreira",
          team: "Galatasaray",
          position: "Orta Saha",
          goals: 2,
          assists: 3,
          xG: 1.1,
          keyPasses: 28,
          passAccuracy: 91.2,
        },
        {
          name: "Rafa Silva",
          team: "Beşiktaş",
          position: "Orta Saha",
          goals: 14,
          assists: 7,
          xG: 12.5,
          keyPasses: 42,
          passAccuracy: 79.8,
        },

        // Defanslar
        {
          name: "Victor Nelsson",
          team: "Galatasaray",
          position: "Defans",
          tackles: 48,
          interceptions: 35,
        },
        {
          name: "Çağlar Söyüncü",
          team: "Fenerbahçe",
          position: "Defans",
          tackles: 42,
          interceptions: 39,
        },

        // Kaleciler
        {
          name: "Fernando Muslera",
          team: "Galatasaray",
          position: "Kaleci",
          saves: 92,
          cleanSheets: 15,
        },
        {
          name: "Dominik Livakovic",
          team: "Fenerbahçe",
          position: "Kaleci",
          saves: 85,
          cleanSheets: 13,
        },
      ];

      await Player.insertMany(dummyPlayers);
      console.log(
        "Efsanevi Süper Lig test verileri başarıyla MongoDB'ye yüklendi! 📋🚀",
      );
    } else {
      console.log(
        `Veritabanında halihazırda ${count} adet oyuncu kaydı var, seed atlandı. 💡`,
      );
    }
  } catch (dbErr) {
    console.error("Veritabanı başlangıç lojiğinde hata oluştu kanka:", dbErr);
  }
}

// --- 🔗 JİLET GİBİ TEMİZ VERİTABANI BAĞLANTI KATMANI ---
mongoose
  .connect(
    process.env.MONGO_URI || "mongodb://127.0.0.1:27017/futbol_kariyer_yeni_db",
  )
  .then(async () => {
    console.log("MongoDB bağlantısı başarıyla kuruldu! 🚀🔥");
    console.log(`Sunucu http://localhost:${PORT} adresinde aktif!`);
    console.log(
      `Swagger dokümantasyonu: http://localhost:${PORT}/api-docs 📊🔥`,
    );

    // 🚨 KANKA BURAYI KAPATTIK, ARTIK VERİTABANI TAMAMEN BOMBOŞ BAŞLAYACAK:
    // await sistemiVeVerileriHazirla();
    console.log(
      "Otomatik veri yükleme (Seed) devredışı bırakıldı, veritabanı Furkan kankamın kontrolünde! 🛡️⚽",
    );
  })
  .catch((err) => {
    console.error("MongoDB bağlantısı kurulurken patladık kanka! ❌", err);
  });

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  // Dinleme logu yukarıda senkronize edildi
});
