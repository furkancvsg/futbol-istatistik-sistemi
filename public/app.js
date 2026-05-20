let allPlayers = [];
let editingPlayerId = null;
let selectedTeam = null; // O an hangi takımın oyuncularına baktığımızı tutacak

// --- 1. SİTEYE GİRİŞTE AKILLI HAFIZA KONTROLÜ ---
window.onload = () => {
  const token =
    localStorage.getItem("token") || sessionStorage.getItem("token");
  const role = localStorage.getItem("role") || sessionStorage.getItem("role");

  if (token && role) {
    if (sessionStorage.getItem("token")) {
      localStorage.setItem("token", sessionStorage.getItem("token"));
      localStorage.setItem("role", sessionStorage.getItem("role"));
      localStorage.setItem(
        "responsibleTeam",
        sessionStorage.getItem("responsibleTeam") || "",
      );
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

  const currentRole =
    localStorage.getItem("role") || sessionStorage.getItem("role");
  const currentTeam =
    localStorage.getItem("responsibleTeam") ||
    sessionStorage.getItem("responsibleTeam") ||
    "";

  document.getElementById("user-profile-badge").style.display = "block";
  const roleBadgeObj = document.getElementById("nav-role-badge");

  if (currentRole === "Kurucu Admin") {
    roleBadgeObj.textContent = "👑 Kurucu Admin";
    roleBadgeObj.className = "badge bg-danger border border-warning shadow-sm";
    document.getElementById("super-admin-team-zone").style.display = "block";
    document
      .getElementById("creator-panel")
      .style.setProperty("display", "block", "important");
    fetchPendingAdmins();
    fetchActiveAdmins();
  } else if (currentRole === "Süper Admin") {
    roleBadgeObj.textContent = "🛡️ Süper Admin";
    document.getElementById("super-admin-team-zone").style.display = "block";
    roleBadgeObj.className = "badge bg-success shadow-sm";
    document.getElementById("creator-panel").style.display = "none";
  } else if (currentRole === "Admin") {
    roleBadgeObj.textContent = `📋 Sorumlu Mod (${currentTeam})`;
    roleBadgeObj.className = "badge bg-primary shadow-sm";
    document.getElementById("super-admin-team-zone").style.display = "none";
    document.getElementById("creator-panel").style.display = "none";
  } else {
    roleBadgeObj.textContent = "⚽ Kullanıcı";
    roleBadgeObj.className = "badge bg-secondary shadow-sm";
    document.getElementById("super-admin-team-zone").style.display = "none";
    document.getElementById("creator-panel").style.display = "none";
  }

  if (
    currentRole === "Admin" ||
    currentRole === "Kurucu Admin" ||
    currentRole === "Süper Admin"
  ) {
    document.getElementById("admin-actions").style.display = "block";
  } else {
    document.getElementById("admin-actions").style.display = "none";
  }

  renderLeagueTable();
  fetchPlayers();
}

// --- 2. KAYIT EKRANI DİNAMİK TAKIM YÖNETİMİ ---
async function toggleReasonField() {
  const isChecked = document.getElementById("reg-admin-request").checked;
  const reasonContainer = document.getElementById("reason-field-container");
  const teamContainer = document.getElementById("team-request-container");

  if (isChecked) {
    reasonContainer.style.display = "block";
    teamContainer.style.display = "block";

    try {
      // GÜNCELLEME: Artık oyuncuların içindeki eski metinleri değil,
      // yeni oluşturduğumuz gerçek dinamik takım tablosunu (/api/players/teams) sorguluyoruz kanka!
      const res = await fetch("/api/players/teams");
      const teams = await res.json();
      const selectObj = document.getElementById("reg-admin-team");

      if (!teams || teams.length === 0) {
        selectObj.innerHTML = `<option value="">Sistemde henüz kayıtlı takım bulunmamaktadır.</option>`;
      } else {
        // Gelen nesne dizisindeki takım isimlerini (.name) mermi gibi map ediyoruz
        selectObj.innerHTML = teams
          .map((t) => `<option value="${t.name}">${t.name}</option>`)
          .join("");
      }
    } catch (err) {
      console.error("Kayıt ekranı takım listesi yüklenirken hata oluştu:", err);
      document.getElementById("reg-admin-team").innerHTML =
        `<option value="">Takımlar yüklenemedi.</option>`;
    }
  } else {
    reasonContainer.style.display = "none";
    teamContainer.style.display = "none";
  }
}

async function register() {
  const name = document.getElementById("reg-name").value.trim();
  const email = document.getElementById("reg-email").value.trim();
  const password = document.getElementById("reg-password").value;
  const requestAdmin = document.getElementById("reg-admin-request").checked;
  const adminReason = document.getElementById("reg-admin-reason").value.trim();

  if (!name || !email || !password)
    return alert("Lütfen zorunlu alanların tamamını doldurunuz.");
  if (requestAdmin && !adminReason)
    return alert("Yönetici yetki talebi için lütfen bir gerekçe belirtiniz.");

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
        requestedTeam: requestAdmin
          ? document.getElementById("reg-admin-team").value
          : "",
      }),
    });
    const data = await res.json();
    if (res.ok) {
      alert(data.message || "Kayıt işlemi başarıyla gerçekleştirilmiştir.");
      document.getElementById("reg-admin-request").checked = false;
      document.getElementById("reg-admin-reason").value = "";
      toggleReasonField();
      showLogin();
    } else {
      alert(data.error || "Kayıt işlemi gerçekleştirilemedi.");
    }
  } catch (err) {
    console.error(err);
  }
}

