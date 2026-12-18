const { mevkileriTahminEt, MIN_DAKIKA } = require("../utils/mevkiTahmini");

// 90 dakikada istatistik verip 900 dakika oynamış oyuncu üretir
function oyuncu(id, position, doksan = {}, ek = {}) {
  const o = { _id: id, name: id, position, minutes: 900, ...ek };
  for (const [alan, x] of Object.entries(doksan)) o[alan] = x * 10;
  return o;
}

const karar = (kararlar, id) => kararlar.find((k) => k._id === id);

describe("mevkileriTahminEt", () => {
  it("defansları bek ve stopere ayırmalı", () => {
    const kararlar = mevkileriTahminEt([
      oyuncu("bek1", "Defans", { dribbles: 1.2, keyPasses: 1.1, assists: 0.3, interceptions: 0.6 }),
      oyuncu("bek2", "Defans", { dribbles: 1.0, keyPasses: 0.9, assists: 0.2, interceptions: 0.7 }),
      oyuncu("stoper1", "Defans", { dribbles: 0.1, keyPasses: 0.2, assists: 0, interceptions: 1.8 }),
      oyuncu("stoper2", "Defans", { dribbles: 0.2, keyPasses: 0.1, assists: 0, interceptions: 1.5 }),
    ]);
    expect(karar(kararlar, "bek1").yeni).toBe("Bek");
    expect(karar(kararlar, "bek2").yeni).toBe("Bek");
    expect(karar(kararlar, "stoper1").yeni).toBe("Stoper");
    expect(karar(kararlar, "stoper2").yeni).toBe("Stoper");
  });

  it("orta sahaları defansif, merkez ve ofansif olarak ayırmalı", () => {
    const kararlar = mevkileriTahminEt([
      oyuncu("oos", "Orta Saha", { keyPasses: 2.5, shotsOnTarget: 1.2, dribbles: 1.5, tackles: 0.5, interceptions: 0.2 }),
      oyuncu("mos", "Orta Saha", { keyPasses: 1.2, shotsOnTarget: 0.5, dribbles: 0.8, tackles: 1.5, interceptions: 0.8 }),
      oyuncu("dos", "Orta Saha", { keyPasses: 0.4, shotsOnTarget: 0.1, dribbles: 0.3, tackles: 3.0, interceptions: 1.8 }),
    ]);
    expect(karar(kararlar, "oos").yeni).toBe("Ofansif Orta Saha");
    expect(karar(kararlar, "mos").yeni).toBe("Orta Saha");
    expect(karar(kararlar, "dos").yeni).toBe("Defansif Orta Saha");
  });

  it("forvetleri kanat ve santrfor olarak ayırmalı", () => {
    const kararlar = mevkileriTahminEt([
      oyuncu("kanat", "Forvet", { dribbles: 2.5, keyPasses: 1.8, assists: 0.4, shotsOnTarget: 0.6, goals: 0.2 }),
      oyuncu("santrfor", "Forvet", { dribbles: 0.5, keyPasses: 0.6, assists: 0.1, shotsOnTarget: 1.6, goals: 0.7 }),
    ]);
    expect(karar(kararlar, "kanat").yeni).toBe("Kanat");
    expect(karar(kararlar, "santrfor").yeni).toBe("Forvet");
  });

  it("elle düzenlenmiş oyuncuya ve kaleciye dokunmamalı", () => {
    const kararlar = mevkileriTahminEt([
      oyuncu("elle", "Defans", { dribbles: 3 }, { elleDuzenlendi: true }),
      oyuncu("kaleci", "Kaleci"),
    ]);
    expect(kararlar).toEqual([]);
  });

  it(`${MIN_DAKIKA} dakikadan az oynayanı kaba mevkide bırakmalı`, () => {
    const kararlar = mevkileriTahminEt([
      oyuncu("az", "Bek", { dribbles: 3 }, { minutes: 90, apiMevki: "Defans" }),
    ]);
    expect(karar(kararlar, "az")).toMatchObject({ yeni: "Defans", tahmin: false });
  });

  it("daha önce tahmin edilmiş oyuncuyu kaba mevkisine göre yeniden değerlendirmeli", () => {
    // Geçen sefer Bek denmişti ama artık stoper gibi oynuyor
    const kararlar = mevkileriTahminEt([
      oyuncu("a", "Bek", { dribbles: 0.1, interceptions: 2 }, { apiMevki: "Defans" }),
      oyuncu("b", "Stoper", { dribbles: 2, interceptions: 0.2 }, { apiMevki: "Defans" }),
    ]);
    expect(karar(kararlar, "a").yeni).toBe("Stoper");
    expect(karar(kararlar, "b").yeni).toBe("Bek");
  });
});
