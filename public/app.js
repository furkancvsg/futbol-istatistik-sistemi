let allPlayers = [];
let editingPlayerId = null;

// --- GÜNCELLEME: SİTEYE GİRİŞTE AKILLI HAFIZA KONTROLÜ ---
window.onload = () => {
  // Önce kalıcı hafızaya bak, yoksa geçici seans hafızasına bak
  const token =
    localStorage.getItem("token") || sessionStorage.getItem("token");
  const role = localStorage.getItem("role") || sessionStorage.getItem("role");

  if (token && role) {
    // Eğer seans hafızasındaysa, diğer fonksiyonların tetiklenmesi için local'e geçici kopyala
    if (sessionStorage.getItem("token")) {
      localStorage.setItem("token", sessionStorage.getItem("token"));
      localStorage.setItem("role", sessionStorage.getItem("role"));
    }
    showDashboard();
  } else {
    showLogin();
  }
};

function showRegister() {
  document.getElementById("auth-section").style.display = "none";
  document.getElementById("register-section").style.display = "flex";
}

function showLogin() {
  document.getElementById("register-section").style.display = "none";
  document.getElementById("auth-section").style.display = "flex";
}

function showDashboard() {
  document.getElementById("auth-section").style.display = "none";
  if (document.getElementById("register-section")) {
    document.getElementById("register-section").style.display = "none";
  }
  document.getElementById("main-content").style.display = "block";
  document.getElementById("logout-btn").style.display = "block";

  const role = localStorage.getItem("role") || sessionStorage.getItem("role");

  if (role === "Admin" || role === "Kurucu Admin") {
    document.getElementById("admin-actions").style.display = "block";
  } else {
    document.getElementById("admin-actions").style.display = "none";
  }

  if (role === "Kurucu Admin") {
    document.getElementById("creator-panel").style.display = "block";
    fetchPendingAdmins();
  } else {
    document.getElementById("creator-panel").style.display = "none";
  }

  // YENİ: Önce puan durumunu basıyoruz, oyuncuları hemen çekmiyoruz
  renderLeagueTable();
  fetchPlayers();
}

function toggleReasonField() {
  const isChecked = document.getElementById("reg-admin-request").checked;
  const container = document.getElementById("reason-field-container");
  container.style.display = isChecked ? "block" : "none";
}

async function register() {
  const name = document.getElementById("reg-name").value.trim();
  const email = document.getElementById("reg-email").value.trim();
  const password = document.getElementById("reg-password").value;
  const requestAdmin = document.getElementById("reg-admin-request").checked;
  const adminReason = document.getElementById("reg-admin-reason").value.trim();

  if (!name || !email || !password) return alert("Lütfen tüm alanları doldur!");
  if (requestAdmin && !adminReason)
    return alert("Adminlik başvurusu için lütfen bir gerekçe yazın!");

  try {
    const res = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        email,
        password,
        requestAdmin,
        adminReason,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      alert(data.message || "Kayıt başarılı!");
      document.getElementById("reg-admin-request").checked = false;
      document.getElementById("reg-admin-reason").value = "";
      toggleReasonField();
      showLogin();
    } else alert(data.error || "Kayıt başarısız oldu!");
  } catch (err) {
    console.error(err);
  }
}

// --- GÜNCELLEME: BENİ HATIRLA DESTEKLİ GİRİŞ FONKSİYONU ---
async function login() {
  const email = document.getElementById("login-email").value;
  const password = document.getElementById("login-password").value;
  // HTML'e eklediğimiz "Oturumu açık tut" checkbox'ının durumu
  const rememberMe = document.getElementById("login-remember")
    ? document.getElementById("login-remember").checked
    : false;

  try {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();

    if (res.ok) {
      if (rememberMe) {
        // İŞARETLİ: Bilgileri kalıcı hafızaya (localStorage) göm
        localStorage.setItem("token", data.token);
        localStorage.setItem("role", data.role);
        sessionStorage.removeItem("token");
        sessionStorage.removeItem("role");
      } else {
        // İŞARETSİZ: Bilgileri geçici tarayıcı seansına (sessionStorage) göm, local'i temiz tut
        localStorage.removeItem("token");
        localStorage.removeItem("role");
        sessionStorage.setItem("token", data.token);
        sessionStorage.setItem("role", data.role);
      }
      showDashboard();
    } else {
      alert(data.error || "Giriş başarısız!");
    }
  } catch (err) {
    console.error(err);
  }
}

