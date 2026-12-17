// API-Football (v3) cevaplarını bu projenin veri yapısına çeviren saf fonksiyonlar.
// Ağ isteği yapmaz; bu yüzden örnek cevaplarla test edilebilir.
// Belgeler: https://www.api-football.com/documentation-v3

// API mevkileri -> bizim mevkiler. API bek/stoper ya da kanat/forvet ayrımı yapmaz.
// API aynı mevkiyi farklı uçlarda farklı yazıyor: forvet bazen "Attacker", bazen
// "Forward"; maç kadrolarında tek harf (G, D, M, F). Hepsi tanınmalı.
const MEVKI_ESLEME = {
  Goalkeeper: "Kaleci",
  G: "Kaleci",
  Defender: "Defans",
  D: "Defans",
  Midfielder: "Orta Saha",
  M: "Orta Saha",
  Attacker: "Forvet",
  Forward: "Forvet",
  F: "Forvet",
};

// API takım adlarını Türkçe yazılışa çevirir. Listede olmayan ad olduğu gibi kalır.
const TAKIM_ADLARI = {
  Besiktas: "Beşiktaş",
  Fenerbahce: "Fenerbahçe",
  "Istanbul Basaksehir": "Başakşehir",
  Basaksehir: "Başakşehir",
  Goztepe: "Göztepe",
  Kasimpasa: "Kasımpaşa",
  Eyupspor: "Eyüpspor",
  "Gazişehir Gaziantep": "Gaziantep FK",
  "Gaziantep FK": "Gaziantep FK",
  "BB Bodrumspor": "Bodrum FK",
  "Caykur Rizespor": "Çaykur Rizespor",
  Ankaragucu: "Ankaragücü",
  "MKE Ankaragucu": "Ankaragücü",
  Karagumruk: "Fatih Karagümrük",
  "Fatih Karagumruk": "Fatih Karagümrük",
  Istanbulspor: "İstanbulspor",
  Umraniyespor: "Ümraniyespor",
  Genclerbirligi: "Gençlerbirliği",
  Kocaelispor: "Kocaelispor",
};

function turkceTakimAdi(apiAdi) {
  return TAKIM_ADLARI[apiAdi] || apiAdi;
}

// Sayıya çevrilemeyen ya da boş değerler null olur ("Veri Yok")
function sayi(deger) {
  if (deger === undefined || deger === null || deger === "") return null;
  const n = Number(String(deger).replace("%", "").trim());
  return Number.isFinite(n) ? n : null;
}

function yuzde(pay, payda) {
  const p = sayi(pay);
  const t = sayi(payda);
  if (p === null || !t) return null;
  return Math.round((p / t) * 1000) / 10; // 1 ondalık
}

// games.rating metin olarak gelir ("7.033333"): 2 ondalığa yuvarlanır
function reyting(deger) {
  const r = sayi(deger);
  return r === null ? null : Math.round(r * 100) / 100;
}

// passes.accuracy belgede net tanımlı değil: bazı uçlarda yüzde ("68%"),
// bazılarında isabetli pas sayısı. 100'den büyükse sayı kabul edip yüzdeye çeviririz.
function pasIsabeti(passes = {}) {
  const ham = passes.accuracy;
  const deger = sayi(ham);
  if (deger === null) return null;
  if (String(ham).includes("%") || deger <= 100) return deger;
  return yuzde(deger, passes.total);
}

// /leagues?country=Turkey&type=league cevabından Süper Lig'i ve güncel sezonu bulur
function superLigiBul(cevap) {
  const kayitlar = (cevap && cevap.response) || [];
  const lig = kayitlar.find((k) =>
    /s[uü]per\s*lig/i.test((k.league && k.league.name) || ""),
  );
  if (!lig) return null;
  const guncel = (lig.seasons || []).find((s) => s.current) || {};
  return { ligId: lig.league.id, ligAdi: lig.league.name, sezon: guncel.year };
}

// /standings cevabı -> [{ apiId, name, o, g, b, m, ag, yg, av, p }]
function puanTablosunuCevir(cevap) {
  const lig = cevap && cevap.response && cevap.response[0];
  const tablo = (lig && lig.league && lig.league.standings && lig.league.standings[0]) || [];
  return tablo.map((satir) => {
    const t = satir.all || {};
    const goller = t.goals || {};
    const ag = sayi(goller.for) || 0;
    const yg = sayi(goller.against) || 0;
    return {
      apiId: satir.team.id,
      name: turkceTakimAdi(satir.team.name),
      apiAdi: satir.team.name,
      o: sayi(t.played) || 0,
      g: sayi(t.win) || 0,
      b: sayi(t.draw) || 0,
      m: sayi(t.lose) || 0,
      ag,
      yg,
      av: ag - yg,
      p: sayi(satir.points) || 0,
    };
  });
}

