// Mantık hatası düzeltmelerinin testleri. Veritabanı modelleri taklit edilir (mock).
process.env.JWT_SECRET = "test-secret";

jest.mock("../models/Player");
jest.mock("../models/Teams");
jest.mock("../models/User");

const httpMocks = require("node-mocks-http");
const Player = require("../models/Player");
const Team = require("../models/Teams");
const User = require("../models/User");
const playerController = require("../controllers/playerController");
const teamController = require("../controllers/teamController");
const authController = require("../controllers/authController");
const {
  oyuncuVerisiniHazirla,
  tutarlilikHatasi,
} = require("../utils/oyuncuVerisi");

const LIG = [
  { _id: "t-gs", name: "Galatasaray" },
  { _id: "t-fb", name: "Fenerbahçe" },
  { _id: "t-bjk", name: "Beşiktaş" },
];

function istek({ body = {}, params = {}, user } = {}) {
  const req = httpMocks.createRequest({ body, params });
  req.user = user;
  return req;
}

beforeEach(() => {
  jest.clearAllMocks();
  Team.find.mockResolvedValue(LIG);
  Team.findById.mockImplementation(async (id) => LIG.find((t) => t._id === id) || null);
});

describe("Oyuncu verisi doğrulama", () => {
  it("negatif değeri reddetmeli", () => {
    expect(oyuncuVerisiniHazirla({ goals: -3 }).hata).toMatch(/negatif/);
  });

  it("100'den büyük yüzdeyi reddetmeli", () => {
    expect(oyuncuVerisiniHazirla({ passAccuracy: 150 }).hata).toMatch(/100/);
  });

  it("gol sayısında ondalığı reddetmeli ama reytingde kabul etmeli", () => {
    expect(oyuncuVerisiniHazirla({ goals: 2.5 }).hata).toMatch(/tam sayı/);
    expect(oyuncuVerisiniHazirla({ rating: 7.15 }).veri.rating).toBe(7.15);
  });

  it("10'dan büyük reytingi reddetmeli", () => {
    expect(oyuncuVerisiniHazirla({ rating: 11 }).hata).toMatch(/Reyting/);
  });

  it("API'de olmayan eski alanları (xG, kafa şutu) almamalı", () => {
    const { veri } = oyuncuVerisiniHazirla({ xG: 2.5, headerShots: 3, goals: 1 }, { sadeceGelenler: true });
    expect(veri).toEqual({ goals: 1 });
  });

  it("dakika maç başına 120'yi aşamaz", () => {
    expect(tutarlilikHatasi({ totalMatches: 2, minutes: 300 })).toMatch(/Dakika/);
    expect(tutarlilikHatasi({ totalMatches: 2, minutes: 180 })).toBeNull();
  });

  it("listede olmayan alanları (_id, createdAt) atmalı", () => {
    const { veri } = oyuncuVerisiniHazirla(
      { _id: "x", createdAt: "y", goals: "4" },
      { sadeceGelenler: true },
    );
    expect(veri).toEqual({ goals: 4 });
  });

  it("11 başlama toplam maçtan büyük olamaz", () => {
    expect(tutarlilikHatasi({ totalMatches: 10, starts11: 12 })).toMatch(/11/);
    expect(tutarlilikHatasi({ totalMatches: 10, starts11: 8 })).toBeNull();
  });
});

describe("createPlayer", () => {
  const kurucu = { role: "Kurucu Admin" };

  it("forvetin isabetli şut, şut isabeti ve reyting verisini kaydetmeli", async () => {
    Player.create.mockImplementation(async (v) => v);
    const res = httpMocks.createResponse();

    await playerController.createPlayer(
      istek({
        body: {
          name: "Icardi",
          team: "Galatasaray",
          position: "Forvet",
          shotsOnTarget: "30",
          shotAccuracy: "48.5",
          rating: "7.4",
        },
        user: kurucu,
      }),
      res,
    );

    expect(res.statusCode).toBe(201);
    const kaydedilen = Player.create.mock.calls[0][0];
    expect(kaydedilen.shotsOnTarget).toBe(30);
    expect(kaydedilen.shotAccuracy).toBe(48.5);
    expect(kaydedilen.rating).toBe(7.4);
    // Elle eklenen oyuncu veri çekme komutunda korunur
    expect(kaydedilen.elleDuzenlendi).toBe(true);
  });

  it("ligde olmayan takıma oyuncu eklememeli", async () => {
    const res = httpMocks.createResponse();
    await playerController.createPlayer(
      istek({
        body: { name: "X", team: "Galatsaray", position: "Forvet" },
        user: kurucu,
      }),
      res,
    );
    expect(res.statusCode).toBe(400);
    expect(Player.create).not.toHaveBeenCalled();
  });

  it("oyuncuyu takımına kimlikle bağlamalı", async () => {
    Player.create.mockImplementation(async (v) => v);
    const res = httpMocks.createResponse();
    await playerController.createPlayer(
      istek({
        body: { name: "Dzeko", team: "fenerbahce", position: "Forvet" },
        user: { role: "Admin", responsibleTeam: "Fenerbahçe" },
      }),
      res,
    );
    expect(res.statusCode).toBe(201);
    const kaydedilen = Player.create.mock.calls[0][0];
    expect(kaydedilen.teamId).toBe("t-fb");
    expect(kaydedilen.team).toBeUndefined(); // isim veritabanına yazılmaz
    // Cevapta takım adı yine de görünür
    expect(res._getJSONData().player.team).toBe("Fenerbahçe");
  });
});