async function fetchPlayers() {
  try {
    const res = await fetch("/api/players");
    allPlayers = await res.json();
    allPlayers.sort((a, b) => b.goals - a.goals);

    // Eğer önceden bir takım seçiliyse veriler güncellendiğinde listeyi koru
    if (selectedTeam) {
      selectTeamForAnalysis(selectedTeam);
    } else {
      // İlk açılışta hoca bir şey görebilsin diye boş bırakmak yerine hafif bir uyarı basıyoruz
      document.getElementById("player-list-container").innerHTML = `
        <div class="alert alert-info text-center mt-4 shadow-sm">
          💡 Analiz detaylarını görmek için lütfen yukarıdaki puan durumundan bir takıma tıklayın.
        </div>`;
    }
  } catch (err) {
    console.error("Veriler yüklenemedi!");
  }
}

function renderPlayerList(players) {
  const role = localStorage.getItem("role") || sessionStorage.getItem("role");
  const isAdmin = role === "Admin" || role === "Kurucu Admin";

  const categories = ["Forvet", "Orta Saha", "Defans", "Kaleci"];

  let html = `<h3 class="mt-4 mb-3" style="font-weight: 700; color: #212529;">Mevki Bazlı Detaylı Performans Analizi</h3>`;

  categories.forEach((cat) => {
    const catPlayers = players.filter((p) => p.position === cat);
    if (catPlayers.length === 0) return;

    // --- YENİ VİZYON: BAŞLIKLAR GÜNCELLENDİ ---
    let thFields = "";
    if (cat === "Forvet") {
      thFields = `<th class="text-center">Gol</th><th class="text-center">Asist</th><th class="text-center">Skor Katkısı (G+A)</th><th class="text-center">xG</th><th class="text-center">G-xG</th>`;
    } else if (cat === "Orta Saha") {
      // Orta sahalara hem gol/asist hem de oyun kurma özelliklerini bir arada koyduk!
      thFields = `<th class="text-center">Gol</th><th class="text-center">Asist</th><th class="text-center">Skor Katkısı (G+A)</th><th class="text-center">Kilit Pas</th><th class="text-center">Pas %</th>`;
    } else if (cat === "Defans") {
      thFields = `<th class="text-center">Gol</th><th class="text-center">Asist</th><th class="text-center">Top Çalma</th><th class="text-center">Pas Arası</th>`;
    } else if (cat === "Kaleci") {
      thFields = `<th class="text-center">Kurtarış</th><th class="text-center">Clean Sheet</th>`;
    }

    html += `
      <h5 class="mt-3 text-secondary fw-bold" style="font-size:15px; border-left: 4px solid #0b1f33; padding-left:8px;">${cat} Bölgesi</h5>
      <div class="table-responsive shadow-sm rounded mb-4">
        <table class="table table-sm table-hover align-middle bg-white m-0" style="font-size: 14px;">
            <thead style="background-color: #0b1f33; color: #ffffff;">
                <tr>
                    <th class="py-2 ps-3" style="width:25%;">Oyuncu Adı</th>
                    <th class="py-2" style="width:20%;">Takım</th>
                    ${thFields}
                    ${isAdmin ? "<th class='py-2 text-end' style='width:15%; padding-right:15px;'>İşlemler</th>" : ""}
                </tr>
            </thead>
            <tbody>
                ${catPlayers
                  .map((p) => {
                    let tdFields = "";
                    const goals = parseInt(p.goals) || 0;
                    const assists = parseInt(p.assists) || 0;
                    const totalContribution = goals + assists; // Toplam Skor Katkısı (Gol + Asist)

                    if (cat === "Forvet") {
                      const diff = (goals - (parseFloat(p.xG) || 0)).toFixed(2);
                      const diffClass =
                        diff > 0
                          ? "text-success fw-bold"
                          : diff < 0
                            ? "text-danger fw-bold"
                            : "text-muted";
                      tdFields = `
                      <td class="text-center fw-bold">${goals}</td>
                      <td class="text-center">${assists}</td>
                      <td class="text-center table-warning fw-bold">${totalContribution}</td>
                      <td class="text-center text-primary">${(p.xG || 0).toFixed(2)}</td>
                      <td class="text-center ${diffClass}">${diff > 0 ? "+" : ""}${diff}</td>
                    `;
                    } else if (cat === "Orta Saha") {
                      // Orta sahaların hem gol/asisti hem de (G+A) toplamı artık kabak gibi görünüyor!
                      tdFields = `
                      <td class="text-center fw-bold text-dark">${goals}</td>
                      <td class="text-center text-dark">${assists}</td>
                      <td class="text-center table-warning fw-bold">${totalContribution}</td>
                      <td class="text-center text-info fw-semibold">${p.keyPasses || 0}</td>
                      <td class="text-center text-success fw-semibold">%${p.passAccuracy || 0}</td>
                    `;
                    } else if (cat === "Defans") {
                      // Defans oyuncusu gol veya asist yaptıysa o da tabloda parlayacak
                      tdFields = `
                      <td class="text-center">${goals}</td>
                      <td class="text-center">${assists}</td>
                      <td class="text-center text-dark fw-semibold">${p.tackles || 0}</td>
                      <td class="text-center text-dark fw-semibold">${p.interceptions || 0}</td>
                    `;
                    } else if (cat === "Kaleci") {
                      tdFields = `
                      <td class="text-center text-danger dw-bold">${p.saves || 0}</td>
                      <td class="text-center text-success fw-bold">${p.cleanSheets || 0} Maç</td>
                    `;
                    }

                    return `
                    <tr>
                        <td class="fw-bold ps-3 py-2">${p.name}</td>
                        <td class="text-secondary">${p.team}</td>
                        ${tdFields}
                        ${
                          isAdmin
                            ? `
                            <td class="text-end" style="padding-right:15px;">
                                <button class="btn btn-sm btn-link text-warning p-0 me-2" style="text-decoration:none; font-weight:600;" onclick="editPlayer('${p._id}')">Düzenle</button>
                                <button class="btn btn-sm btn-link text-danger p-0" style="text-decoration:none; font-weight:600;" onclick="deletePlayer('${p._id}')">Sil</button>
                            </td>
                        `
                            : ""
                        }
                    </tr>
                  `;
                  })
                  .join("")}
            </tbody>
        </table>
      </div>
    `;
  });

  document.getElementById("player-list-container").innerHTML = html;
}

