const playerController = require("../controllers/playerController");
const Player = require("../models/Player");
const httpMocks = require("node-mocks-http");

// Gerçek veritabanına bağlanmadan test yapmak için Player modelini taklit ediyoruz (Mocking)
jest.mock("../models/Player");
jest.mock("../models/Teams");
const Team = require("../models/Teams");

// Oyuncunun takımı ligdeki takımlarla karşılaştırıldığı için sahte bir lig
const LIG = [
  { _id: "t-gs", name: "Galatasaray" },
  { _id: "t-fb", name: "Fenerbahçe" },
];
beforeEach(() => {
  Team.find.mockResolvedValue(LIG);
  Team.findById.mockImplementation(async (id) => LIG.find((t) => t._id === id) || null);
});

describe("Player Controller Testleri", () => {
  it("getAllPlayers - Tüm futbolcuları başarıyla getirmeli ve 200 dönmeli", async () => {
    // 1. Hazırlık: Veritabanından geliyormuş gibi yapacak sahte futbolcu listesi
    // teamId, populate ile takım kaydına dönüşmüş halde gelir
    const mockPlayers = [
      { name: "Mauro Icardi", teamId: LIG[0], goals: 25, assists: 8 },
      { name: "Edin Dzeko", teamId: LIG[1], goals: 20, assists: 5 },
    ];

    // Player.find().populate().lean() zincirini taklit ediyoruz
    const lean = jest.fn().mockResolvedValue(mockPlayers);
    const populate = jest.fn().mockReturnValue({ lean });
    Player.find.mockReturnValue({ populate });

    // Sahte İstek (req) ve Cevap (res) nesneleri oluşturuyoruz
    const req = httpMocks.createRequest();
    const res = httpMocks.createResponse();

    // 2. Aksiyon: Test edeceğimiz fonksiyonu çalıştırıyoruz
    await playerController.getAllPlayers(req, res);

    // 3. Kontrol (Assertion): Sonuçlar beklediğimiz gibi mi?
    expect(res.statusCode).toBe(200); // Durum kodu 200 (Başarılı) olmalı
    // Takım adı "team", kimliği "teamId" olarak dönmeli
    expect(res._getJSONData()).toStrictEqual([
      { name: "Mauro Icardi", teamId: "t-gs", team: "Galatasaray", goals: 25, assists: 8 },
      { name: "Edin Dzeko", teamId: "t-fb", team: "Fenerbahçe", goals: 20, assists: 5 },
    ]);
    expect(Player.find).toHaveBeenCalledTimes(1); // find metodu sadece 1 kere çağrılmış olmalı
    expect(populate).toHaveBeenCalledWith("teamId", "name");
  });
});

describe("updatePlayer yetki kontrolü", () => {
  beforeEach(() => jest.clearAllMocks());

  it("Takım Admini başka takımın oyuncusunu güncelleyememeli", async () => {
    Player.findById.mockResolvedValue({ _id: "p1", teamId: "t-fb" });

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
    Player.findById.mockResolvedValue({ _id: "p1", teamId: "t-gs" });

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
    Player.findById.mockResolvedValue({ _id: "p1", teamId: "t-gs" });
    Player.findByIdAndUpdate.mockResolvedValue({ _id: "p1", teamId: "t-gs", goals: 10 });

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
    expect(res._getJSONData().player.team).toBe("Galatasaray");
  });
});

describe("Türkçe karakterli takım isimleri", () => {
  beforeEach(() => jest.clearAllMocks());

  it("'fenerbahce' olarak kayıtlı admin 'Fenerbahçe' oyuncusunu silebilmeli", async () => {
    Player.findById.mockResolvedValue({ _id: "p2", teamId: "t-fb" });
    Player.findByIdAndDelete.mockResolvedValue({});

    const req = httpMocks.createRequest({ params: { id: "p2" } });
    req.user = { role: "Admin", responsibleTeam: "fenerbahce" };
    const res = httpMocks.createResponse();

    await playerController.deletePlayer(req, res);

    expect(res.statusCode).toBe(200);
    expect(Player.findByIdAndDelete).toHaveBeenCalledTimes(1);
  });
});

describe("Takım adı değişince", () => {
  beforeEach(() => jest.clearAllMocks());

  it("oyuncu kimlikle bağlı olduğu için yeni adla yetkilendirilmeli", async () => {
    // Takım "Besiktas"tan "Beşiktaş"a yeniden adlandırıldı; oyuncu kaydı değişmedi
    Team.findById.mockResolvedValue({ _id: "t-bjk", name: "Beşiktaş" });
    Player.findById.mockResolvedValue({ _id: "p3", teamId: "t-bjk" });
    Player.findByIdAndDelete.mockResolvedValue({});

    const req = httpMocks.createRequest({ params: { id: "p3" } });
    req.user = { role: "Admin", responsibleTeam: "Beşiktaş" };
    const res = httpMocks.createResponse();

    await playerController.deletePlayer(req, res);

    expect(res.statusCode).toBe(200);
  });
});