// /players cevabındaki tek bir kayıt -> bizim oyuncu verimiz (ya da null).
// ligId: sadece bu ligdeki istatistikler alınır. Sezon içinde transfer olan oyuncunun
// aynı ligde iki takımı olabilir; en çok maça çıktığı takım alınır.
function oyuncuyuCevir(kayit, ligId) {
  const istatistikler = ((kayit && kayit.statistics) || []).filter(
    (s) => s.league && s.league.id === ligId,
  );
  if (istatistikler.length === 0) return null;

  const s = istatistikler.reduce((enIyi, x) =>
    (sayi(x.games && x.games.appearences) || 0) >
    (sayi(enIyi.games && enIyi.games.appearences) || 0)
      ? x
      : enIyi,
  );

  const games = s.games || {};
  const mac = sayi(games.appearences);
  if (!mac) return null; // Hiç oynamamış (sadece kadroda) oyuncuları alma

  const position = MEVKI_ESLEME[games.position];
  if (!position) return null;

  const goals = s.goals || {};
  const shots = s.shots || {};
  const passes = s.passes || {};
  const tackles = s.tackles || {};
  const duels = s.duels || {};
  const dribbles = s.dribbles || {};
  const fouls = s.fouls || {};
  const cards = s.cards || {};
  const kaleci = position === "Kaleci";
  // API, oyuncunun hiç yapmadığı sayımlarda 0 yerine null gönderiyor (golsüz bir
  // stoperin gol alanı null gelir). Oyuncu maça çıktığı için bunlar 0'dır.
  // Yüzdeler (pas isabeti, ikili mücadele) null kalır: hiç pas atmayanın isabeti yoktur.
  const adet = (x) => sayi(x) ?? 0;

  return {
    apiId: kayit.player.id,
    name: kayit.player.name,
    apiTeamId: s.team && s.team.id,
    position,
    totalMatches: mac,
    starts11: sayi(games.lineups),
    minutes: sayi(games.minutes),
    rating: reyting(games.rating),
    goals: kaleci ? null : adet(goals.total),
    assists: kaleci ? null : adet(goals.assists),
    shotsOnTarget: kaleci ? null : adet(shots.on),
    shotAccuracy: kaleci ? null : yuzde(shots.on, shots.total),
    keyPasses: kaleci ? null : adet(passes.key),
    passAccuracy: kaleci ? null : pasIsabeti(passes),
    tackles: kaleci ? null : adet(tackles.total),
    interceptions: kaleci ? null : adet(tackles.interceptions),
    duelsWon: kaleci ? null : yuzde(duels.won, duels.total),
    dribbles: kaleci ? null : adet(dribbles.success),
    foulsCommitted: kaleci ? null : adet(fouls.committed),
    saves: kaleci ? adet(goals.saves) : null,
    goalsConceded: kaleci ? adet(goals.conceded) : null,
    yellowCards: adet(cards.yellow),
    // İkinci sarıdan gelen kırmızı da kırmızı sayılır
    redCards: adet(cards.red) + adet(cards.yellowred),
  };
}

// Veri çekmede bir oyuncu için ne yapılacağına karar verir:
//   ekle     -> sistemde yok
//   guncelle -> API'den gelmiş ve kimse elle düzenlememiş
//   koru     -> admin elle eklemiş ya da düzenlemiş; üzerine yazılmaz
// Elle eklenmiş oyuncuyla eşleşme: aynı takım kimliği ve aksan bağımsız aynı isim.
function oyuncuKarari(mevcutlar, oyuncu, apiId, isSameTeam) {
  const kayit =
    mevcutlar.find((p) => p.apiId === apiId) ||
    mevcutlar.find(
      (p) =>
        !p.apiId &&
        isSameTeam(p.name, oyuncu.name) &&
        String(p.teamId) === String(oyuncu.teamId),
    );
  if (!kayit) return { islem: "ekle" };
  if (kayit.elleDuzenlendi || !kayit.apiId) return { islem: "koru", kayit };
  return { islem: "guncelle", kayit };
}

module.exports = {
  MEVKI_ESLEME,
  turkceTakimAdi,
  oyuncuKarari,
  superLigiBul,
  puanTablosunuCevir,
  oyuncuyuCevir,
  pasIsabeti,
};