// --- 3. BENİ HATIRLA DESTEKLİ GİRİŞ ---
async function login() {
  const email = document.getElementById("login-email").value;
  const password = document.getElementById("login-password").value;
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
      let responsibleTeam = data.responsibleTeam || "";
      if (!responsibleTeam && data.token) {
        try {
          const base64Url = data.token.split(".")[1];
          const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
          const payload = JSON.parse(window.atob(base64));
          responsibleTeam = payload.responsibleTeam || "";
        } catch (e) {
          console.error("Token ayrıştırma hatası:", e);
        }
      }

      if (rememberMe) {
        localStorage.setItem("token", data.token);
        localStorage.setItem("role", data.role);
        localStorage.setItem("responsibleTeam", responsibleTeam);

        sessionStorage.removeItem("token");
        sessionStorage.removeItem("role");
        sessionStorage.removeItem("responsibleTeam");
      } else {
        localStorage.removeItem("token");
        localStorage.removeItem("role");
        localStorage.removeItem("responsibleTeam");

        sessionStorage.setItem("token", data.token);
        sessionStorage.setItem("role", data.role);
        sessionStorage.setItem("responsibleTeam", responsibleTeam);
      }
      showDashboard();
    } else {
      alert(
        data.error ||
          "Kimlik doğrulama başarısız. Giriş bilgilerinizi kontrol ediniz.",
      );
    }
  } catch (err) {
    console.error(err);
  }
}

// --- 4. OYUNCU VERİLERİNİ ÇEKME VE LİSTELEME ---
async function fetchPlayers() {
  try {
    const res = await fetch("/api/players");
    allPlayers = await res.json();
    allPlayers.sort(
      (a, b) => (parseInt(b.goals) || 0) - (parseInt(a.goals) || 0),
    );

    if (selectedTeam) {
      selectTeamForAnalysis(selectedTeam);
    } else {
      document.getElementById("player-list-container").innerHTML = `
        <div class="alert alert-info text-center mt-4 shadow-sm">
          💡 Detaylı performans analizlerini görüntülemek için lütfen yukarıdaki puan tablosundan bir takım seçiniz.
        </div>`;
    }
  } catch (err) {
    console.error("Sporcu verileri yüklenemedi.");
  }
}

