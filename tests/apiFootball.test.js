// API-Football cevaplarının dönüştürülmesi. Örnekler belgelerdeki yapıya göre yazıldı.
const {
  superLigiBul,
  puanTablosunuCevir,
  oyuncuyuCevir,
  pasIsabeti,
  turkceTakimAdi,
  oyuncuKarari,
} = require("../utils/apiFootball");
const {
  oyuncuVerisiniHazirla,
  tutarlilikHatasi,
  mevkiDisiAlanlariTemizle,
} = require("../utils/oyuncuVerisi");
const { isSameTeam } = require("../utils/takim");

const SUPER_LIG = 203;

function oyuncuKaydi({ id = 1, name = "M. Icardi", position = "Attacker", stats = [] } = {}) {
  return { player: { id, name }, statistics: stats };
}

function istatistik(ek = {}) {
  return {
    team: { id: 645, name: "Galatasaray" },
    league: { id: SUPER_LIG },
    games: { appearences: 12, lineups: 10, minutes: 950, rating: "7.233333", position: "Attacker" },
    shots: { total: 40, on: 22 },
    goals: { total: 9, conceded: null, assists: 3, saves: null },
    passes: { total: 300, key: 15, accuracy: 78 },
    tackles: { total: 4, blocks: null, interceptions: 2 },
    duels: { total: 80, won: 36 },
    dribbles: { attempts: 20, success: 11 },
    fouls: { drawn: 10, committed: 7 },
    cards: { yellow: 3, yellowred: 1, red: null },
    ...ek,
  };
}

describe("superLigiBul", () => {
  it("Türkiye ligleri arasından Süper Lig'i ve güncel sezonu bulmalı", () => {
    const cevap = {
      response: [
        { league: { id: 204, name: "1. Lig" }, seasons: [{ year: 2026, current: true }] },
        {
          league: { id: SUPER_LIG, name: "Süper Lig" },
          seasons: [
            { year: 2025, current: false },
            { year: 2026, current: true },
          ],
        },
      ],
    };
    expect(superLigiBul(cevap)).toEqual({
      ligId: SUPER_LIG,
      ligAdi: "Süper Lig",
      sezon: 2026,
    });
  });
});

describe("puanTablosunuCevir", () => {
  it("API satırını bizim takım alanlarımıza çevirmeli", () => {
    const cevap = {
      response: [
        {
          league: {
            standings: [
              [
                {
                  rank: 1,
                  team: { id: 645, name: "Galatasaray" },
                  points: 35,
                  goalsDiff: 20,
                  all: { played: 14, win: 11, draw: 2, lose: 1, goals: { for: 32, against: 12 } },
                },
              ],
            ],
          },
        },
      ],
    };
    expect(puanTablosunuCevir(cevap)).toEqual([
      { apiId: 645, name: "Galatasaray", apiAdi: "Galatasaray", o: 14, g: 11, b: 2, m: 1, ag: 32, yg: 12, av: 20, p: 35 },
    ]);
  });

  it("boş cevapta boş liste döndürmeli", () => {
    expect(puanTablosunuCevir({ response: [] })).toEqual([]);
  });
});

describe("oyuncuyuCevir", () => {
  it("forvet istatistiklerini eşlemeli ve ikili mücadeleyi yüzdeye çevirmeli", () => {
    const sonuc = oyuncuyuCevir(oyuncuKaydi({ stats: [istatistik()] }), SUPER_LIG);
    expect(sonuc).toMatchObject({
      apiId: 1,
      apiTeamId: 645,
      position: "Forvet",
      totalMatches: 12,
      starts11: 10,
      goals: 9,
      assists: 3,
      shotsOnTarget: 22,
      keyPasses: 15,
      passAccuracy: 78,
      duelsWon: 45, // 36 / 80
      dribbles: 11,
      foulsCommitted: 7,
      saves: null,
      minutes: 950,
      rating: 7.23, // "7.233333" -> 2 ondalık
      shotAccuracy: 55, // 22 / 40
      yellowCards: 3,
      redCards: 1, // ikinci sarıdan
    });
  });

  it("kalecide kurtarış ve yenilen golü almalı, gol/asisti boş bırakmalı", () => {
    const sonuc = oyuncuyuCevir(
      oyuncuKaydi({
        stats: [
          istatistik({
            games: { appearences: 14, lineups: 14, position: "Goalkeeper" },
            goals: { total: 0, conceded: 12, assists: 0, saves: 41 },
          }),
        ],
      }),
      SUPER_LIG,
    );
    expect(sonuc.position).toBe("Kaleci");
    expect(sonuc.saves).toBe(41);
    expect(sonuc.goalsConceded).toBe(12);
    expect(sonuc.goals).toBeNull();
  });

  it("maça çıkmış oyuncuda API'nin null gönderdiği sayımları 0 yapmalı, yüzdeleri boş bırakmalı", () => {
    // Golsüz, asistsiz bir stoper: API bu alanları 0 yerine null gönderir
    const sonuc = oyuncuyuCevir(
      oyuncuKaydi({
        stats: [
          istatistik({
            games: { appearences: 25, lineups: 14, position: "Defender" },
            goals: { total: null, assists: null, conceded: null, saves: null },
            shots: { total: null, on: null },
            passes: { total: 900, key: null, accuracy: null },
            dribbles: { attempts: null, success: null },
            duels: { total: null, won: null },
          }),
        ],
      }),
      SUPER_LIG,
    );
    expect(sonuc).toMatchObject({ goals: 0, assists: 0, shotsOnTarget: 0, keyPasses: 0, dribbles: 0 });
    expect(sonuc.passAccuracy).toBeNull();
    expect(sonuc.duelsWon).toBeNull();
  });

  it("hiç maça çıkmamış ya da başka ligdeki istatistiği almamalı", () => {
    const yedek = istatistik({ games: { appearences: 0, lineups: 0, position: "Defender" } });
    expect(oyuncuyuCevir(oyuncuKaydi({ stats: [yedek] }), SUPER_LIG)).toBeNull();

    const kupa = istatistik({ league: { id: 206 } });
    expect(oyuncuyuCevir(oyuncuKaydi({ stats: [kupa] }), SUPER_LIG)).toBeNull();
  });

  it("sezon içinde transfer olan oyuncuda en çok oynadığı takımı almalı", () => {
    const eski = istatistik({
      team: { id: 611, name: "Fenerbahce" },
      games: { appearences: 3, lineups: 1, position: "Attacker" },
    });
    const yeni = istatistik({ games: { appearences: 9, lineups: 9, position: "Attacker" } });
    const sonuc = oyuncuyuCevir(oyuncuKaydi({ stats: [eski, yeni] }), SUPER_LIG);
    expect(sonuc.apiTeamId).toBe(645);
    expect(sonuc.totalMatches).toBe(9);
  });

  it("çevrilen veri projenin doğrulamasından geçmeli", () => {
    const { apiId, apiTeamId, ...ham } = oyuncuyuCevir(
      oyuncuKaydi({ stats: [istatistik()] }),
      SUPER_LIG,
    );
    const { veri, hata } = oyuncuVerisiniHazirla({ ...ham, team: "Galatasaray" });
    expect(hata).toBeUndefined();
    expect(tutarlilikHatasi(veri)).toBeNull();
  });
});

