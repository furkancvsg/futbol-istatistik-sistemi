// =====================================================================
// Süper Lig Scout - ön yüz
// Bölümler: yardımcılar, oturum, giriş/kayıt, puan tablosu, oyuncu listesi,
// oyuncu formu, oyuncu karşılaştırma, yöneticilik başvurusu, Kurucu Admin paneli
// =====================================================================

// ---------- Yardımcılar ----------

// Kullanıcıdan gelen metni HTML'e basmadan önce kaçışlar (XSS koruması)
function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Türkçe karakter ve büyük/küçük harf farkı gözetmeden karşılaştırma için
function temizleMetin(metin) {
  if (!metin) return "";
  return metin
    .toString()
    .trim()
    .replace(/İ/g, "i")
    .replace(/I/g, "ı")
    .toLowerCase()
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ı/g, "i")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/đ/g, "d")
    // Diğer aksanlı harfler (Džeko, Sánchez, Tadić): harfi aksanından ayırıp aksanı at
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

// Ekranın sağ altında kısa bir bildirim gösterir (alert yerine).
// tur: "basari" | "hata" | "bilgi"
function bildir(mesaj, tur = "bilgi") {
  const kutu = document.getElementById("bildirimler");
  if (!kutu) return;
  const el = document.createElement("div");
  el.className = `bildirim ${tur}`;
  el.textContent = mesaj;
  kutu.appendChild(el);
  setTimeout(() => el.remove(), tur === "hata" ? 6000 : 3500);
}

// Sunucu cevabındaki hata mesajını okur
async function hataMesaji(res, varsayilan) {
  const veri = await res.json().catch(() => ({}));
  return veri.error || varsayilan;
}

// ---------- Oturum ----------

const depoOku = (anahtar) =>
  localStorage.getItem(anahtar) || sessionStorage.getItem(anahtar) || "";

// Oturum "beni hatırla" seçildiyse localStorage'da, değilse sessionStorage'da tutulur
const aktifDepo = () => (localStorage.getItem("token") ? localStorage : sessionStorage);

function authHeaders(extra = {}) {
  return { ...extra, Authorization: "Bearer " + depoOku("token") };
}

async function fetchMe() {
  const res = await fetch("/api/auth/me", { headers: authHeaders() });
  if (!res.ok) return null;
  return res.json();
}

const rolum = () => depoOku("role");
const takimim = () => depoOku("responsibleTeam");
const yoneticiMi = () => ["Admin", "Süper Admin", "Kurucu Admin"].includes(rolum());
const ustYoneticiMi = () => ["Süper Admin", "Kurucu Admin"].includes(rolum());

// ---------- Uygulama durumu ----------

let allPlayers = [];
let takimlar = [];
let editingPlayerId = null;
let selectedTeam = null;
let currentSortKey = null;
let currentSortOrder = "desc";

// ---------- İstatistik tanımları ----------

const ALANLAR = {
  totalMatches: { etiket: "Maç", baslik: "Oynadığı maç" },
  starts11: { etiket: "İlk 11", baslik: "İlk 11'de başladığı maç" },
  minutes: { etiket: "Dakika", baslik: "Oynadığı dakika" },
  rating: { etiket: "Reyting", baslik: "Ortalama maç reytingi (0-10)", basamak: 2 },
  goals: { etiket: "Gol", vurgu: true },
  assists: { etiket: "Asist" },
  shotsOnTarget: { etiket: "İsabetli şut" },
  shotAccuracy: { etiket: "Şut isab. %", baslik: "İsabetli şutların toplam şuta oranı", yuzde: true },
  keyPasses: { etiket: "Kilit pas" },
  passAccuracy: { etiket: "Pas %", yuzde: true },
  dribbles: { etiket: "Çalım", baslik: "Başarılı çalım" },
  tackles: { etiket: "Top çalma" },
  interceptions: { etiket: "Pas arası" },
  foulsCommitted: { etiket: "Faul", baslik: "Yaptığı faul" },
  duelsWon: { etiket: "İkili müc. %", baslik: "Kazandığı ikili mücadele yüzdesi", yuzde: true },
  saves: { etiket: "Kurtarış", vurgu: true },
  goalsConceded: { etiket: "Yenilen gol" },
  yellowCards: { etiket: "Sarı", baslik: "Sarı kart" },
  redCards: { etiket: "Kırmızı", baslik: "Kırmızı kart (ikinci sarıdan gelen dahil)" },
};

// Her mevkide olan genel alanlar (listede ilk sütunlar)
const GENEL_ALANLAR = ["totalMatches", "starts11", "minutes", "rating"];

// Her mevkide gösterilen istatistikler. Sunucudaki utils/oyuncuVerisi.js
// içindeki MEVKI_ALANLARI ile aynı tutulmalı.
const KARTLAR = ["yellowCards", "redCards"];
// "Defans": henüz detaylandırılmamış (az oynamış ya da tahmin edilmemiş) defans oyuncusu
const MEVKI_ALANLARI = {
  Kaleci: ["saves", "goalsConceded", ...KARTLAR],
  Stoper: ["goals", "assists", "tackles", "interceptions", "passAccuracy", "foulsCommitted", "duelsWon", ...KARTLAR],
  Bek: ["goals", "assists", "keyPasses", "tackles", "interceptions", "dribbles", "passAccuracy", "foulsCommitted", "duelsWon", ...KARTLAR],
  Defans: ["goals", "assists", "keyPasses", "tackles", "interceptions", "dribbles", "passAccuracy", "foulsCommitted", "duelsWon", ...KARTLAR],
  "Defansif Orta Saha": ["goals", "assists", "tackles", "interceptions", "passAccuracy", "keyPasses", "foulsCommitted", "duelsWon", ...KARTLAR],
  "Orta Saha": ["goals", "assists", "keyPasses", "passAccuracy", "dribbles", "tackles", "shotsOnTarget", "foulsCommitted", "duelsWon", ...KARTLAR],
  "Ofansif Orta Saha": ["goals", "assists", "keyPasses", "shotsOnTarget", "shotAccuracy", "dribbles", "passAccuracy", "foulsCommitted", "duelsWon", ...KARTLAR],
  Kanat: ["goals", "assists", "keyPasses", "dribbles", "shotsOnTarget", "shotAccuracy", "foulsCommitted", "duelsWon", ...KARTLAR],
  Forvet: ["goals", "assists", "shotsOnTarget", "shotAccuracy", "keyPasses", "dribbles", "foulsCommitted", "duelsWon", ...KARTLAR],
};