describe("updatePlayer", () => {
  it("11 başlamayı mevcut toplam maçın üstüne çıkaramamalı", async () => {
    Player.findById.mockResolvedValue({
      _id: "p1",
      teamId: "t-gs",
      totalMatches: 10,
    });
    const res = httpMocks.createResponse();
    await playerController.updatePlayer(
      istek({
        params: { id: "p1" },
        body: { starts11: 15 },
        user: { role: "Kurucu Admin" },
      }),
      res,
    );
    expect(res.statusCode).toBe(400);
    expect(Player.findByIdAndUpdate).not.toHaveBeenCalled();
  });
});

describe("Takım işlemleri", () => {
  const kurucu = { role: "Kurucu Admin" };

  it("aynı takımı farklı yazımla ikinci kez eklememeli", async () => {
    const res = httpMocks.createResponse();
    await teamController.createTeam(
      istek({ body: { name: "FENERBAHCE" }, user: kurucu }),
      res,
    );
    expect(res.statusCode).toBe(400);
  });

  it("negatif galibiyet kabul etmemeli", async () => {
    const res = httpMocks.createResponse();
    await teamController.createTeam(
      istek({ body: { name: "Samsunspor", g: -1 }, user: kurucu }),
      res,
    );
    expect(res.statusCode).toBe(400);
  });

  it("oyuncusu olan takımı silmemeli", async () => {
    Team.findById.mockResolvedValue({ _id: "t1", name: "Beşiktaş" });
    Player.countDocuments.mockResolvedValue(1);
    User.find.mockResolvedValue([]);
    const res = httpMocks.createResponse();

    await teamController.deleteTeam(
      istek({ params: { teamId: "t1" }, user: kurucu }),
      res,
    );

    expect(res.statusCode).toBe(409);
    expect(Player.countDocuments).toHaveBeenCalledWith({ teamId: "t1" });
    expect(Team.findByIdAndDelete).not.toHaveBeenCalled();
  });

  it("oyuncusu ve admini olmayan takımı silmeli", async () => {
    Team.findById.mockResolvedValue({ _id: "t1", name: "Beşiktaş" });
    Player.countDocuments.mockResolvedValue(0);
    User.find.mockResolvedValue([]);
    const res = httpMocks.createResponse();

    await teamController.deleteTeam(
      istek({ params: { teamId: "t1" }, user: kurucu }),
      res,
    );

    expect(res.statusCode).toBe(200);
    expect(Team.findByIdAndDelete).toHaveBeenCalledWith("t1");
  });
});

