const {
  kadrodanMevkiler,
  enCokMevki,
  mevkiSayilariniTopla,
} = require("../utils/kadroMevki");

// npm run kadro-kontrol çıktısındaki gerçek kadrolar (Bodrum FK - Beşiktaş, 1 Haziran 2025)
const kadro = (satirlar) =>
  satirlar.map(([grid, name]) => ({ player: { id: name, name, grid } }));

const BESIKTAS_433 = kadro([
  ["1:1", "Günok"],
  ["2:4", "Svensson"], ["2:3", "Paulista"], ["2:2", "Uduokhai"], ["2:1", "Masuaku"],
  ["3:3", "Gedson"], ["3:2", "Hadziahmetovic"], ["3:1", "Joao Mario"],
  ["4:3", "Hekimoglu"], ["4:2", "Rafa"], ["4:1", "Muci"],
]);

const BODRUM_4231 = kadro([
  ["1:1", "Sousa"],
  ["2:4", "Bilsel"], ["2:3", "Herelle"], ["2:2", "Ajeti"], ["2:1", "Sen"],
  ["3:2", "Aslan"], ["3:1", "Fredy"],
  ["4:3", "Brazao"], ["4:2", "Seferi"], ["4:1", "Dimitrov"],
  ["5:1", "Puscas"],
]);

const sozluk = (liste) => Object.fromEntries(liste.map((x) => [x.apiId, x.mevki]));

describe("kadrodanMevkiler", () => {
  it("4-3-3: uçtaki defanslar bek, ortadakiler stoper, uçtaki forvetler kanat", () => {
    expect(sozluk(kadrodanMevkiler(BESIKTAS_433))).toEqual({
      Günok: "Kaleci",
      Svensson: "Bek",
      Paulista: "Stoper",
      Uduokhai: "Stoper",
      Masuaku: "Bek",
      Gedson: "Orta Saha",
      Hadziahmetovic: "Orta Saha",
      "Joao Mario": "Orta Saha",
      Hekimoglu: "Kanat",
      Rafa: "Forvet",
      Muci: "Kanat",
    });
  });

  it("4-2-3-1: ikili pivot defansif orta saha, 3'lü hattın ortası ofansif orta saha", () => {
    expect(sozluk(kadrodanMevkiler(BODRUM_4231))).toEqual({
      Sousa: "Kaleci",
      Bilsel: "Bek",
      Herelle: "Stoper",
      Ajeti: "Stoper",
      Sen: "Bek",
      Aslan: "Defansif Orta Saha",
      Fredy: "Defansif Orta Saha",
      Brazao: "Kanat",
      Seferi: "Ofansif Orta Saha",
      Dimitrov: "Kanat",
      Puscas: "Forvet",
    });
  });

  it("3-5-2: üçlü defans stoper, orta saha hattının uçları kanat beki", () => {
    const m = sozluk(
      kadrodanMevkiler(
        kadro([
          ["1:1", "K"],
          ["2:3", "S1"], ["2:2", "S2"], ["2:1", "S3"],
          ["3:5", "KB1"], ["3:4", "OS1"], ["3:3", "OS2"], ["3:2", "OS3"], ["3:1", "KB2"],
          ["4:2", "F1"], ["4:1", "F2"],
        ]),
      ),
    );
    expect([m.S1, m.S2, m.S3]).toEqual(["Stoper", "Stoper", "Stoper"]);
    expect([m.KB1, m.KB2]).toEqual(["Bek", "Bek"]);
    expect([m.OS1, m.OS2, m.OS3]).toEqual(["Orta Saha", "Orta Saha", "Orta Saha"]);
    expect([m.F1, m.F2]).toEqual(["Forvet", "Forvet"]);
  });

  it("4-4-2: orta saha hattının uçları kanat", () => {
    const m = sozluk(
      kadrodanMevkiler(
        kadro([
          ["1:1", "K"],
          ["2:4", "D1"], ["2:3", "D2"], ["2:2", "D3"], ["2:1", "D4"],
          ["3:4", "SAG"], ["3:3", "M1"], ["3:2", "M2"], ["3:1", "SOL"],
          ["4:2", "F1"], ["4:1", "F2"],
        ]),
      ),
    );
    expect([m.SAG, m.SOL]).toEqual(["Kanat", "Kanat"]);
    expect([m.M1, m.M2]).toEqual(["Orta Saha", "Orta Saha"]);
  });

  it("konum verisi yoksa boş liste dönmeli", () => {
    expect(kadrodanMevkiler([{ player: { id: 1, grid: null } }])).toEqual([]);
  });
});

describe("mevki sayıları", () => {
  it("oyuncunun en sık oynadığı mevkiyi seçmeli", () => {
    const toplam = mevkiSayilariniTopla([
      [{ apiId: 7, mevki: "Bek" }],
      [{ apiId: 7, mevki: "Bek" }],
      [{ apiId: 7, mevki: "Kanat" }],
    ]);
    expect(toplam.get(7)).toEqual({ Bek: 2, Kanat: 1 });
    expect(enCokMevki(toplam.get(7))).toBe("Bek");
    expect(enCokMevki(new Map([["Stoper", 4], ["Bek", 1]]))).toBe("Stoper");
    expect(enCokMevki({})).toBeNull();
  });
});