const MEVKI_RENKLERI = {
  Kaleci: "#f5b301",
  Stoper: "#1d4ed8",
  Bek: "#0ea5e9",
  Defans: "#64748b",
  "Defansif Orta Saha": "#0f766e",
  "Orta Saha": "#12a150",
  "Ofansif Orta Saha": "#65a30d",
  Kanat: "#8b5cf6",
  Forvet: "#dc2626",
};

const MEVKILER = Object.keys(MEVKI_ALANLARI);
const deger = (x) => x !== undefined && x !== null && x !== "";

function hucre(alan, x, { oran = false } = {}) {
  if (!deger(x)) return `<span class="veri-yok" title="Veri yok">–</span>`;
  const tanim = ALANLAR[alan] || {};
  if (tanim.yuzde) return `%${x}`;
  if (oran) return Number(x).toFixed(2);
  if (tanim.basamak) return Number(x).toFixed(tanim.basamak);
  return x;
}

// ---------- Toplam / 90 dakika başı gösterimi ----------

// Oyuncu listesi toplam değerleri mi yoksa 90 dakika başı değerleri mi gösteriyor
let gosterim = (() => {
  try {
    return localStorage.getItem("gosterim") === "doksan" ? "doksan" : "toplam";
  } catch {
    return "toplam";
  }
})();

// Genel alanlar (maç, ilk 11, dakika, reyting) ve yüzdeler 90 dakikaya çevrilmez
const oranlanir = (alan) =>
  !GENEL_ALANLAR.includes(alan) && !(ALANLAR[alan] && ALANLAR[alan].yuzde);

// Listede gösterilen ve sıralamada kullanılan değer (veri yoksa null)
function gosterilenDeger(oyuncu, alan) {
  if (gosterim === "doksan" && oranlanir(alan)) return doksanDakikaBasi(oyuncu, alan);
  return deger(oyuncu[alan]) ? Number(oyuncu[alan]) : null;
}

function gosterimSec(yeni) {
  gosterim = yeni === "doksan" ? "doksan" : "toplam";
  try {
    localStorage.setItem("gosterim", gosterim);
  } catch {
    // Tarayıcı depolamaya izin vermiyorsa seçim sadece bu sayfada geçerli
  }
  gosterimDugmeleriniGuncelle();
  listeyiGoster();
}

function gosterimDugmeleriniGuncelle() {
  for (const tur of ["toplam", "doksan"]) {
    const btn = document.getElementById(`gosterim-${tur}`);
    if (!btn) continue;
    btn.classList.toggle("aktif", gosterim === tur);
    btn.setAttribute("aria-pressed", String(gosterim === tur));
  }
}

// ---------- Sayfa açılışı ----------

window.onload = () => {
  onPositionChange();
  gosterimDugmeleriniGuncelle();
  if (depoOku("token") && depoOku("role")) showDashboard();
  else showLogin();
};

// ---------- Giriş / kayıt ----------

function showRegister() {
  document.getElementById("auth-section").style.display = "none";
  document.getElementById("register-section").style.display = "block";
}

function showLogin() {
  document.getElementById("register-section").style.display = "none";
  document.getElementById("auth-section").style.display = "block";
}

async function register() {
  const name = document.getElementById("reg-name").value.trim();
  const email = document.getElementById("reg-email").value.trim();
  const password = document.getElementById("reg-password").value;
  const passwordConfirm = document.getElementById("reg-password2").value;

  if (!name || !email || !password || !passwordConfirm) {
    return bildir("Lütfen tüm alanları doldurun.", "hata");
  }
  if (password.length < 6) return bildir("Şifre en az 6 karakter olmalı.", "hata");
  if (password !== passwordConfirm) return bildir("Şifreler aynı değil.", "hata");

  try {
    const res = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, password, passwordConfirm }),
    });
    if (!res.ok) return bildir(await hataMesaji(res, "Kayıt yapılamadı."), "hata");

    bildir("Kaydın tamamlandı. Şimdi giriş yapabilirsin.", "basari");
    document.getElementById("login-email").value = email;
    showLogin();
  } catch (err) {
    console.error(err);
    bildir("Sunucuya ulaşılamadı.", "hata");
  }
}

async function login() {
  const email = document.getElementById("login-email").value;
  const password = document.getElementById("login-password").value;
  const beniHatirla = document.getElementById("login-remember").checked;

  try {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) return bildir(await hataMesaji(res, "Giriş yapılamadı."), "hata");
    const data = await res.json();

    // Beni hatırla seçilmediyse oturum sadece bu sekme açıkken geçerli
    localStorage.clear();
    sessionStorage.clear();
    const depo = beniHatirla ? localStorage : sessionStorage;
    depo.setItem("token", data.token);
    depo.setItem("role", data.role);
    depo.setItem("username", data.username || "");
    depo.setItem("responsibleTeam", data.responsibleTeam || "");

    showDashboard();
  } catch (err) {
    console.error(err);
    bildir("Sunucuya ulaşılamadı.", "hata");
  }
}

function logout() {
  localStorage.clear();
  sessionStorage.clear();
  location.reload();
}

// ---------- Ana ekran ----------

const ROL_GORUNUMU = {
  "Kurucu Admin": { metin: "Kurucu Admin", sinif: "kurucu" },
  "Süper Admin": { metin: "Süper Admin", sinif: "super" },
  Admin: { metin: "Takım Admini", sinif: "admin" },
  Kullanıcı: { metin: "Kullanıcı", sinif: "" },
};

const goster = (id, acik, bicim = "block") => {
  const el = document.getElementById(id);
  if (el) el.style.display = acik ? bicim : "none";
};