describe("Yetki ve kayıt", () => {
  it("onayda takım adını resmi haliyle kaydetmeli", async () => {
    const kullanici = {
      username: "ali",
      role: "Kullanıcı",
      adminRequested: true,
      responsibleTeam: "fenerbahce",
      markModified: jest.fn(),
      save: jest.fn(),
    };
    User.findById.mockResolvedValue(kullanici);
    const res = httpMocks.createResponse();

    await authController.approveAdmin(
      istek({ params: { userId: "u1" }, body: { targetRole: "Admin" } }),
      res,
    );

    expect(res.statusCode).toBe(200);
    expect(kullanici.role).toBe("Admin");
    expect(kullanici.responsibleTeam).toBe("Fenerbahçe");
  });

  it("ligde olmayan takım için Takım Admini onayı vermemeli", async () => {
    const kullanici = {
      role: "Kullanıcı",
      adminRequested: true,
      responsibleTeam: "Belirtilmedi",
      save: jest.fn(),
    };
    User.findById.mockResolvedValue(kullanici);
    const res = httpMocks.createResponse();

    await authController.approveAdmin(
      istek({ params: { userId: "u1" }, body: { targetRole: "Admin" } }),
      res,
    );

    expect(res.statusCode).toBe(400);
    expect(kullanici.role).toBe("Kullanıcı");
    expect(kullanici.save).not.toHaveBeenCalled();
  });

  it("kısa şifreyle kayıt olmamalı", async () => {
    const res = httpMocks.createResponse();
    await authController.register(
      istek({ body: { name: "ali", email: "a@b.com", password: "123" } }),
      res,
    );
    expect(res.statusCode).toBe(400);
  });

  it("aynı e-postayı büyük harfle ikinci kez kaydetmemeli", async () => {
    User.findOne.mockImplementation(async (sorgu) =>
      sorgu.email instanceof RegExp && sorgu.email.test("ali@gmail.com")
        ? { email: "ali@gmail.com" }
        : null,
    );
    const res = httpMocks.createResponse();

    await authController.register(
      istek({ body: { name: "ali2", email: "ALI@Gmail.com ", password: "123456" } }),
      res,
    );

    expect(res.statusCode).toBe(400);
    expect(res._getJSONData().error).toMatch(/zaten kayıtlı/);
  });

  it("kayıtta yöneticilik başvurusu kabul etmemeli (başvuru panelden yapılır)", async () => {
    User.findOne.mockResolvedValue(null);
    User.prototype.save = jest.fn();
    const res = httpMocks.createResponse();

    await authController.register(
      istek({
        body: {
          name: "veli",
          email: "veli@b.com",
          password: "123456",
          requestAdmin: true,
          requestedTeam: "Galatasaray",
          adminReason: "test",
        },
      }),
      res,
    );

    expect(res.statusCode).toBe(201);
    const olusan = User.mock.calls[0][0];
    expect(olusan.role).toBe("Kullanıcı");
    expect(olusan.adminRequested).toBeUndefined();
    expect(olusan.responsibleTeam).toBeUndefined();
  });
});

describe("normalizeTeam", () => {
  it("Türkçe ve diğer aksanlı harfleri aynı biçime getirmeli", () => {
    const { normalizeTeam } = require("../utils/takim");
    expect(normalizeTeam("Edin Džeko")).toBe("edindzeko");
    expect(normalizeTeam("Dušan Tadić")).toBe("dusantadic");
    expect(normalizeTeam("İstanbul Başakşehir")).toBe("istanbulbasaksehir");
  });
});

describe("register şifre tekrarı", () => {
  it("şifre tekrarı farklıysa kaydı reddetmeli", async () => {
    const authController = require("../controllers/authController");
    const res = httpMocks.createResponse();
    await authController.register(
      httpMocks.createRequest({
        body: { name: "ali", email: "ali@b.com", password: "123456", passwordConfirm: "123457" },
      }),
      res,
    );
    expect(res.statusCode).toBe(400);
    expect(res._getJSONData().error).toMatch(/aynı değil/);
  });
});

describe("Takım kimliği taşıma (takim-bagla)", () => {
  const { takimEslestir } = require("../utils/takimBagla");

  it("eski isimle bağlı oyuncuları aksan bağımsız eşleştirmeli", () => {
    const { eslesenler, eslesmeyenler } = takimEslestir(
      [
        { _id: "p1", name: "Dzeko", team: "fenerbahce" },
        { _id: "p2", name: "Icardi", team: "GALATASARAY" },
        { _id: "p3", name: "Kayıp", team: "Ligden Düşen FK" },
      ],
      LIG,
    );
    expect(eslesenler).toEqual([
      { _id: "p1", teamId: "t-fb" },
      { _id: "p2", teamId: "t-gs" },
    ]);
    expect(eslesmeyenler.map((o) => o._id)).toEqual(["p3"]);
  });
});

describe("oyuncuCiktisi", () => {
  const { oyuncuCiktisi } = require("../utils/oyuncuCiktisi");

  it("populate edilmiş takımı ad ve kimliğe ayırmalı", () => {
    const sonuc = oyuncuCiktisi({ name: "Icardi", teamId: { _id: "t-gs", name: "Galatasaray" } });
    expect(sonuc).toMatchObject({ name: "Icardi", teamId: "t-gs", team: "Galatasaray" });
  });

  it("takımı silinmiş oyuncuda team null olmalı", () => {
    expect(oyuncuCiktisi({ name: "X", teamId: null }).team).toBeNull();
  });
});