function renderPlayerList(players) {
  const role = localStorage.getItem("role") || sessionStorage.getItem("role");
  const userTeam =
    localStorage.getItem("responsibleTeam") ||
    sessionStorage.getItem("responsibleTeam") ||
    "";
  const isAdmin =
    role === "Admin" || role === "Kurucu Admin" || role === "Süper Admin";

  const categories = [
    "Forvet",
    "Kanat",
    "Orta Saha",
    "Bek",
    "Defans",
    "Kaleci",
  ];

  let html = `
    <div class="d-flex justify-content-between align-items-center mt-4 mb-3">
      <h3 style="font-weight: 700; color: #212529; margin: 0;">Mevki Bazlı Detaylı Performans Analizi</h3>
      <button onclick="clearTeamFilter()" class="btn btn-sm btn-outline-secondary fw-bold px-3 shadow-sm">
        ⬅️ Filtreyi Temizle / Geri Dön
      </button>
    </div>
  `;

  categories.forEach((cat) => {
    const catPlayers = players.filter((p) => p.position === cat);
    if (catPlayers.length === 0) return;

    let thFields = `<th class="text-center" style="background-color: #1e293b; color: #fff;">Toplam Maç</th><th class="text-center" style="background-color: #334155; color: #fff;">11 Başlama</th>`;

    if (cat === "Forvet") {
      thFields += `<th class="text-center">Gol</th><th class="text-center">Asist</th><th class="text-center">Skor Katkısı (G+A)</th><th class="text-center">xG</th><th class="text-center">G-xG</th>`;
    } else if (cat === "Kanat") {
      thFields += `<th class="text-center">Gol</th><th class="text-center">Asist</th><th class="text-center">Başarılı Çalım</th><th class="text-center">İsabetli Orta</th>`;
    } else if (cat === "Orta Saha") {
      thFields += `<th class="text-center">Gol</th><th class="text-center">Asist</th><th class="text-center">Skor Katkısı (G+A)</th><th class="text-center">Kilit Pas</th><th class="text-center">Pas %</th>`;
    } else if (cat === "Bek") {
      thFields += `<th class="text-center">Asist</th><th class="text-center">Top Çalma</th><th class="text-center">İsabetli Orta</th>`;
    } else if (cat === "Defans") {
      thFields += `<th class="text-center">Gol</th><th class="text-center">Asist</th><th class="text-center">Top Çalma</th><th class="text-center">Pas Arası</th>`;
    } else if (cat === "Kaleci") {
      thFields += `<th class="text-center">Kurtarış</th><th class="text-center">Clean Sheet</th>`;
    }

    html += `
      <h5 class="mt-3 text-secondary fw-bold" style="font-size:15px; border-left: 4px solid #0b1f33; padding-left:8px;">${cat} Bölgesi</h5>
      <div class="table-responsive shadow-sm rounded mb-4">
        <table class="table table-sm table-hover align-middle bg-white m-0" style="font-size: 14px;">
            <thead style="background-color: #0b1f33; color: #ffffff;">
                <tr>
                    <th class="py-2 ps-3" style="width:20%;">Oyuncu Adı</th>
                    <th class="py-2" style="width:15%;">Takım</th>
                    ${thFields}
                    ${isAdmin ? "<th class='py-2 text-end' style='width:12%; padding-right:15px;'>İşlemler</th>" : ""}
                </tr>
            </thead>
            <tbody>
                ${catPlayers
                  .map((p) => {
                    let tdFields = `<td class="text-center fw-semibold text-dark">${p.totalMatches || 0}</td><td class="text-center fw-semibold text-primary">${p.starts11 || 0}</td>`;

                    const goals = parseInt(p.goals) || 0;
                    const assists = parseInt(p.assists) || 0;
                    const totalContribution = goals + assists;

                    if (cat === "Forvet") {
                      const diff = (goals - (parseFloat(p.xG) || 0)).toFixed(2);
                      const diffClass =
                        diff > 0
                          ? "text-success fw-bold"
                          : diff < 0
                            ? "text-danger fw-bold"
                            : "text-muted";
                      tdFields += `<td class="text-center fw-bold">${goals}</td><td class="text-center">${assists}</td><td class="text-center table-warning fw-bold">${totalContribution}</td><td class="text-center text-primary">${(p.xG || 0).toFixed(2)}</td><td class="text-center ${diffClass}">${diff > 0 ? "+" : ""}${diff}</td>`;
                    } else if (cat === "Kanat") {
                      tdFields += `<td class="text-center fw-bold">${goals}</td><td class="text-center">${assists}</td><td class="text-center text-info fw-semibold">${p.dribbles || 0}</td><td class="text-center text-success fw-semibold">${p.crosses || 0}</td>`;
                    } else if (cat === "Orta Saha") {
                      tdFields += `<td class="text-center fw-bold text-dark">${goals}</td><td class="text-center text-dark">${assists}</td><td class="text-center table-warning fw-bold">${totalContribution}</td><td class="text-center text-info fw-semibold">${p.keyPasses || 0}</td><td class="text-center text-success fw-semibold">%${p.passAccuracy || 0}</td>`;
                    } else if (cat === "Bek") {
                      tdFields += `<td class="text-center fw-bold">${assists}</td><td class="text-center text-dark fw-semibold">${p.tackles || 0}</td><td class="text-center text-success fw-semibold">${p.crosses || 0}</td>`;
                    } else if (cat === "Defans") {
                      tdFields += `<td class="text-center">${goals}</td><td class="text-center">${assists}</td><td class="text-center text-dark fw-semibold">${p.tackles || 0}</td><td class="text-center text-dark fw-semibold">${p.interceptions || 0}</td>`;
                    } else if (cat === "Kaleci") {
                      tdFields += `<td class="text-center text-danger fw-bold">${p.saves || 0}</td><td class="text-center text-success fw-bold">${p.cleanSheets || 0} Maç</td>`;
                    }

                    const canManageThisPlayer =
                      role === "Kurucu Admin" ||
                      role === "Süper Admin" ||
                      (role === "Admin" &&
                        userTeam.toLowerCase() === p.team.toLowerCase());

                    return `
                    <tr>
                        <td class="fw-bold ps-3 py-2">${p.name}</td>
                        <td class="text-secondary">${p.team}</td>
                        ${tdFields}
                        ${
                          canManageThisPlayer
                            ? `
                            <td class="text-end" style="padding-right:15px;">
                                <button class="btn btn-sm btn-link text-warning p-0 me-2" style="text-decoration:none; font-weight:600;" onclick="editPlayer('${p._id}')">Düzenle</button>
                                <button class="btn btn-sm btn-link text-danger p-0" style="text-decoration:none; font-weight:600;" onclick="deletePlayer('${p._id}')">Sil</button>
                            </td>`
                            : isAdmin
                              ? `<td class="text-end text-muted small" style="padding-right:15px; font-style: italic;">Yetki Yetersiz</td>`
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

// --- 5. ADMİN İŞLEMLERİ (EKLE/SİL/DÜZENLE) ---
function onPositionChange(selectedPos = null) {
  const pos = selectedPos || document.getElementById("p-position").value;
  const container = document.getElementById("stats-inputs-container");
  let html = "";

  if (pos === "Forvet") {
    html = `
      <div class="col-md-4"><input type="number" id="p-goals" class="form-control form-control-sm" placeholder="Gol sayısı" /></div>
      <div class="col-md-4"><input type="number" id="p-assists" class="form-control form-control-sm" placeholder="Asist sayısı" /></div>
      <div class="col-md-4"><input type="number" step="0.01" id="p-xg" class="form-control form-control-sm" placeholder="xG (Beklenen Gol)" /></div>`;
  } else if (pos === "Kanat") {
    html = `
      <div class="col-md-3"><input type="number" id="p-goals" class="form-control form-control-sm" placeholder="Gol sayısı" /></div>
      <div class="col-md-3"><input type="number" id="p-assists" class="form-control form-control-sm" placeholder="Asist sayısı" /></div>
      <div class="col-md-3"><input type="number" id="p-dribbles" class="form-control form-control-sm" placeholder="Başarılı Çalım" /></div>
      <div class="col-md-3"><input type="number" id="p-crosses" class="form-control form-control-sm" placeholder="İsabetli Orta" /></div>`;
  } else if (pos === "Orta Saha") {
    html = `
      <div class="col-md-3"><input type="number" id="p-goals" class="form-control form-control-sm" placeholder="Gol sayısı" /></div>
      <div class="col-md-3"><input type="number" id="p-assists" class="form-control form-control-sm" placeholder="Asist sayısı" /></div>
      <div class="col-md-3"><input type="number" id="p-keypasses" class="form-control form-control-sm" placeholder="Kilit Pas" /></div>
      <div class="col-md-3"><input type="number" id="p-passaccuracy" class="form-control form-control-sm" placeholder="Pas Başarı %" /></div>`;
  } else if (pos === "Bek") {
    html = `
      <div class="col-md-4"><input type="number" id="p-assists" class="form-control form-control-sm" placeholder="Asist sayısı" /></div>
      <div class="col-md-4"><input type="number" id="p-tackles" class="form-control form-control-sm" placeholder="Top Çalma" /></div>
      <div class="col-md-4"><input type="number" id="p-crosses" class="form-control form-control-sm" placeholder="İsabetli Orta" /></div>`;
  } else if (pos === "Defans") {
    html = `
      <div class="col-md-4"><input type="number" id="p-goals" class="form-control form-control-sm" placeholder="Gol sayısı" /></div>
      <div class="col-md-4"><input type="number" id="p-tackles" class="form-control form-control-sm" placeholder="Top Çalma" /></div>
      <div class="col-md-4"><input type="number" id="p-interceptions" class="form-control form-control-sm" placeholder="Pas Arası" /></div>`;
  } else if (pos === "Kaleci") {
    html = `
      <div class="col-md-6"><input type="number" id="p-saves" class="form-control form-control-sm" placeholder="Kurtarış Sayısı" /></div>
      <div class="col-md-6"><input type="number" id="p-cleansheets" class="form-control form-control-sm" placeholder="Clean Sheet Sayısı" /></div>`;
  }

  container.innerHTML = html;
}

function editPlayer(id) {
  const player = allPlayers.find((p) => p._id.toString() === id.toString());

  if (!player) {
    console.error("Sporcu kaydı bulunamadı. ID:", id);
    return;
  }

  document.getElementById("p-name").value = player.name;
  document.getElementById("p-position").value = player.position;
  document.getElementById("p-totalmatches").value = player.totalMatches || 0;
  document.getElementById("p-starts11").value = player.starts11 || 0;

  const teamSelect = document.getElementById("p-team");
  if (teamSelect) {
    teamSelect.value = player.team;
  }

  onPositionChange(player.position);

  if (player.position === "Forvet") {
    document.getElementById("p-goals").value = player.goals || 0;
    document.getElementById("p-assists").value = player.assists || 0;
    document.getElementById("p-xg").value = player.xG || 0;
  } else if (player.position === "Kanat") {
    document.getElementById("p-goals").value = player.goals || 0;
    document.getElementById("p-assists").value = player.assists || 0;
    document.getElementById("p-dribbles").value = player.dribbles || 0;
    document.getElementById("p-crosses").value = player.crosses || 0;
  } else if (player.position === "Orta Saha") {
    document.getElementById("p-goals").value = player.goals || 0;
    document.getElementById("p-assists").value = player.assists || 0;
    document.getElementById("p-keypasses").value = player.keyPasses || 0;
    document.getElementById("p-passaccuracy").value = player.passAccuracy || 0;
  } else if (player.position === "Bek") {
    document.getElementById("p-assists").value = player.assists || 0;
    document.getElementById("p-tackles").value = player.tackles || 0;
    document.getElementById("p-crosses").value = player.crosses || 0;
  } else if (player.position === "Defans") {
    document.getElementById("p-goals").value = player.goals || 0;
    document.getElementById("p-tackles").value = player.tackles || 0;
    document.getElementById("p-interceptions").value =
      player.interceptions || 0;
  } else if (player.position === "Kaleci") {
    document.getElementById("p-saves").value = player.saves || 0;
    document.getElementById("p-cleansheets").value = player.cleanSheets || 0;
  }

  editingPlayerId = id;
  const btn = document.querySelector("#admin-actions button");
  if (btn) {
    btn.textContent = "Değişiklikleri Kaydet 💾";
    btn.className = "btn btn-warning btn-sm w-100 fw-bold shadow-sm";
  }

  document
    .getElementById("admin-actions")
    .scrollIntoView({ behavior: "smooth" });
}

async function addPlayer() {
  const totalMatches = document.getElementById("p-totalmatches").value || 0;
  const starts11 = document.getElementById("p-starts11").value || 0;
  const name = document.getElementById("p-name").value.trim();
  const team = document.getElementById("p-team").value;
  const position = document.getElementById("p-position").value;

  if (!name || !team)
    return alert("Lütfen sporcu adı ve takım alanlarını eksiksiz doldurunuz.");

  const playerData = {
    name,
    team,
    position,
    totalMatches,
    starts11,
  };

  if (position === "Forvet") {
    playerData.goals = document.getElementById("p-goals").value || 0;
    playerData.assists = document.getElementById("p-assists").value || 0;
    playerData.xG = document.getElementById("p-xg").value || 0;
  } else if (position === "Kanat") {
    playerData.goals = document.getElementById("p-goals").value || 0;
    playerData.assists = document.getElementById("p-assists").value || 0;
    playerData.dribbles = document.getElementById("p-dribbles").value || 0;
    playerData.crosses = document.getElementById("p-crosses").value || 0;
  } else if (position === "Orta Saha") {
    playerData.goals = document.getElementById("p-goals").value || 0;
    playerData.assists = document.getElementById("p-assists").value || 0;
    playerData.keyPasses = document.getElementById("p-keypasses").value || 0;
    playerData.passAccuracy =
      document.getElementById("p-passaccuracy").value || 0;
  } else if (position === "Bek") {
    playerData.assists = document.getElementById("p-assists").value || 0;
    playerData.tackles = document.getElementById("p-tackles").value || 0;
    playerData.crosses = document.getElementById("p-crosses").value || 0;
  } else if (position === "Defans") {
    playerData.goals = document.getElementById("p-goals").value || 0;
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

  try {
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

    if (!res.ok) {
      const errorData = await res.json();
      alert(
        errorData.error ||
          "Bu işlemi gerçekleştirmek için yetkiniz bulunmamaktadır.",
      );
      return;
    }

    alert(
      editingPlayerId
        ? "Sporcu bilgileri başarıyla güncellenmiştir. 💾"
        : "Sporcu kaydı sisteme başarıyla işlenmiştir. 📋",
    );

    document.getElementById("p-name").value = "";
    document.getElementById("p-totalmatches").value = "";
    document.getElementById("p-starts11").value = "";
    editingPlayerId = null;

    const btn = document.querySelector("#admin-actions button");
    if (btn) {
      btn.textContent = "💾 Sistemi Güncelle";
      btn.className = "btn btn-primary btn-sm w-100 fw-bold shadow-sm";
    }
    onPositionChange();
    fetchPlayers();
  } catch (err) {
    console.error("Ağ hatası oluştu:", err);
    alert(
      "Sunucuyla bağlantı kurulamadı. Lütfen sistem yöneticinizle iletişime geçiniz.",
    );
  }
}

// GÜNCELLEME: Silme fonksiyonuna Authorization token bilgisi kurumsal dille eklendi kanka
async function deletePlayer(id) {
  if (
    !confirm(
      "Seçilen sporcu kaydını sistemden tamamen silmek istediğinize emin misiniz? Bu işlem geri alınamaz.",
    )
  )
    return;

  const currentToken =
    localStorage.getItem("token") || sessionStorage.getItem("token");

  try {
    const res = await fetch(`/api/players/${id}`, {
      method: "DELETE",
      headers: {
        Authorization: "Bearer " + currentToken,
      },
    });

    if (res.ok) {
      alert("Sporcu kaydı sistemden başarıyla kaldırılmıştır.");
      fetchPlayers();
    } else {
      const errorData = await res.json();
      alert(
        errorData.error ||
          "Silme işlemi sırasında bir yetkilendirme hatası oluştu.",
      );
    }
  } catch (err) {
    console.error("Silme işlemi sırasında hata oluştu:", err);
    alert("Sunucuyla bağlantı kurulamadı. Lütfen tekrar deneyiniz.");
  }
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

// --- 6. GÜNCEL PUAN DURUMU ---
async function renderLeagueTable() {
  try {
    const res = await fetch("/api/players/teams");
    const teams = await res.json();
    const tbody = document.getElementById("league-table-body");

    if (teams.length === 0) {
      tbody.innerHTML = `<tr><td colspan="10" class="text-muted text-center py-3">Ligde henüz kayıtlı takım bulunmamaktadır.</td></tr>`;
      return;
    }

    const currentRole =
      localStorage.getItem("role") || sessionStorage.getItem("role");
    const isSuperOrCreator =
      currentRole === "Kurucu Admin" || currentRole === "Süper Admin";

    tbody.innerHTML = teams
      .map((t, index) => {
        const deleteButton = isSuperOrCreator
          ? `<button onclick="event.stopPropagation(); deleteTeamFromServer('${t._id}', '${t.name}')" class="btn btn-sm btn-link text-danger p-0 ms-2" style="text-decoration:none; font-weight:700;" title="Takımı Ligden Çıkar">❌</button>`
          : "";

        return `
        <tr onclick="selectTeamForAnalysis('${t.name}')" style="cursor: pointer;" class="${selectedTeam === t.name ? "table-primary fw-bold" : ""}">
          <td class="ps-3 py-2 fw-bold">${index + 1}</td>
          <td class="text-primary fw-semibold d-flex justify-content-between align-items-center">
            <span>🛡️ ${t.name} <span class="text-muted small" style="font-size:11px;">(Detaylar için tıklayınız)</span></span>
            ${deleteButton}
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
      `;
      })
      .join("");

    const playerTeamSelect = document.getElementById("p-team");
    if (playerTeamSelect && teams) {
      playerTeamSelect.innerHTML = teams
        .map((t) => `<option value="${t.name}">${t.name}</option>`)
        .join("");
    }
  } catch (err) {
    console.error("Takım tablosu yüklenemedi:", err);
  }
}

function selectTeamForAnalysis(teamName) {
  selectedTeam = teamName;
  renderLeagueTable();

  const filteredPlayers = allPlayers.filter(
    (p) => p.team.toLowerCase() === teamName.toLowerCase(),
  );
  renderPlayerList(filteredPlayers);

  document
    .getElementById("player-list-container")
    .scrollIntoView({ behavior: "smooth" });
}

// --- 7. KURUCU ADMİN ONAY PANELİ FONKSİYONLARI ---
async function fetchPendingAdmins() {
  try {
    const res = await fetch("/api/auth/pending-admins");
    const pendingUsers = await res.json();
    const listContainer = document.getElementById("pending-admins-list");

    if (!listContainer) return;

    if (pendingUsers.length === 0) {
      listContainer.innerHTML = `<div class="text-muted small p-2">Bekleyen yetkilendirme başvurusu bulunmamaktadır.</div>`;
      return;
    }

    listContainer.innerHTML = pendingUsers
      .map(
        (u) => `
      <div class="list-group-item d-flex flex-column flex-md-row justify-content-between align-items-start align-items-md-center py-3">
        <div class="mb-2 mb-md-0">
          <strong class="text-dark">${u.username}</strong> <span class="text-secondary small">(${u.email})</span>
          <div class="text-dark small mt-1"><strong>Talep Edilen Kulüp:</strong> <span class="badge bg-primary px-2 py-1">${u.responsibleTeam || "Belirtilmedi"}</span></div>
          <div class="text-muted small mt-1" style="font-style: italic;"><strong>Başvuru Gerekçesi:</strong> "${u.adminReason || "Belirtilmedi"}"</div>
        </div>
        
        <div class="d-flex align-items-center gap-2 mt-2 mt-md-0">
          <select id="role-select-${u._id}" class="form-select form-select-sm" style="width: 130px;">
            <option value="Admin">Takım Admini</option>
            <option value="Süper Admin">Süper Admin</option>
          </select>

          <div class="btn-group">
            <button class="btn btn-sm btn-success fw-bold px-3" onclick="processAdminApproval('${u._id}')">Onayla 👑</button>
            <button class="btn btn-sm btn-danger fw-bold px-3" onclick="rejectAdmin('${u._id}')">Reddet ❌</button>
          </div>
        </div>
      </div>
    `,
      )
      .join("");
  } catch (err) {
    console.error(err);
  }
}

async function processAdminApproval(userId) {
  const targetRole = document.getElementById(`role-select-${userId}`).value;

  try {
    const res = await fetch(`/api/auth/approve-admin/${userId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetRole }),
    });
    if (res.ok) {
      alert("Yönetici yetkileri başarıyla tanımlanmıştır. 👑");
      fetchPendingAdmins();
      fetchActiveAdmins();
    } else {
      const data = await res.json();
      alert(data.error || "İşlem gerçekleştirilemedi.");
    }
  } catch (err) {
    console.error(err);
  }
}

async function rejectAdmin(userId) {
  if (!confirm("Bu başvuruyu reddetmek istediğinize emin misiniz?")) return;
  try {
    const res = await fetch(`/api/auth/reject-admin/${userId}`, {
      method: "PUT",
    });
    if (res.ok) {
      alert("Başvuru reddedilmiştir. ❌");
      fetchPendingAdmins();
      fetchActiveAdmins();
    }
  } catch (err) {
    console.error(err);
  }
}

function logout() {
  localStorage.removeItem("token");
  localStorage.removeItem("role");
  localStorage.removeItem("responsibleTeam");
  sessionStorage.removeItem("token");
  sessionStorage.removeItem("role");
  sessionStorage.removeItem("responsibleTeam");
  document.getElementById("user-profile-badge").style.display = "none";
  location.reload();
}

function clearTeamFilter() {
  selectedTeam = null;
  renderLeagueTable();

  document.getElementById("player-list-container").innerHTML = `
    <div class="alert alert-info text-center mt-4 shadow-sm">
      💡 Detaylı performans analizlerini görüntülemek için lütfen yukarıdaki puan tablosundan bir takım seçiniz.
    </div>`;

  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function fetchActiveAdmins() {
  try {
    const res = await fetch("/api/auth/active-admins");
    const activeAdmins = await res.json();
    const tbody = document.getElementById("active-admins-list-body");

    if (!tbody) return;

    if (activeAdmins.length === 0) {
      tbody.innerHTML = `<tr><td colspan="4" class="text-muted text-center py-3">Sistemde aktif yönetici kaydı bulunmamaktadır.</td></tr>`;
      return;
    }

    tbody.innerHTML = activeAdmins
      .map((admin) => {
        const roleBadge =
          admin.role === "Süper Admin"
            ? `<span class="badge bg-success">Süper Admin</span>`
            : `<span class="badge bg-info text-dark">Takım Admini</span>`;

        const teamDisplay = admin.responsibleTeam
          ? `<span class="fw-bold text-primary">${admin.responsibleTeam}</span>`
          : `<span class="text-muted italic">Tüm Takımlar (Genel Yönetim)</span>`;

        return `
        <tr>
          <td class="ps-3 py-2 fw-bold text-dark">${admin.username}</td>
          <td class="text-secondary">${admin.email}</td>
          <td>${roleBadge}</td>
          <td class="pe-3 text-end">${teamDisplay}</td>
        </tr>
      `;
      })
      .join("");
  } catch (err) {
    console.error("Aktif yöneticiler listelenirken hata oluştu:", err);
  }
}

async function addTeamToServer() {
  const name = document.getElementById("t-name").value.trim();
  const g = document.getElementById("t-g").value || 0;
  const b = document.getElementById("t-b").value || 0;
  const m = document.getElementById("t-m").value || 0;
  const ag = document.getElementById("t-ag").value || 0;
  const yg = document.getElementById("t-yg").value || 0;

  if (!name) return alert("Lütfen takım adını boş bırakmayınız.");

  const currentToken =
    localStorage.getItem("token") || sessionStorage.getItem("token");

  try {
    const res = await fetch("/api/players/teams", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + currentToken,
      },
      body: JSON.stringify({ name, g, b, m, ag, yg }),
    });

    const data = await res.json();
    if (res.ok) {
      alert(data.message);
      document.getElementById("t-name").value = "";
      document.getElementById("t-g").value = "";
      document.getElementById("t-b").value = "";
      document.getElementById("t-m").value = "";
      document.getElementById("t-ag").value = "";
      document.getElementById("t-yg").value = "";

      renderLeagueTable();
    } else {
      alert(data.error);
    }
  } catch (err) {
    console.error("Takım eklenirken hata oluştu:", err);
  }
}

async function deleteTeamFromServer(teamId, teamName) {
  if (
    !confirm(
      `⚠️ DİKKAT: ${teamName} takımını ligden çıkarmak istediğinize emin misiniz? Bu işlem geri alınamaz.`,
    )
  )
    return;

  const currentToken =
    localStorage.getItem("token") || sessionStorage.getItem("token");

  try {
    const res = await fetch(`/api/players/teams/${teamId}`, {
      method: "DELETE",
      headers: {
        Authorization: "Bearer " + currentToken,
      },
    });

    const data = await res.json();
    if (res.ok) {
      alert(data.message);

      if (selectedTeam === teamName) {
        clearTeamFilter();
      }

      renderLeagueTable();
    } else {
      alert(data.error);
    }
  } catch (err) {
    console.error("Takım silinirken hata oluştu:", err);
  }
}
