const playerController = require("../controllers/playerController");
const Player = require("../models/Player");
const httpMocks = require("node-mocks-http");

// Gerçek veritabanına bağlanmadan test yapmak için Player modelini taklit ediyoruz (Mocking)
jest.mock("../models/Player");
jest.mock("../models/Teams");
const Team = require("../models/Teams");

// Oyuncunun takımı ligdeki takımlarla karşılaştırıldığı için sahte bir lig
beforeEach(() => {
  Team.find.mockResolvedValue([
    { name: "Galatasaray" },
    { name: "Fenerbahçe" },
  ]);
});

describe("Player Controller Testleri", () => {
  it("getAllPlayers - Tüm futbolcuları başarıyla getirmeli ve 200 dönmeli", async () => {
    // 1. Hazırlık: Veritabanından geliyormuş gibi yapacak sahte futbolcu listesi
    const mockPlayers = [
      { name: "Mauro Icardi", team: "Galatasaray", goals: 25, assists: 8 },
      { name: "Edin Dzeko", team: "Fenerbahçe", goals: 20, assists: 5 },
    ];

    // Modelin find metodunu, bizim sahte listemizi döndürecek şekilde ayarlıyoruz
    Player.find.mockResolvedValue(mockPlayers);

    // Sahte İstek (req) ve Cevap (res) nesneleri oluşturuyoruz
    const req = httpMocks.createRequest();
    const res = httpMocks.createResponse();

    // 2. Aksiyon: Test edeceğimiz fonksiyonu çalıştırıyoruz
    await playerController.getAllPlayers(req, res);

    // 3. Kontrol (Assertion): Sonuçlar beklediğimiz gibi mi?
    expect(res.statusCode).toBe(200); // Durum kodu 200 (Başarılı) olmalı
    expect(res._getJSONData()).toStrictEqual(mockPlayers); // Dönen veri bizim sahte listeyle aynı olmalı
    expect(Player.find).toHaveBeenCalledTimes(1); // find metodu sadece 1 kere çağrılmış olmalı
  });
});

describe("updatePlayer yetki kontrolü", () => {
  beforeEach(() => jest.clearAllMocks());

  it("Takım Admini başka takımın oyuncusunu güncelleyememeli", async () => {
    Player.findById.mockResolvedValue({ _id: "p1", team: "Fenerbahçe" });

    const req = httpMocks.createRequest({
      params: { id: "p1" },
      body: { team: "Galatasaray", goals: 99 }, // isteğe kendi takımını yazsa bile
    });
    req.user = { role: "Admin", responsibleTeam: "Galatasaray" };
    const res = httpMocks.createResponse();

    await playerController.updatePlayer(req, res);

    expect(res.statusCode).toBe(403);
    expect(Player.findByIdAndUpdate).not.toHaveBeenCalled();
  });

  it("Takım Admini kendi oyuncusunu başka takıma taşıyamamalı", async () => {
    Player.findById.mockResolvedValue({ _id: "p1", team: "Galatasaray" });

    const req = httpMocks.createRequest({
      params: { id: "p1" },
      body: { team: "Fenerbahçe" },
    });
    req.user = { role: "Admin", responsibleTeam: "Galatasaray" };
    const res = httpMocks.createResponse();

    await playerController.updatePlayer(req, res);

    expect(res.statusCode).toBe(403);
    expect(Player.findByIdAndUpdate).not.toHaveBeenCalled();
  });

  it("Takım Admini kendi takımının oyuncusunu güncelleyebilmeli", async () => {
    Player.findById.mockResolvedValue({ _id: "p1", team: "Galatasaray" });
    Player.findByIdAndUpdate.mockResolvedValue({ _id: "p1", goals: 10 });

    const req = httpMocks.createRequest({
      params: { id: "p1" },
      body: { goals: 10 },
    });
    req.user = { role: "Admin", responsibleTeam: "Galatasaray" };
    const res = httpMocks.createResponse();

    await playerController.updatePlayer(req, res);

    expect(res.statusCode).toBe(200);
    expect(Player.findByIdAndUpdate).toHaveBeenCalledTimes(1);
    // Düzenlenen oyuncu işaretlenir; veri çekme komutu artık üzerine yazmaz
    const guncelleme = Player.findByIdAndUpdate.mock.calls[0][1].$set;
    expect(guncelleme).toMatchObject({ goals: 10, elleDuzenlendi: true });
  });
});

describe("Türkçe karakterli takım isimleri", () => {
  beforeEach(() => jest.clearAllMocks());

  it("'fenerbahce' olarak kayıtlı admin 'Fenerbahçe' oyuncusunu silebilmeli", async () => {
    Player.findById.mockResolvedValue({ _id: "p2", team: "Fenerbahçe" });
    Player.findByIdAndDelete.mockResolvedValue({});

    const req = httpMocks.createRequest({ params: { id: "p2" } });
    req.user = { role: "Admin", responsibleTeam: "fenerbahce" };
    const res = httpMocks.createResponse();

    await playerController.deletePlayer(req, res);

    expect(res.statusCode).toBe(200);
    expect(Player.findByIdAndDelete).toHaveBeenCalledTimes(1);
  });
});