async function showDashboard() {
  goster("auth-section", false);
  goster("register-section", false);
  goster("main-content", true);
  goster("logout-btn", true);

  // Kurucu Admin bu kullanıcının rolünü ya da takımını değiştirmiş olabilir:
  // ekrandaki rolü giriş anındaki değil sunucudaki güncel role göre göster.
  try {
    const res = await fetch("/api/auth/me", { headers: authHeaders() });
    if (res.status === 401) {
      bildir("Oturumunun süresi doldu. Lütfen tekrar giriş yap.", "hata");
      return setTimeout(logout, 1200);
    }
    if (res.ok) {
      const me = await res.json();
      const depo = aktifDepo();
      depo.setItem("role", me.role);
      depo.setItem("username", me.username || "");
      depo.setItem("responsibleTeam", me.responsibleTeam || "");
    }
  } catch (err) {
    console.error("Kullanıcı bilgileri alınamadı:", err);
  }

  const rol = rolum();
  const gorunum = ROL_GORUNUMU[rol] || ROL_GORUNUMU["Kullanıcı"];
  const ad = depoOku("username");

  goster("user-profile-badge", true, "flex");
  document.getElementById("nav-avatar").textContent = (ad[0] || "?").toUpperCase();
  document.getElementById("nav-username").textContent = ad;
  const rozet = document.getElementById("nav-role-badge");
  rozet.textContent = rol === "Admin" && takimim() ? `${gorunum.metin} · ${takimim()}` : gorunum.metin;
  rozet.className = `rol-rozet ${gorunum.sinif}`;

  goster("admin-actions", yoneticiMi());
  goster("super-admin-team-zone", ustYoneticiMi());
  goster("creator-panel", rol === "Kurucu Admin");
  goster("user-request-panel", rol === "Kullanıcı");

  document.getElementById("admin-form-aciklama").textContent =
    rol === "Admin"
      ? `Sadece ${takimim()} oyuncularını ekleyip düzenleyebilirsin. Düzenlediğin oyuncu veri güncellemesinde korunur.`
      : 'Mevki seçince o mevkinin istatistik alanları açılır. Boş bırakılan alan "veri yok" olarak görünür.';

  if (rol === "Kurucu Admin") {
    fetchPendingAdmins();
    fetchActiveAdmins();
  }
  if (rol === "Kullanıcı") {
    loadRequestPanelTeams();
    checkMyRequestStatus();
  }

  await Promise.all([renderLeagueTable(), fetchPlayers()]);
}

// Üstteki özet kutuları: lider, gol kralı, asist kralı, oyuncu sayısı
function renderSummary() {
  const kutu = document.getElementById("stats-summary");
  if (!kutu) return;

  const enIyi = (alan) =>
    allPlayers
      .filter((p) => deger(p[alan]))
      .sort((a, b) => b[alan] - a[alan])[0];
  const lider = takimlar[0];
  const golKrali = enIyi("goals");
  const asistKrali = enIyi("assists");

  const ozet = (etiket, deger_, alt, renk) => `
    <div class="col-6 col-lg-3">
      <div class="kart ozet">
        <span class="etiket">${etiket}</span>
        <span class="ozet-deger tabular" style="color:${renk}">${deger_}</span>
        <span class="ozet-alt" title="${alt}">${alt}</span>
      </div>
    </div>`;

  kutu.innerHTML = [
    ozet("Lider", lider ? escapeHtml(lider.name) : "–", lider ? `${lider.p} puan · ${lider.o} maç` : "Takım yok", "var(--metin)"),
    ozet("Gol kralı", golKrali ? golKrali.goals : "–", golKrali ? `${escapeHtml(golKrali.name)} · ${escapeHtml(golKrali.team)}` : "Veri yok", "var(--yesil)"),
    ozet("Asist kralı", asistKrali ? asistKrali.assists : "–", asistKrali ? `${escapeHtml(asistKrali.name)} · ${escapeHtml(asistKrali.team)}` : "Veri yok", "var(--mavi)"),
    ozet("Oyuncu", allPlayers.length, `${takimlar.length} takımda`, "var(--metin)"),
  ].join("");
}

// ---------- Puan tablosu ----------

async function renderLeagueTable() {
  try {
    const res = await fetch("/api/players/teams");
    takimlar = await res.json();
    const tbody = document.getElementById("league-table-body");

    if (takimlar.length === 0) {
      tbody.innerHTML = `<tr><td colspan="10" class="text-center text-secondary py-4">Ligde kayıtlı takım yok.</td></tr>`;
    } else {
      const silinebilir = ustYoneticiMi();
      tbody.innerHTML = takimlar
        .map((t, i) => {
          const secili = temizleMetin(selectedTeam) === temizleMetin(t.name);
          const av = t.av > 0 ? `<span class="av-arti">+${t.av}</span>` : t.av < 0 ? `<span class="av-eksi">${t.av}</span>` : t.av;
          const silButonu = silinebilir
            ? `<button class="btn-sil-ikon ms-2" title="Takımı ligden çıkar" data-team="${escapeHtml(t.name)}" onclick="event.stopPropagation(); deleteTeamFromServer('${t._id}', this.dataset.team)">✕</button>`
            : "";
          return `
            <tr class="puan-satir ${secili ? "secili" : ""}" data-team="${escapeHtml(t.name)}" onclick="selectTeamForAnalysis(this.dataset.team)">
              <td class="ps-3"><span class="sira ${i === 0 ? "lider" : ""}">${i + 1}</span></td>
              <td><span class="takim-adi">${escapeHtml(t.name)}</span>${silButonu}</td>
              <td class="sayi">${t.o}</td><td class="sayi">${t.g}</td><td class="sayi">${t.b}</td><td class="sayi">${t.m}</td>
              <td class="sayi">${t.ag}</td><td class="sayi">${t.yg}</td><td class="sayi">${av}</td>
              <td class="sayi pe-3 puan">${t.p}</td>
            </tr>`;
        })
        .join("");
    }

    // Oyuncu formundaki takım listesi: Takım Admini sadece kendi takımını görür
    const secilebilir =
      rolum() === "Admin"
        ? takimlar.filter((t) => temizleMetin(t.name) === temizleMetin(takimim()))
        : takimlar;
    document.getElementById("p-team").innerHTML = secilebilir
      .map((t) => `<option value="${escapeHtml(t.name)}">${escapeHtml(t.name)}</option>`)
      .join("");

    renderSummary();
  } catch (err) {
    console.error("Puan tablosu yüklenemedi:", err);
  }
}

function selectTeamForAnalysis(teamName) {
  if (!teamName) return;
  selectedTeam = teamName;
  currentSortKey = null;
  document.getElementById("search-input").value = "";
  document.querySelectorAll(".puan-satir").forEach((tr) => {
    tr.classList.toggle("secili", temizleMetin(tr.dataset.team) === temizleMetin(teamName));
  });
  listeyiGoster();
  document.getElementById("player-list-title").scrollIntoView({ behavior: "smooth", block: "start" });
}