describe("pasIsabeti", () => {
  it("yüzde ya da isabetli pas sayısı gelse de yüzde döndürmeli", () => {
    expect(pasIsabeti({ total: 300, accuracy: 78 })).toBe(78);
    expect(pasIsabeti({ total: 300, accuracy: "82%" })).toBe(82);
    expect(pasIsabeti({ total: 300, accuracy: 240 })).toBe(80);
    expect(pasIsabeti({ total: 300, accuracy: null })).toBeNull();
  });
});

describe("turkceTakimAdi", () => {
  it("API'nin İngilizce yazımını Türkçeye çevirmeli, bilinmeyeni olduğu gibi bırakmalı", () => {
    expect(turkceTakimAdi("Besiktas")).toBe("Beşiktaş");
    expect(turkceTakimAdi("Istanbul Basaksehir")).toBe("Başakşehir");
    expect(turkceTakimAdi("Galatasaray")).toBe("Galatasaray");
  });
});

describe("oyuncuKarari", () => {
  const oyuncu = { name: "Mauro Icardi", teamId: "t-gs" };

  it("sistemde olmayan oyuncuyu eklemeli", () => {
    expect(oyuncuKarari([], oyuncu, 1, isSameTeam).islem).toBe("ekle");
  });

  it("API'den gelmiş ve düzenlenmemiş oyuncuyu güncellemeli", () => {
    const kayit = { apiId: 1, name: "M. Icardi", teamId: "t-gs" };
    expect(oyuncuKarari([kayit], oyuncu, 1, isSameTeam)).toEqual({ islem: "guncelle", kayit });
  });

  it("admin tarafından düzenlenmiş oyuncunun üzerine yazmamalı", () => {
    const kayit = { apiId: 1, name: "M. Icardi", teamId: "t-gs", elleDuzenlendi: true };
    expect(oyuncuKarari([kayit], oyuncu, 1, isSameTeam).islem).toBe("koru");
  });

  it("aynı takımda aynı isimle elle eklenmiş oyuncuyu çoğaltmamalı ve korumalı", () => {
    const kayit = { name: "mauro icardi", teamId: "t-gs" };
    expect(oyuncuKarari([kayit], oyuncu, 1, isSameTeam).islem).toBe("koru");
  });
});

describe("mevkiDisiAlanlariTemizle", () => {
  it("mevkide gösterilmeyen istatistikleri boşaltmalı", () => {
    const sonuc = mevkiDisiAlanlariTemizle({
      position: "Kaleci",
      totalMatches: 10,
      saves: 30,
      goals: 1,
      keyPasses: 2,
    });
    expect(sonuc.totalMatches).toBe(10);
    expect(sonuc.saves).toBe(30);
    expect(sonuc.goals).toBeNull();
    expect(sonuc.keyPasses).toBeNull();
  });
});

describe("mevki eşleme", () => {
  it("API'nin forvet için kullandığı her yazımı Forvet'e çevirmeli", () => {
    for (const position of ["Attacker", "Forward", "F"]) {
      const sonuc = oyuncuyuCevir(
        oyuncuKaydi({ stats: [istatistik({ games: { appearences: 7, lineups: 7, position } })] }),
        SUPER_LIG,
      );
      expect(sonuc && sonuc.position).toBe("Forvet");
    }
  });
});
