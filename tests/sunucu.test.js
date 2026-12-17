// Sunucunun kendisi (Express app) üzerinden uçtan uca testler.
// Veritabanına bağlanılmaz: app.js testte require edildiğinde sunucu açılmaz.
process.env.JWT_SECRET = "test-secret";

const request = require("supertest");
const app = require("../app");

describe("GET /api/saglik", () => {
  it("veritabanı bağlı değilken 503 dönmeli", async () => {
    const res = await request(app).get("/api/saglik");
    expect(res.status).toBe(503);
    expect(res.body.veritabani).toBe("bagli degil");
  });
});

describe("Giriş denemesi sınırı", () => {
  it("11. hatalı girişte 429 dönmeli", async () => {
    // Eksik alanlı istek controller'a ulaşır ve 400 döner (veritabanına gitmeden)
    const dene = () => request(app).post("/api/auth/login").send({ email: "", password: "" });

    for (let i = 0; i < 10; i++) {
      const res = await dene();
      expect(res.status).toBe(400);
    }
    const res = await dene();
    expect(res.status).toBe(429);
    expect(res.body.error).toMatch(/15 dakika/);
  });
});

describe("Swagger", () => {
  it("sunucu adresi göreli olmalı (yayında da çalışsın)", async () => {
    const res = await request(app).get("/api-docs/swagger-ui-init.js");
    expect(res.status).toBe(200);
    expect(res.text).toContain('"url": "/"');
    expect(res.text).not.toContain("localhost");
  });
});