function clearTeamFilter() {
  selectedTeam = null;
  currentSortKey = null;
  document.getElementById("search-input").value = "";
  document.querySelectorAll(".puan-satir.secili").forEach((tr) => tr.classList.remove("secili"));
  listeyiGoster();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function deleteTeamFromServer(teamId, teamName) {
  if (!confirm(`${teamName} takımını ligden çıkarmak istediğine emin misin?`)) return;
  try {
    const res = await fetch(`/api/players/teams/${teamId}`, {
      method: "DELETE",
      headers: authHeaders(),
    });
    if (!res.ok) return bildir(await hataMesaji(res, "Takım silinemedi."), "hata");
    bildir(`${teamName} ligden çıkarıldı.`, "basari");
    if (selectedTeam === teamName) clearTeamFilter();
    renderLeagueTable();
  } catch (err) {
    console.error("Takım silinemedi:", err);
  }
}

async function addTeamToServer() {
  const oku = (id) => document.getElementById(id).value || 0;
  const name = document.getElementById("t-name").value.trim();
  if (!name) return bildir("Takım adını yaz.", "hata");

  try {
    const res = await fetch("/api/players/teams", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ name, g: oku("t-g"), b: oku("t-b"), m: oku("t-m"), ag: oku("t-ag"), yg: oku("t-yg") }),
    });
    if (!res.ok) return bildir(await hataMesaji(res, "Takım eklenemedi."), "hata");
    bildir(`${name} lige eklendi.`, "basari");
    ["t-name", "t-g", "t-b", "t-m", "t-ag", "t-yg"].forEach((id) => (document.getElementById(id).value = ""));
    renderLeagueTable();
  } catch (err) {
    console.error(err);
  }
}

// ---------- Oyuncu listesi ----------

async function fetchPlayers() {
  try {
    const res = await fetch("/api/players");
    allPlayers = await res.json();
    listeyiGoster();
    renderSummary();
    karsilastirmaListesiniDoldur();
    karsilastirmayiCiz();
  } catch (err) {
    console.error("Oyuncular yüklenemedi:", err);
  }
}

// Arama kutusu doluysa arama sonuçlarını, değilse seçili takımı gösterir
function listeyiGoster() {
  const arama = temizleMetin(document.getElementById("search-input").value);
  const baslik = document.getElementById("player-list-title");
  const alt = document.getElementById("player-list-subtitle");
  const geriLinki = `<a href="#" class="ms-1 fw-semibold" onclick="clearTeamFilter(); return false;">Temizle</a>`;

  if (arama) {
    const bulunanlar = allPlayers.filter(
      (p) => temizleMetin(p.name).includes(arama) || temizleMetin(p.team).includes(arama),
    );
    baslik.textContent = "Arama sonuçları";
    alt.innerHTML = `${bulunanlar.length} oyuncu bulundu${gosterim === "doksan" ? " · Değerler 90 dakika başına" : ""}. ${geriLinki}`;
    return renderPlayerList(bulunanlar);
  }

  if (selectedTeam) {
    // Oyuncular takıma kimlikle bağlı: kadro teamId ile süzülür
    const takim = takimlar.find((t) => temizleMetin(t.name) === temizleMetin(selectedTeam));
    const kadro = takim ? allPlayers.filter((p) => String(p.teamId) === String(takim._id)) : [];
    baslik.textContent = selectedTeam;
    const birim = gosterim === "doksan" ? " · Değerler 90 dakika başına" : "";
    alt.innerHTML = `${kadro.length} oyuncu${birim} · Sıralamak için sütun başlığına tıkla. ${geriLinki}`;
    return renderPlayerList(kadro);
  }

  baslik.textContent = "Oyuncular";
  alt.textContent = "Bir takım seç ya da oyuncu ara.";
  document.getElementById("player-list-container").innerHTML = `
    <div class="bos-durum">
      <strong>Henüz takım seçilmedi</strong>
      Puan tablosundan bir takıma tıkla ya da yukarıdan oyuncu ara.
    </div>`;
}

function filterPlayers() {
  listeyiGoster();
}

// Ekranda en son gösterilen oyuncular (sıralama bunlar üzerinde yapılır)
let sonGosterilenOyuncular = [];

function renderPlayerList(players) {
  sonGosterilenOyuncular = players;
  const kap = document.getElementById("player-list-container");

  if (players.length === 0) {
    kap.innerHTML = `<div class="bos-durum"><strong>Oyuncu bulunamadı</strong>Bu listede gösterilecek oyuncu yok.</div>`;
    return;
  }

  const rol = rolum();
  const yonetici = yoneticiMi();
  const tekTakim = new Set(players.map((p) => temizleMetin(p.team))).size === 1;

  const okIsareti = (alan) =>
    currentSortKey !== alan ? "" : currentSortOrder === "desc" ? " ↓" : " ↑";

  let html = "";
  for (const mevki of MEVKILER) {
    const grup = players.filter((p) => p.position === mevki);
    if (grup.length === 0) continue;

    // Kimsede verisi olmayan sütunlar gizlenir (ör. API'de olmayan xG)
    const sutunlar = [...GENEL_ALANLAR, ...MEVKI_ALANLARI[mevki]].filter(
      (alan) => alan === "totalMatches" || grup.some((p) => deger(p[alan])),
    );

    const doksan = gosterim === "doksan";
    // 90 dakika başı görünümde az oynayanın oranı şişebilir (20 dakikada 1 gol = 4.50):
    // bu oyuncular sıralamada en sona alınır ve soluk gösterilir.
    const azMac = (p) => doksan && !azOynamadi(p);

    if (currentSortKey && sutunlar.includes(currentSortKey)) {
      const sayi = (p) => gosterilenDeger(p, currentSortKey) ?? -Infinity;
      grup.sort(
        (a, b) =>
          azMac(a) - azMac(b) ||
          (currentSortOrder === "desc" ? sayi(b) - sayi(a) : sayi(a) - sayi(b)),
      );
    } else {
      grup.sort((a, b) => (Number(b.totalMatches) || 0) - (Number(a.totalMatches) || 0));
    }

    const basliklar = sutunlar
      .map((alan) => {
        const t = ALANLAR[alan];
        const ek = doksan && oranlanir(alan) ? " (90 dakika başı)" : "";
        return `<th class="sayi siralanabilir ${currentSortKey === alan ? "aktif" : ""}" title="${t.baslik || t.etiket}${ek}" onclick="toggleSort('${alan}')">${t.etiket}${okIsareti(alan)}</th>`;
      })
      .join("");

    const satirlar = grup
      .map((p) => {
        const yetkili =
          ustYoneticiMi() ||
          (rol === "Admin" && takimim() && temizleMetin(takimim()) === temizleMetin(p.team));
        const islem = !yonetici
          ? ""
          : yetkili
            ? `<td class="text-end pe-3 text-nowrap">
                 <button class="islem-btn me-1" onclick="editPlayer('${p._id}')">Düzenle</button>
                 <button class="islem-btn sil" onclick="deletePlayer('${p._id}')">Sil</button>
               </td>`
            : `<td class="text-end pe-3"><span class="yetki-yok" title="Sadece kendi takımının oyuncularını düzenleyebilirsin">Yetki yok</span></td>`;
        const hucreler = sutunlar
          .map((alan) => {
            const cevir = doksan && oranlanir(alan);
            return `<td class="sayi ${ALANLAR[alan].vurgu ? "vurgu" : ""}">${hucre(alan, gosterilenDeger(p, alan), { oran: cevir })}</td>`;
          })
          .join("");
        return `
          <tr class="${azMac(p) ? "az-mac" : ""}" ${azMac(p) ? `title="${MIN_DAKIKA} dakikadan az oynadı; 90 dakika başı değerler yanıltıcı olabilir"` : ""}>
            <td class="ps-3">
              <div class="oyuncu-adi">${escapeHtml(p.name)}<button class="kiyas-btn" title="Karşılaştırmaya ekle" onclick="karsilastirmayaEkle('${p._id}')">Kıyasla</button></div>
              ${tekTakim ? "" : `<div class="oyuncu-takim">${escapeHtml(p.team)}</div>`}
            </td>
            ${hucreler}
            ${islem}
          </tr>`;
      })
      .join("");

    const tahminli = grup.some((p) => p.mevkiTahmini);
    html += `
      <div class="mevki-baslik">
        <span class="mevki-cizgi" style="background:${MEVKI_RENKLERI[mevki]}"></span>
        <h3>${mevki}</h3>
        <span class="mevki-sayac">${grup.length}</span>
        ${tahminli ? `<span class="mevki-tahmin" title="API sadece Defans / Orta Saha / Forvet ayrımı yapıyor. Detaylı mevki, oyuncunun 90 dakika başı istatistiklerinden tahmin edildi. Admin düzenleyerek değiştirebilir.">tahmini</span>` : ""}
        ${mevki === "Defans" ? `<span class="mevki-tahmin" title="Detaylı mevki tahmini için yeterince oynamamış (270 dakikadan az) ya da henüz tahmin yapılmamış.">detaysız</span>` : ""}
      </div>
      <div class="tablo-kap mb-2">
        <table class="tablo">
          <thead>
            <tr>
              <th class="ps-3" style="min-width:190px">Oyuncu</th>
              ${basliklar}
              ${yonetici ? `<th class="text-end pe-3">İşlem</th>` : ""}
            </tr>
          </thead>
          <tbody>${satirlar}</tbody>
        </table>
      </div>`;
  }
  kap.innerHTML = html;
}

