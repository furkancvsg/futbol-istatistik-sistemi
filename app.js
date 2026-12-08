require("dotenv").config();

// Gerekli ortam değişkenleri yoksa sunucu hiç başlamasın (bkz. .env.example)
if (!process.env.JWT_SECRET) {
  console.error("JWT_SECRET tanımlı değil. .env dosyanızı kontrol edin.");
  process.exit(1);
}
const express = require("express");
const mongoose = require("mongoose");
const path = require("path");
// Swagger (API dokümantasyonu)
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
        "Süper Lig takımları ve oyuncu performans takip sistemi API'si. Korunan uçlar için önce /api/auth/login ile token alın, sonra sağ üstteki Authorize butonuna yapıştırın.",
    },
    components: {
      securitySchemes: {
        bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
      },
    },
    servers: [
      {
        url: `http://localhost:${PORT}`,
      },
    ],
  },
  apis: [path.join(__dirname, "routes", "*.js")],
};

const swaggerDocs = swaggerJsdoc(swaggerOptions);
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerDocs));
// ------------------------

const authRoutes = require("./routes/authRoutes");
const playerRoutes = require("./routes/playerRoutes");

app.use("/api/auth", authRoutes);
app.use("/api/players", playerRoutes);

// --- VERİTABANI BAĞLANTISI ---
mongoose
  .connect(
    process.env.MONGO_URI || "mongodb://127.0.0.1:27017/futbol_kariyer_yeni_db",
  )
  .then(() => {
    console.log("MongoDB bağlantısı kuruldu.");
    console.log(`Sunucu: http://localhost:${PORT}`);
    console.log(`Swagger dokümantasyonu: http://localhost:${PORT}/api-docs`);
  })
  .catch((err) => {
    console.error("MongoDB bağlantısı kurulamadı:", err);
  });

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT);