function editPlayer(id) {
  const player = allPlayers.find((p) => p._id === id);
  if (!player) return;

  document.getElementById("p-name").value = player.name;
  document.getElementById("p-team").value = player.team;
  document.getElementById("p-position").value = player.position;

  // Önce form kutularını o pozisyona göre açalım
  onPositionChange(player.position);

  // Sonra içlerini dolduralım
  if (player.position === "Forvet") {
    document.getElementById("p-goals").value = player.goals;
    document.getElementById("p-assists").value = player.assists;
    document.getElementById("p-xg").value = player.xG || "";
  } else if (player.position === "Orta Saha") {
    document.getElementById("p-goals").value = player.goals;
    document.getElementById("p-assists").value = player.assists;
    document.getElementById("p-keypasses").value = player.keyPasses;
    document.getElementById("p-passaccuracy").value = player.passAccuracy;
  } else if (player.position === "Defans") {
    document.getElementById("p-tackles").value = player.tackles;
    document.getElementById("p-interceptions").value = player.interceptions;
  } else if (player.position === "Kaleci") {
    document.getElementById("p-saves").value = player.saves;
    document.getElementById("p-cleansheets").value = player.cleanSheets;
  }

  editingPlayerId = id;
  const btn = document.querySelector("#admin-actions button");
  btn.textContent = "Değişiklikleri Kaydet";
  btn.className = "btn btn-warning btn-sm w-100 fw-bold";
}

