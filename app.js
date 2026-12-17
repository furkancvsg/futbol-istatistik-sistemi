require("dotenv").config();

const uretimde = process.env.NODE_ENV === "production";

// Gerekli ortam değişkenleri yoksa sunucu hiç başlamasın (bkz. .env.example)
if (!process.env.JWT_SECRET) {
  console.error("JWT_SECRET tanımlı değil. .env dosyanızı kontrol edin.");
  process.exit(1);
}
// Yayındayken yerel MongoDB'ye düşmek yerine açıkça hata verilsin
if (uretimde && !process.env.MONGO_URI) {
  console.error("MONGO_URI tanımlı değil. Yayın ortamında MongoDB Atlas adresi zorunludur.");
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

// Render gibi platformlarda istek bir vekil sunucudan geçer. Bu ayar olmadan
// giriş denemesi sınırı tüm ziyaretçileri tek bir IP sanır.
app.set("trust proxy", 1);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, "public")));
// Grafik kütüphanesi CDN yerine npm paketinden sunulur (sürüm package.json'da sabit)
app.use(
  "/vendor/chart.js",
  express.static(path.join(__dirname, "node_modules", "chart.js", "dist")),
);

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
    // Göreli adres: Swagger hem localhost'ta hem yayındaki sitede doğru sunucuya istek atar
    servers: [{ url: "/" }],
  },
  apis: [path.join(__dirname, "routes", "*.js")],
};

const swaggerDocs = swaggerJsdoc(swaggerOptions);
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerDocs));
// ------------------------

const authRoutes = require("./routes/authRoutes");
const playerRoutes = require("./routes/playerRoutes");
const saglikRoutes = require("./routes/saglikRoutes");

app.use("/api/auth", authRoutes);
app.use("/api/players", playerRoutes);
app.use("/api/saglik", saglikRoutes);

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// --- SUNUCUYU BAŞLAT ---
// Testler app'i require ettiğinde sunucu açılmaz ve veritabanına bağlanılmaz.
if (require.main === module) {
  mongoose
    .connect(
      process.env.MONGO_URI || "mongodb://127.0.0.1:27017/futbol_kariyer_yeni_db",
    )
    .then(async () => {
      console.log("MongoDB bağlantısı kuruldu.");
      // Eski veritabanlarında oyuncular takıma isimle bağlı olabilir
      const eski = await mongoose.connection.db
        .collection("players")
        .countDocuments({ teamId: { $exists: false } });
      if (eski > 0) {
        console.warn(
          `UYARI: ${eski} oyuncu takımına kimlikle bağlı değil. Düzeltmek için: npm run takim-bagla -- --evet`,
        );
      }
    })
    .catch((err) => {
      console.error("MongoDB bağlantısı kurulamadı:", err.message);
      // Yayında bağlantı yoksa süreç kapansın; Render yeniden başlatır
      if (uretimde) process.exit(1);
    });

  app.listen(PORT, () => {
    console.log(`Sunucu: http://localhost:${PORT}`);
    console.log(`Swagger dokümantasyonu: http://localhost:${PORT}/api-docs`);
  });
}

module.exports = app;
