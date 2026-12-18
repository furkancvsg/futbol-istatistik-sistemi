// API-Football'un maç kadrolarında (/fixtures/lineups) oyuncuların sahadaki yeri
// (grid) Süper Lig için geliyor mu, 2 istekle kontrol eder. Geliyorsa detaylı
// mevkiler (Bek, Stoper, Kanat...) tahminle değil gerçek dizilişten çıkarılabilir.
//
// Kullanım: npm run kadro-kontrol -- --sezon 2024
// Gerekli: .env içinde API_FOOTBALL_KEY. Veritabanına dokunmaz.
require("dotenv").config();

const API_ADRESI = "https://v3.football.api-sports.io";
const LIG_ID = Number(process.env.LIG_ID) || 203; // Süper Lig
const argumanlar = process.argv.slice(2);
const i = argumanlar.indexOf("--sezon");
const sezon = Number(i === -1 ? undefined : argumanlar[i + 1]) || 2024;

async function istek(yol, parametreler) {
  const url = new URL(API_ADRESI + yol);
  for (const [k, v] of Object.entries(parametreler)) url.searchParams.set(k, v);
  const cevap = await fetch(url, { headers: { "x-apisports-key": process.env.API_FOOTBALL_KEY } });
  if (!cevap.ok) throw new Error(`API ${cevap.status} döndü: ${yol}`);
  const veri = await cevap.json();
  const hatalar = veri.errors;
  if (hatalar && (Array.isArray(hatalar) ? hatalar.length : Object.keys(hatalar).length)) {
    throw new Error(`API hatası: ${JSON.stringify(hatalar)}`);
  }
  console.log(`  (kalan günlük istek: ${cevap.headers.get("x-ratelimit-requests-remaining") ?? "?"})`);
  return veri;
}

(async () => {
  if (!process.env.API_FOOTBALL_KEY) {
    console.error(".env dosyasında API_FOOTBALL_KEY yok.");
    process.exitCode = 1;
    return;
  }
  try {
    console.log(`1/2 ${sezon} sezonunun maç listesi alınıyor...`);
    const maclar = ((await istek("/fixtures", { league: LIG_ID, season: sezon })).response || [])
      .filter((m) => m.fixture && m.fixture.status && m.fixture.status.short === "FT")
      .sort((a, b) => b.fixture.timestamp - a.fixture.timestamp);
    console.log(`  Biten maç: ${maclar.length}`);
    if (!maclar.length) return console.log("Biten maç yok; başka bir sezon deneyin.");

    const mac = maclar[0];
    console.log(`\n2/2 Kadro alınıyor: ${mac.teams.home.name} - ${mac.teams.away.name} (${mac.fixture.date.slice(0, 10)})`);
    const kadrolar = (await istek("/fixtures/lineups", { fixture: mac.fixture.id })).response || [];
    if (!kadrolar.length) return console.log("\nSONUÇ: Bu maç için kadro verisi yok.");

    let gridli = 0;
    let toplam = 0;
    for (const k of kadrolar) {
      console.log(`\n${k.team.name} · diziliş: ${k.formation ?? "yok"}`);
      for (const { player: p } of k.startXI || []) {
        toplam++;
        if (p.grid) gridli++;
        console.log(`  ${String(p.grid ?? "-").padEnd(5)} ${String(p.pos ?? "-").padEnd(2)} ${p.name}`);
      }
    }
    console.log(
      `\nSONUÇ: İlk 11'deki ${toplam} oyuncunun ${gridli} tanesinde saha konumu (grid) var.` +
        (gridli === toplam && toplam > 0
          ? " Detaylı mevkiler dizilişten çıkarılabilir."
          : " Konum verisi eksik; dizilişten mevki çıkarımı güvenilir olmaz."),
    );
  } catch (err) {
    console.error("\nKontrol yapılamadı:", err.message);
    process.exitCode = 1;
  }
})();