function toggleSort(alan) {
  if (currentSortKey === alan) {
    currentSortOrder = currentSortOrder === "desc" ? "asc" : "desc";
  } else {
    currentSortKey = alan;
    currentSortOrder = "desc";
  }
  renderPlayerList(sonGosterilenOyuncular);
}

// ---------- Oyuncu formu ----------

// Formdaki istatistik kutuları: dakika ve reyting her mevkide, sonra mevkinin alanları
// (maç ve ilk 11 formun üst satırında ayrıca var)
const formAlanlari = (mevki) => ["minutes", "rating", ...MEVKI_ALANLARI[mevki]];

// Seçilen mevkinin istatistik kutularını çizer
function onPositionChange(selectedPos = null) {
  const mevki = selectedPos || document.getElementById("p-position").value;
  document.getElementById("stats-inputs-container").innerHTML = formAlanlari(mevki)
    .map((alan) => {
      const t = ALANLAR[alan];
      const adim = t.yuzde ? ' step="0.1"' : t.basamak ? ' step="0.01"' : "";
      const ust = t.yuzde ? ' max="100"' : alan === "rating" ? ' max="10"' : "";
      return `
        <div class="col-6 col-md-3 col-lg-2">
          <label class="form-label" for="p-${alan.toLowerCase()}" title="${t.baslik || t.etiket}">${t.etiket}</label>
          <input type="number" min="0"${adim}${ust} id="p-${alan.toLowerCase()}" class="form-control form-control-sm" />
        </div>`;
    })
    .join("");
}

function editPlayer(id) {
  const oyuncu = allPlayers.find((p) => String(p._id) === String(id));
  if (!oyuncu) return;

  document.getElementById("p-name").value = oyuncu.name;
  document.getElementById("p-team").value = oyuncu.team;
  document.getElementById("p-position").value = oyuncu.position;
  document.getElementById("p-totalmatches").value = oyuncu.totalMatches ?? "";
  document.getElementById("p-starts11").value = oyuncu.starts11 ?? "";

  onPositionChange(oyuncu.position);
  for (const alan of formAlanlari(oyuncu.position)) {
    document.getElementById(`p-${alan.toLowerCase()}`).value = oyuncu[alan] ?? "";
  }

  editingPlayerId = id;
  document.getElementById("edit-banner-name").textContent = `${oyuncu.name} (${oyuncu.team})`;
  goster("edit-banner", true, "flex");
  document.getElementById("player-save-btn").textContent = "Değişiklikleri kaydet";
  document.getElementById("admin-actions").scrollIntoView({ behavior: "smooth" });
}

function cancelEdit() {
  editingPlayerId = null;
  goster("edit-banner", false);
  document.getElementById("player-save-btn").textContent = "Oyuncuyu kaydet";
  ["p-name", "p-totalmatches", "p-starts11"].forEach((id) => (document.getElementById(id).value = ""));
  onPositionChange();
}

async function addPlayer() {
  const bos = (x) => (x === "" ? null : x);
  const name = document.getElementById("p-name").value.trim();
  const team = document.getElementById("p-team").value;
  const position = document.getElementById("p-position").value;

  if (!name || !team) return bildir("Oyuncu adı ve takım zorunlu.", "hata");

  // Tüm istatistikler boş başlar, sadece seçili mevkinin kutuları doldurulur.
  // Böylece düzenlemede mevki değişirse eski mevkinin verisi kalmaz.
  const veri = { name, team, position };
  for (const alan of Object.keys(ALANLAR)) veri[alan] = null;
  veri.totalMatches = bos(document.getElementById("p-totalmatches").value);
  veri.starts11 = bos(document.getElementById("p-starts11").value);
  for (const alan of formAlanlari(position)) {
    veri[alan] = bos(document.getElementById(`p-${alan.toLowerCase()}`).value);
  }

  const duzenleme = Boolean(editingPlayerId);
  try {
    const res = await fetch(duzenleme ? `/api/players/${editingPlayerId}` : "/api/players", {
      method: duzenleme ? "PUT" : "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(veri),
    });
    // Sunucunun söylediği gerçek sebebi göster (ör. "Pas % 100'den büyük olamaz.")
    if (!res.ok) return bildir(await hataMesaji(res, "Oyuncu kaydedilemedi."), "hata");

    bildir(duzenleme ? `${name} güncellendi.` : `${name} eklendi.`, "basari");
    cancelEdit();
    if (!selectedTeam) selectedTeam = team;
    await fetchPlayers();
  } catch (err) {
    console.error(err);
  }
}