async function addPlayer() {
  const name = document.getElementById("p-name").value.trim();
  const team = document.getElementById("p-team").value.trim();
  const position = document.getElementById("p-position").value;

  if (!name || !team) return alert("Lütfen ad ve takım alanlarını doldurun!");

  // Seçilen pozisyona göre verileri topluyoruz kanka
  const playerData = { name, team, position };

  if (position === "Forvet") {
    playerData.goals = document.getElementById("p-goals").value || 0;
    playerData.assists = document.getElementById("p-assists").value || 0;
    playerData.xG = document.getElementById("p-xg").value || 0;
  } else if (position === "Orta Saha") {
    playerData.goals = document.getElementById("p-goals").value || 0;
    playerData.assists = document.getElementById("p-assists").value || 0;
    playerData.keyPasses = document.getElementById("p-keypasses").value || 0;
    playerData.passAccuracy =
      document.getElementById("p-passaccuracy").value || 0;
  } else if (position === "Defans") {
    playerData.tackles = document.getElementById("p-tackles").value || 0;
    playerData.interceptions =
      document.getElementById("p-interceptions").value || 0;
  } else if (position === "Kaleci") {
    playerData.saves = document.getElementById("p-saves").value || 0;
    playerData.cleanSheets =
      document.getElementById("p-cleansheets").value || 0;
  }

  let res;
  const currentToken =
    localStorage.getItem("token") || sessionStorage.getItem("token");
  const headers = {
    "Content-Type": "application/json",
    Authorization: "Bearer " + currentToken,
  };

  if (editingPlayerId) {
    res = await fetch(`/api/players/${editingPlayerId}`, {
      method: "PUT",
      headers,
      body: JSON.stringify(playerData),
    });
  } else {
    res = await fetch("/api/players", {
      method: "POST",
      headers,
      body: JSON.stringify(playerData),
    });
  }

  if (res.ok) {
    document.getElementById("p-name").value = "";
    document.getElementById("p-team").value = "";
    editingPlayerId = null;
    const btn = document.querySelector("#admin-actions button");
    btn.textContent = "Ekle";
    btn.className = "btn btn-success btn-sm w-100";
    onPositionChange(); // Formu varsayılana sıfırla
    fetchPlayers();
  }
}

async function deletePlayer(id) {
  if (!confirm("Bu oyuncuyu silmek istediğine emin misin?")) return;
  const currentToken =
    localStorage.getItem("token") || sessionStorage.getItem("token");
  const res = await fetch(`/api/players/${id}`, {
    method: "DELETE",
    headers: { Authorization: "Bearer " + currentToken },
  });
  if (res.ok) fetchPlayers();
}

function filterPlayers() {
  const searchText = document
    .getElementById("search-input")
    .value.toLowerCase();
  const filtered = allPlayers.filter(
    (p) =>
      p.name.toLowerCase().includes(searchText) ||
      p.team.toLowerCase().includes(searchText),
  );
  renderPlayerList(filtered);
}

async function fetchPendingAdmins() {
  try {
    const res = await fetch("/api/auth/pending-admins");
    const pendingUsers = await res.json();
    const listContainer = document.getElementById("pending-admins-list");
    if (pendingUsers.length === 0) {
      listContainer.innerHTML = `<div class="text-muted small p-2">Bekleyen adminlik başvurusu bulunmuyor.</div>`;
      return;
    }
    listContainer.innerHTML = pendingUsers
      .map(
        (u) => `
      <div class="list-group-item d-flex justify-content-between align-items-center py-3">
        <div>
          <strong class="text-dark">${u.username}</strong> <span class="text-secondary small">(${u.email})</span>
          <div class="text-muted small mt-1" style="font-style: italic;"><strong>Talep Gerekçesi:</strong> "${u.adminReason || "Belirtilmedi"}"</div>
        </div>
        <div class="btn-group">
          <button class="btn btn-sm btn-success fw-bold px-3" onclick="approveAdmin('${u._id}')">Onayla 👑</button>
          <button class="btn btn-sm btn-danger fw-bold px-3" onclick="rejectAdmin('${u._id}')">Reddet ❌</button>
        </div>
      </div>
    `,
      )
      .join("");
  } catch (err) {
    console.error(err);
  }
}

async function approveAdmin(userId) {
  try {
    const res = await fetch(`/api/auth/approve-admin/${userId}`, {
      method: "PUT",
    });
    if (res.ok) {
      alert("Başarıyla onaylandı! 👑");
      fetchPendingAdmins();
    }
  } catch (err) {
    console.error(err);
  }
}

async function rejectAdmin(userId) {
  if (!confirm("Bu başvuruyu reddetmek istediğine emin misin?")) return;
  try {
    const res = await fetch(`/api/auth/reject-admin/${userId}`, {
      method: "PUT",
    });
    if (res.ok) {
      alert("Başvuru reddedildi. ❌");
      fetchPendingAdmins();
    }
  } catch (err) {
    console.error(err);
  }
}

