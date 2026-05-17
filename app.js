const express = require("express");
const mongoose = require("mongoose");
const path = require("path");
// SWAAGER EKLEMELERİ
const swaggerUi = require("swagger-ui-express");
const swaggerJsdoc = require("swagger-jsdoc");
require("dotenv").config();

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
  apis: ["./routes/*.js"], // Rotalar klasöründeki dosyalardan dökümantasyonu oku diyeceğiz
};

const swaggerDocs = swaggerJsdoc(swaggerOptions);
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerDocs));
// ------------------------

const authRoutes = require("./routes/authRoutes");
const playerRoutes = require("./routes/playerRoutes");

app.use("/api/auth", authRoutes);
app.use("/api/players", playerRoutes);

mongoose
  .connect(process.env.MONGO_URI)
  .then(async () => {
    console.log("MongoDB bulut bağlantısı başarıyla kuruldu! 🚀🔥");
    // İşte aradığın o efsanevi loglama satırı buraya geldi kanka:
    console.log(`Sunucu http://localhost:${PORT} adresinde aktif!`);
    console.log(
      `Swagger dokümantasyonu: http://localhost:${PORT}/api-docs 📊🔥`,
    );

    // Seed Data
    const Player = require("./models/Player");
    const count = await Player.countDocuments();
    if (count === 0) {
      const dummyPlayers = [
        {
          name: "Mauro Icardi",
          team: "Galatasaray",
          goals: 23,
          assists: 8,
          xG: 19.85,
        },
        {
          name: "Edin Dzeko",
          team: "Fenerbahçe",
          goals: 20,
          assists: 5,
          xG: 21.4,
        },
        {
          name: "Barış Alper Yılmaz",
          team: "Galatasaray",
          goals: 11,
          assists: 9,
          xG: 8.2,
        },
        {
          name: "Rafa Silva",
          team: "Beşiktaş",
          goals: 14,
          assists: 7,
          xG: 12.5,
        },
        {
          name: "Victor Osimhen",
          team: "Galatasaray",
          goals: 18,
          assists: 4,
          xG: 19.1,
        },
        {
          name: "Dusan Tadic",
          team: "Fenerbahçe",
          goals: 12,
          assists: 14,
          xG: 10.5,
        },
      ];
      await Player.insertMany(dummyPlayers);
      console.log(
        "Efsanevi Süper Lig test verileri başarıyla MongoDB'ye yüklendi! ⚽🔥",
      );
    }
  })
  .catch((err) => console.error("MongoDB bağlantı hatası:", err));

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  // Loglama yukarıda garantiye alındı
});