async function deletePlayer(id) {
  const oyuncu = allPlayers.find((p) => String(p._id) === String(id));
  if (!confirm(`${oyuncu ? oyuncu.name : "Bu oyuncu"} silinsin mi?`)) return;
  try {
    const res = await fetch(`/api/players/${id}`, { method: "DELETE", headers: authHeaders() });
    if (!res.ok) return bildir(await hataMesaji(res, "Oyuncu silinemedi."), "hata");
    bildir("Oyuncu silindi.", "basari");
    if (editingPlayerId === id) cancelEdit();
    fetchPlayers();
  } catch (err) {
    console.error(err);
  }
}

// ---------- Oyuncu karşılaştırma (radar grafiği) ----------

// Grafikteki değer, oyuncunun kendi mevkisinde en az bu kadar dakika (5 tam maç)
// oynamış oyuncular arasındaki yüzdelik dilimidir. Az oynayanlar kıyas havuzunu bozmasın.
const MIN_DAKIKA = 450;
const azOynamadi = (p) => Number(p.minutes) >= MIN_DAKIKA;
// Düşük olmasının iyi olduğu istatistikler: yüzdelikleri ters çevrilir
const AZI_IYI = ["foulsCommitted", "goalsConceded", "yellowCards"];
// Neredeyse herkesin 0 olduğu kırmızı kart grafikte anlam taşımaz
const RADAR_DISI = ["redCards"];
const KIYAS_RENKLERI = ["#2563eb", "#ea580c"];

let kiyasIdleri = [null, null];
let kiyasGrafigi = null;

// Sayım istatistiklerini 90 dakika başına çevirir; yüzde ve genel alanlar
// (reyting gibi) olduğu gibi kalır. Dakika yoksa ya da 0 ise null döner.
function doksanDakikaBasi(oyuncu, alan) {
  const x = oyuncu[alan];
  if (!deger(x)) return null;
  if (!oranlanir(alan)) return Number(x);
  const dakika = Number(oyuncu.minutes);
  if (!dakika) return null;
  return (Number(x) / dakika) * 90;
}

// Oyuncunun bir istatistikte mevkisindeki oyunculara göre yüzdelik dilimi (0-100)
function yuzdelikDilim(oyuncu, alan) {
  const kendi = doksanDakikaBasi(oyuncu, alan);
  if (kendi === null) return null;
  const havuz = allPlayers
    .filter((p) => p.position === oyuncu.position && azOynamadi(p))
    .map((p) => doksanDakikaBasi(p, alan))
    .filter((x) => x !== null);
  if (havuz.length === 0) return null;
  const altinda = havuz.filter((x) => x < kendi).length;
  const esit = havuz.filter((x) => x === kendi).length;
  const dilim = Math.round(((altinda + esit / 2) / havuz.length) * 100);
  return AZI_IYI.includes(alan) ? 100 - dilim : dilim;
}

const kiyasEtiketi = (p) => `${p.name} · ${p.team}`;

function karsilastirmaListesiniDoldur() {
  const liste = document.getElementById("cmp-liste");
  if (!liste) return;
  liste.innerHTML = allPlayers
    .map((p) => `<option value="${escapeHtml(kiyasEtiketi(p))}"></option>`)
    .join("");
}

function karsilastirmaSecimi(sira, metin) {
  const oyuncu = allPlayers.find((p) => kiyasEtiketi(p) === metin.trim());
  if (!oyuncu && metin.trim()) return bildir("Listeden bir oyuncu seç.", "hata");
  kiyasIdleri[sira] = oyuncu ? String(oyuncu._id) : null;
  karsilastirmayiCiz();
}

// Listedeki "Kıyasla" butonu: oyuncuyu boş olan ilk yuvaya koyar
function karsilastirmayaEkle(id) {
  id = String(id);
  if (kiyasIdleri.includes(id)) {
    bildir("Bu oyuncu zaten karşılaştırmada.", "bilgi");
  } else {
    const bos = kiyasIdleri.indexOf(null);
    // İki yuva da doluysa ikinci oyuncunun yerine geçer
    kiyasIdleri[bos === -1 ? 1 : bos] = id;
  }
  karsilastirmayiCiz();
  document.getElementById("compare-card").scrollIntoView({ behavior: "smooth", block: "start" });
}

function karsilastirmayiTemizle() {
  kiyasIdleri = [null, null];
  karsilastirmayiCiz();
}

// İki oyuncunun ortak gösterilebilir istatistikleri: iki mevkide de olan ve
// iki oyuncuda da verisi bulunan alanlar
function ortakAlanlar(a, b) {
  return ["rating", ...MEVKI_ALANLARI[a.position]].filter(
    (alan) =>
      !RADAR_DISI.includes(alan) &&
      (alan === "rating" || MEVKI_ALANLARI[b.position].includes(alan)) &&
      yuzdelikDilim(a, alan) !== null &&
      yuzdelikDilim(b, alan) !== null,
  );
}

function kiyasHucresi(oyuncu, alan, kazanan) {
  const toplam = hucre(alan, oyuncu[alan]);
  const oran = doksanDakikaBasi(oyuncu, alan);
  const alt =
    !oranlanir(alan) || oran === null
      ? ""
      : `<span class="mac-basi">${oran.toFixed(2)} / 90 dk</span>`;
  return `<td class="sayi ${kazanan ? "kazanan" : ""}">${toplam}${alt}</td>`;
}