// --- GÜNCELLEME: ÇIKIŞ YAPILDIĞINDA İKİ HAFIZAYI DA SIFIRLA ---
function logout() {
  localStorage.removeItem("token");
  localStorage.removeItem("role");
  sessionStorage.removeItem("token");
  sessionStorage.removeItem("role");
  location.reload();
}
function onPositionChange(selectedPos = null) {
  const pos = selectedPos || document.getElementById("p-position").value;
  const container = document.getElementById("stats-inputs-container");

  if (pos === "Forvet") {
    container.innerHTML = `
      <div class="col-md-4"><input type="number" id="p-goals" class="form-control form-control-sm" placeholder="Gol" /></div>
      <div class="col-md-4"><input type="number" id="p-assists" class="form-control form-control-sm" placeholder="Asist" /></div>
      <div class="col-md-4"><input type="number" step="0.01" id="p-xg" class="form-control form-control-sm" placeholder="xG" /></div>
    `;
  } else if (pos === "Orta Saha") {
    container.innerHTML = `
      <div class="col-md-3"><input type="number" id="p-goals" class="form-control form-control-sm" placeholder="Gol" /></div>
      <div class="col-md-3"><input type="number" id="p-assists" class="form-control form-control-sm" placeholder="Asist" /></div>
      <div class="col-md-3"><input type="number" id="p-keypasses" class="form-control form-control-sm" placeholder="Kilit Pas" /></div>
      <div class="col-md-3"><input type="number" step="0.1" id="p-passaccuracy" class="form-control form-control-sm" placeholder="Pas İsabet %" /></div>
    `;
  } else if (pos === "Defans") {
    container.innerHTML = `
      <div class="col-md-6"><input type="number" id="p-tackles" class="form-control form-control-sm" placeholder="Top Çalma" /></div>
      <div class="col-md-6"><input type="number" id="p-interceptions" class="form-control form-control-sm" placeholder="Pas Arası" /></div>
    `;
  } else if (pos === "Kaleci") {
    container.innerHTML = `
      <div class="col-md-6"><input type="number" id="p-saves" class="form-control form-control-sm" placeholder="Kurtarış" /></div>
      <div class="col-md-6"><input type="number" id="p-cleansheets" class="form-control form-control-sm" placeholder="Clean Sheet (Gol Yememe)" /></div>
    `;
  }
}
let selectedTeam = null; // O an hangi takımın oyuncularına baktığımızı tutacak

// Sahte Puan Durumu Verisi (Hoca görsün diye jilet gibi hazırladık)
function renderLeagueTable() {
  const teams = [
    {
      rank: 1,
      name: "Galatasaray",
      o: 34,
      g: 28,
      b: 4,
      m: 2,
      ag: 85,
      yg: 22,
      av: 63,
      p: 88,
    },
    {
      rank: 2,
      name: "Fenerbahçe",
      o: 34,
      g: 26,
      b: 5,
      m: 3,
      ag: 82,
      yg: 25,
      av: 57,
      p: 83,
    },
    {
      rank: 3,
      name: "Beşiktaş",
      o: 34,
      g: 20,
      b: 7,
      m: 7,
      ag: 64,
      yg: 36,
      av: 28,
      p: 67,
    },
  ];

  const tbody = document.getElementById("league-table-body");
  tbody.innerHTML = teams
    .map(
      (t) => `
    <tr onclick="selectTeamForAnalysis('${t.name}')" style="cursor: pointer;" class="${selectedTeam === t.name ? "table-primary fw-bold" : ""}">
      <td class="ps-3 py-2 fw-bold">${t.rank}</td>
      <td class="text-primary fw-semibold">
        🛡️ ${t.name} <span class="text-muted small" style="font-size:11px;">(Tıkla ve İncele)</span>
      </td>
      <td class="text-center">${t.o}</td>
      <td class="text-center">${t.g}</td>
      <td class="text-center">${t.b}</td>
      <td class="text-center">${t.m}</td>
      <td class="text-center">${t.ag}</td>
      <td class="text-center">${t.yg}</td>
      <td class="text-center">${t.av}</td>
      <td class="text-center fw-bold" style="background-color: #f8f9fa;">${t.p}</td>
    </tr>
  `,
    )
    .join("");
}

// Takıma tıklandığında tetiklenecek fonksiyon
function selectTeamForAnalysis(teamName) {
  selectedTeam = teamName;
  renderLeagueTable(); // Puan durumundaki seçili satırı renklendirmek için yeniliyoruz

  // Ana oyuncu listesinden sadece o takımın adamlarını filtreleyip alt tablolara gönderiyoruz kanka
  const filteredPlayers = allPlayers.filter(
    (p) => p.team.toLowerCase() === teamName.toLowerCase(),
  );
  renderPlayerList(filteredPlayers);

  // Sayfayı hafifçe aşağı kaydıralım ki tablolar direkt gözüksün
  document
    .getElementById("player-list-container")
    .scrollIntoView({ behavior: "smooth" });
}
