const express = require("express");
const mongoose = require("mongoose");
const router = express.Router();

/**
 * @swagger
 * tags:
 *   - name: Sistem
 *     description: Sunucu durumu
 * /api/saglik:
 *   get:
 *     tags: [Sistem]
 *     summary: Sunucu ve veritabanı bağlantısının durumu (Render sağlık kontrolü)
 *     responses:
 *       200:
 *         description: Sunucu ayakta ve veritabanına bağlı
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 durum: { type: string, example: ok }
 *                 veritabani: { type: string, example: bagli }
 *       503: { description: Veritabanı bağlantısı yok }
 */
router.get("/", (req, res) => {
  // readyState 1 = bağlı
  const bagli = mongoose.connection.readyState === 1;
  res.status(bagli ? 200 : 503).json({
    durum: bagli ? "ok" : "hata",
    veritabani: bagli ? "bagli" : "bagli degil",
  });
});

module.exports = router;