function karsilastirmayiCiz() {
  const sonuc = document.getElementById("cmp-sonuc");
  if (!sonuc) return;
  const secilenler = kiyasIdleri.map((id) => allPlayers.find((p) => String(p._id) === id) || null);

  // Seçim kutularını güncel tut (oyuncu silinmiş olabilir)
  ["cmp-a", "cmp-b"].forEach((kutu, i) => {
    document.getElementById(kutu).value = secilenler[i] ? kiyasEtiketi(secilenler[i]) : "";
    if (!secilenler[i]) kiyasIdleri[i] = null;
  });

  if (kiyasGrafigi) {
    kiyasGrafigi.destroy();
    kiyasGrafigi = null;
  }

  const [a, b] = secilenler;
  if (!a || !b) {
    sonuc.innerHTML = `<div class="bos-durum"><strong>${a || b ? "Bir oyuncu daha seç" : "İki oyuncu seç"}</strong>Aynı ya da yakın mevkideki iki oyuncu en anlamlı karşılaştırmayı verir.</div>`;
    return;
  }

  const alanlar = ortakAlanlar(a, b);
  if (alanlar.length < 3) {
    sonuc.innerHTML = `<div class="bos-durum"><strong>Ortak istatistik yetersiz</strong>${escapeHtml(a.position)} ile ${escapeHtml(b.position)} arasında grafik çizilecek kadar ortak veri yok. Yakın mevkiden bir oyuncu seç.</div>`;
    return;
  }

  const dilimler = [a, b].map((p) => alanlar.map((alan) => yuzdelikDilim(p, alan)));

  const satirlar = alanlar
    .map((alan, i) => {
      const [da, db] = [dilimler[0][i], dilimler[1][i]];
      return `
        <tr>
          <td class="ps-3">${ALANLAR[alan].baslik || ALANLAR[alan].etiket}</td>
          ${kiyasHucresi(a, alan, da > db)}
          ${kiyasHucresi(b, alan, db > da)}
        </tr>`;
    })
    .join("");

  const ayniMevki = a.position === b.position;
  const azMac = [a, b].filter((p) => !azOynamadi(p));

  sonuc.innerHTML = `
    <div class="row g-4 align-items-start">
      <div class="col-lg-6">
        <div class="kiyas-grafik"><canvas id="cmp-radar" aria-label="İki oyuncunun radar grafiği" role="img"></canvas></div>
      </div>
      <div class="col-lg-6">
        <div class="tablo-kap">
          <table class="tablo kiyas-tablo">
            <thead>
              <tr>
                <th class="ps-3">İstatistik</th>
                <th class="sayi" style="color:${KIYAS_RENKLERI[0]}">${escapeHtml(a.name)}</th>
                <th class="sayi" style="color:${KIYAS_RENKLERI[1]}">${escapeHtml(b.name)}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td class="ps-3">Mevki · Maç · Dakika</td>
                <td class="sayi">${escapeHtml(a.position)} · ${hucre("totalMatches", a.totalMatches)} · ${hucre("minutes", a.minutes)}</td>
                <td class="sayi">${escapeHtml(b.position)} · ${hucre("totalMatches", b.totalMatches)} · ${hucre("minutes", b.minutes)}</td>
              </tr>
              ${satirlar}
            </tbody>
          </table>
        </div>
        <p class="kiyas-not mt-2 mb-0">
          Kalın değer, mevkisine göre daha üst dilimde olan oyuncuyu gösterir. Sayılar 90 dakika başına çevrilerek kıyaslanır; faul, sarı kart ve yenilen golde az olan iyidir.
          ${ayniMevki ? "" : " Oyuncular farklı mevkide: her biri kendi mevkisindeki oyunculara göre değerlendirilir."}
          ${azMac.length ? ` ${azMac.map((p) => escapeHtml(p.name)).join(" ve ")} ${MIN_DAKIKA} dakikadan az oynadı; dilim yanıltıcı olabilir.` : ""}
        </p>
      </div>
    </div>`;

  if (typeof Chart === "undefined") return; // grafik kütüphanesi yüklenemediyse tablo yine de görünür

  const veriSeti = (p, i) => ({
    label: p.name,
    data: dilimler[i],
    borderColor: KIYAS_RENKLERI[i],
    backgroundColor: KIYAS_RENKLERI[i] + "26",
    pointBackgroundColor: KIYAS_RENKLERI[i],
    borderWidth: 2,
    pointRadius: 3,
  });

  kiyasGrafigi = new Chart(document.getElementById("cmp-radar"), {
    type: "radar",
    data: {
      labels: alanlar.map((alan) => ALANLAR[alan].etiket),
      datasets: [veriSeti(a, 0), veriSeti(b, 1)],
    },
    options: {
      maintainAspectRatio: false,
      scales: {
        r: {
          min: 0,
          max: 100,
          ticks: { stepSize: 25, display: false },
          grid: { color: "#e5e9f0" },
          angleLines: { color: "#e5e9f0" },
          pointLabels: { font: { family: "Inter", size: 12, weight: "600" }, color: "#334155" },
        },
      },
      plugins: {
        legend: { position: "bottom", labels: { font: { family: "Inter" }, usePointStyle: true, boxWidth: 8, boxHeight: 8 } },
        tooltip: {
          callbacks: {
            label: (ctx) => {
              const oyuncu = [a, b][ctx.datasetIndex];
              const alan = alanlar[ctx.dataIndex];
              return ` ${oyuncu.name}: ${ctx.raw}. yüzdelik (${hucre(alan, oyuncu[alan]).replace(/<[^>]+>/g, "")})`;
            },
          },
        },
      },
    },
  });
}

// ---------- Yöneticilik başvurusu (Kullanıcı) ----------

async function loadRequestPanelTeams() {
  try {
    const res = await fetch("/api/players/teams");
    const liste = await res.json();
    document.getElementById("req-team-select").innerHTML = liste
      .map((t) => `<option value="${escapeHtml(t.name)}">${escapeHtml(t.name)}</option>`)
      .join("");
  } catch (err) {
    console.error("Başvuru takımları yüklenemedi:", err);
  }
}

async function checkMyRequestStatus() {
  const me = await fetchMe().catch(() => null);
  if (!me) return;
  const bekliyor = me.adminRequested === true;

  document.getElementById("request-status-badge").innerHTML = bekliyor
    ? `<span class="badge text-bg-warning">Onay bekliyor${me.responsibleTeam ? " · " + escapeHtml(me.responsibleTeam) : ""}</span>`
    : `<span class="badge text-bg-light border">Başvuruya açık</span>`;
  document.getElementById("req-reason-input").disabled = bekliyor;
  document.getElementById("req-team-select").disabled = bekliyor;
  const btn = document.getElementById("req-send-btn");
  btn.disabled = bekliyor;
  btn.textContent = bekliyor ? "Gönderildi" : "Başvur";
}

async function sendAdminRequest() {
  const requestedTeam = document.getElementById("req-team-select").value;
  const adminReason = document.getElementById("req-reason-input").value.trim();
  if (!adminReason) return bildir("Kısa bir gerekçe yaz.", "hata");

  try {
    const res = await fetch("/api/auth/send-panel-request", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ adminReason, requestedTeam }),
    });
    if (!res.ok) return bildir(await hataMesaji(res, "Başvuru gönderilemedi."), "hata");
    bildir("Başvurun Kurucu Admin'e gönderildi.", "basari");
    checkMyRequestStatus();
  } catch (err) {
    console.error(err);
  }
}

// ---------- Kurucu Admin paneli ----------

async function fetchPendingAdmins() {
  try {
    const res = await fetch("/api/auth/pending-admins", { headers: authHeaders() });
    const bekleyenler = await res.json();
    const kap = document.getElementById("pending-admins-list");

    if (bekleyenler.length === 0) {
      kap.innerHTML = `<div class="text-secondary small">Bekleyen başvuru yok.</div>`;
      return;
    }

    kap.innerHTML = bekleyenler
      .map(
        (u) => `
        <div class="bekleyen d-flex flex-column flex-md-row gap-3 justify-content-between align-items-md-center">
          <div>
            <div class="fw-semibold">${escapeHtml(u.username)} <span class="text-secondary fw-normal small">${escapeHtml(u.email)}</span></div>
            <div class="mt-1"><span class="rozet-takim">${escapeHtml(u.responsibleTeam || "Takım seçilmemiş")}</span></div>
            <div class="text-secondary small mt-2">"${escapeHtml(u.adminReason || "Gerekçe yazılmamış")}"</div>
          </div>
          <div class="d-flex align-items-center gap-2">
            <select id="role-select-${u._id}" class="form-select form-select-sm" style="width: 140px">
              <option value="Admin">Takım Admini</option>
              <option value="Süper Admin">Süper Admin</option>
            </select>
            <button class="btn btn-sm btn-yesil px-3" onclick="processAdminApproval('${u._id}')">Onayla</button>
            <button class="btn btn-sm btn-outline-danger px-3" onclick="rejectAdmin('${u._id}')">Reddet</button>
          </div>
        </div>`,
      )
      .join("");
  } catch (err) {
    console.error("Bekleyen başvurular yüklenemedi:", err);
  }
}

async function fetchActiveAdmins() {
  try {
    const res = await fetch("/api/auth/active-admins", { headers: authHeaders() });
    const adminler = await res.json();
    const tbody = document.getElementById("active-admins-list-body");

    if (adminler.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" class="text-center text-secondary py-3">Aktif yönetici yok.</td></tr>`;
      return;
    }

    tbody.innerHTML = adminler
      .map(
        (a) => `
        <tr>
          <td class="ps-3 fw-semibold">${escapeHtml(a.username)}</td>
          <td class="text-secondary">${escapeHtml(a.email)}</td>
          <td><span class="badge ${a.role === "Süper Admin" ? "text-bg-success" : "text-bg-primary"}">${a.role === "Süper Admin" ? "Süper Admin" : "Takım Admini"}</span></td>
          <td>${a.responsibleTeam ? `<span class="rozet-takim">${escapeHtml(a.responsibleTeam)}</span>` : `<span class="text-secondary">Tüm takımlar</span>`}</td>
          <td class="pe-3 text-end text-nowrap">
            <button class="islem-btn me-1" data-team="${escapeHtml(a.responsibleTeam)}" onclick="changeAdminTeam('${a._id}', this.dataset.team)">Kulüp değiştir</button>
            <button class="islem-btn sil" data-username="${escapeHtml(a.username)}" onclick="removeAdminFromServer('${a._id}', this.dataset.username)">Yetkiyi al</button>
          </td>
        </tr>`,
      )
      .join("");
  } catch (err) {
    console.error("Aktif yöneticiler yüklenemedi:", err);
  }
}

async function processAdminApproval(userId) {
  const targetRole = document.getElementById(`role-select-${userId}`).value;
  try {
    const res = await fetch(`/api/auth/approve-admin/${userId}`, {
      method: "PUT",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ targetRole }),
    });
    if (!res.ok) return bildir(await hataMesaji(res, "Onaylanamadı."), "hata");
    bildir("Başvuru onaylandı.", "basari");
    fetchPendingAdmins();
    fetchActiveAdmins();
  } catch (err) {
    console.error("Onaylama hatası:", err);
  }
}

async function rejectAdmin(userId) {
  if (!confirm("Bu başvuru reddedilsin mi?")) return;
  try {
    const res = await fetch(`/api/auth/reject-admin/${userId}`, { method: "PUT", headers: authHeaders() });
    if (!res.ok) return bildir(await hataMesaji(res, "Reddedilemedi."), "hata");
    bildir("Başvuru reddedildi.", "basari");
    fetchPendingAdmins();
  } catch (err) {
    console.error("Reddetme hatası:", err);
  }
}

async function removeAdminFromServer(userId, username) {
  if (!confirm(`${username} kullanıcısının yöneticilik yetkisi alınsın mı?`)) return;
  try {
    const res = await fetch(`/api/auth/remove-admin/${userId}`, { method: "DELETE", headers: authHeaders() });
    if (!res.ok) return bildir(await hataMesaji(res, "Yetki alınamadı."), "hata");
    bildir(`${username} artık Kullanıcı.`, "basari");
    fetchActiveAdmins();
  } catch (err) {
    console.error(err);
  }
}

// Yöneticinin sorumlu olduğu kulübü değiştirme penceresi
function changeAdminTeam(userId, currentTeam) {
  const secenekler = [
    `<option value="" ${!currentTeam ? "selected" : ""}>Tüm takımlar (genel yönetim)</option>`,
    ...takimlar.map(
      (t) =>
        `<option value="${escapeHtml(t.name)}" ${temizleMetin(t.name) === temizleMetin(currentTeam) ? "selected" : ""}>${escapeHtml(t.name)}</option>`,
    ),
  ].join("");

  const perde = document.createElement("div");
  perde.style.cssText =
    "position:fixed;inset:0;background:rgba(11,22,38,.45);z-index:9999;display:flex;align-items:center;justify-content:center;";
  perde.innerHTML = `
    <div class="kart p-4" style="max-width:380px;width:90%">
      <h2 class="h6 fw-bold mb-1">Sorumlu kulübü değiştir</h2>
      <p class="text-secondary small mb-3">Takım Admini sadece seçilen kulübün oyuncularını düzenleyebilir.</p>
      <select id="modal-new-team-select" class="form-select">${secenekler}</select>
      <div class="d-flex justify-content-end gap-2 mt-4">
        <button id="btn-modal-cancel" class="btn btn-light border">Vazgeç</button>
        <button id="btn-modal-save" class="btn btn-ana">Kaydet</button>
      </div>
    </div>`;
  document.body.appendChild(perde);

  perde.addEventListener("click", (e) => e.target === perde && perde.remove());
  document.getElementById("btn-modal-cancel").onclick = () => perde.remove();
  document.getElementById("btn-modal-save").onclick = async () => {
    const res = await fetch(`/api/auth/update-admin-team/${userId}`, {
      method: "PUT",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ newTeam: document.getElementById("modal-new-team-select").value }),
    });
    if (!res.ok) return bildir(await hataMesaji(res, "Kulüp değiştirilemedi."), "hata");
    bildir("Sorumlu kulüp güncellendi.", "basari");
    perde.remove();
    fetchActiveAdmins();
  };
}
