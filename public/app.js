// Kullanıcıdan gelen metni HTML'e basmadan önce kaçışlar (XSS koruması)
function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Korunan API isteklerine eklenecek Authorization başlığı
function authHeaders(extra = {}) {
  const token =
    localStorage.getItem("token") || sessionStorage.getItem("token");
  return { ...extra, Authorization: "Bearer " + token };
}

// Giriş yapmış kullanıcının güncel bilgileri (rol, takım, bekleyen başvuru)
async function fetchMe() {
  const res = await fetch("/api/auth/me", { headers: authHeaders() });
  if (!res.ok) return null;
  return res.json();
}

let allPlayers = [];
let editingPlayerId = null;
let selectedTeam = null;

// SIRALAMA DURUMLARINI HAFIZADA TUTAN DEĞİŞKENLER
let currentSortKey = null;
let currentSortOrder = "desc";

// --- 1. SİTEYE GİRİŞTE MEVKİLERİ HAZIRLAMA (👑 MEVKİ SIRALAMASI SABİTLENDİ) ---
window.onload = () => {
  const positionSelect = document.getElementById("p-position");
  if (positionSelect) {
    positionSelect.innerHTML = `
      <option value="Kaleci">Kaleci</option>
      <option value="Defans">Defans</option>
      <option value="Bek">Bek</option>
      <option value="Orta Saha">Orta Saha</option>
      <option value="Kanat">Kanat</option>
      <option value="Forvet">Forvet</option>
    `;
  }

  const token =
    localStorage.getItem("token") || sessionStorage.getItem("token");
  const role = localStorage.getItem("role") || sessionStorage.getItem("role");

  if (token && role) {
    // "Beni hatırla" seçilmediyse oturum sessionStorage'da kalır ve tarayıcı
    // kapanınca biter; burada localStorage'a kopyalanmaz.
    showDashboard();
  } else {
    showLogin();
  }
};

// STRİNG NORMALİZASYON KATMANI
function temizleMetin(metin) {
  if (!metin) return "";
  return metin
    .toString()
    .trim()
    .toLowerCase()
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ı/g, "i")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/İ/g, "i")
    .replace(/[^a-z0-9]/g, "");
}

function checkData(value, isPercent = false) {
  if (value === 0 || value === "0") {
    return isPercent ? "%0" : 0;
  }

  if (value === undefined || value === null || value === "") {
    return `<span class="text-muted small" style="font-style: italic;">Veri Yok</span>`;
  }
  return isPercent ? `%${value}` : value;
}

function showRegister() {
  document.getElementById("auth-section").style.display = "none";
  document.getElementById("register-section").style.display = "flex";
}

function showLogin() {
  document.getElementById("register-section").style.display = "none";
  document.getElementById("auth-section").style.display = "flex";
}

async function showDashboard() {
  document.getElementById("auth-section").style.display = "none";
  if (document.getElementById("register-section")) {
    document.getElementById("register-section").style.display = "none";
  }
  document.getElementById("main-content").style.display = "block";
  document.getElementById("logout-btn").style.display = "block";

  const currentToken =
    localStorage.getItem("token") || sessionStorage.getItem("token");

  if (currentToken) {
    try {
      // Kurucu Admin bu kullanıcının rolünü ya da takımını değiştirmiş olabilir:
      // ekrandaki rolü giriş anındaki değil sunucudaki güncel role göre göster.
      const res = await fetch("/api/auth/me", { headers: authHeaders() });
      if (res.status === 401) {
        alert("Oturumunuzun süresi doldu. Lütfen tekrar giriş yapın.");
        return logout();
      }
      if (res.ok) {
        const me = await res.json();
        const depo = localStorage.getItem("token") ? localStorage : sessionStorage;
        depo.setItem("role", me.role);
        depo.setItem("responsibleTeam", me.responsibleTeam || "");
      }
    } catch (err) {
      console.error("Kullanıcı bilgileri senkronize edilirken hata:", err);
    }
  }

  const currentRole =
    localStorage.getItem("role") || sessionStorage.getItem("role");

  const currentTeam =
    localStorage.getItem("responsibleTeam") ||
    sessionStorage.getItem("responsibleTeam") ||
    "";

  document.getElementById("user-profile-badge").style.display = "block";
  const roleBadgeObj = document.getElementById("nav-role-badge");
  const userRequestPanel = document.getElementById("user-request-panel");

  if (currentRole === "Kurucu Admin") {
    roleBadgeObj.textContent = "👑 Kurucu Admin";
    roleBadgeObj.className = "badge bg-danger border border-warning shadow-sm";
    document.getElementById("super-admin-team-zone").style.display = "block";
    if (document.getElementById("creator-panel")) {
      document
        .getElementById("creator-panel")
        .style.setProperty("display", "block", "important");
    }
    if (userRequestPanel) userRequestPanel.style.display = "none";
    fetchPendingAdmins();
    fetchActiveAdmins();
  } else if (currentRole === "Süper Admin") {
    roleBadgeObj.textContent = "🛡️ Süper Admin";
    document.getElementById("super-admin-team-zone").style.display = "block";
    roleBadgeObj.className = "badge bg-success shadow-sm";
    if (document.getElementById("creator-panel")) {
      document.getElementById("creator-panel").style.display = "none";
    }
    if (userRequestPanel) userRequestPanel.style.display = "none";
  } else if (currentRole === "Admin") {
    roleBadgeObj.textContent = `📋 Sorumlu Mod (${currentTeam})`;
    roleBadgeObj.className = "badge bg-primary shadow-sm";
    document.getElementById("super-admin-team-zone").style.display = "none";
    if (document.getElementById("creator-panel")) {
      document.getElementById("creator-panel").style.display = "none";
    }
    if (userRequestPanel) userRequestPanel.style.display = "none";
  } else {
    roleBadgeObj.textContent = "⚽ Kullanıcı";
    roleBadgeObj.className = "badge bg-secondary shadow-sm";
    document.getElementById("super-admin-team-zone").style.display = "none";
    if (document.getElementById("creator-panel")) {
      document.getElementById("creator-panel").style.display = "none";
    }

    if (userRequestPanel) {
      userRequestPanel.style.display = "block";
      loadRequestPanelTeams();
      checkMyRequestStatus();
    }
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

async function loadRequestPanelTeams() {
  const reqSelect = document.getElementById("req-team-select");
  if (!reqSelect) return;
  try {
    const res = await fetch("/api/players/teams");
    const teams = await res.json();
    if (teams && teams.length > 0) {
      reqSelect.innerHTML = teams
        .map((t) => `<option value="${escapeHtml(t.name)}">${escapeHtml(t.name)}</option>`)
        .join("");
    }
  } catch (err) {
    console.error("Başvuru takımları listelenirken hata:", err);
  }
}

async function checkMyRequestStatus() {
  const badgeContainer = document.getElementById("request-status-badge");
  if (!badgeContainer) return;

  try {
    const me = await fetchMe();
    if (me) {
      const hasPending = me.adminRequested === true;

      if (hasPending) {
        badgeContainer.innerHTML = `<span class="badge bg-warning text-dark p-2 shadow-sm">⏳ Başvurunuz Onay Bekliyor...</span>`;
        document.getElementById("req-reason-input").disabled = true;
        document.getElementById("req-team-select").disabled = true;
        const reqBtn = document.querySelector("#user-request-panel button");
        if (reqBtn) {
          reqBtn.disabled = true;
          reqBtn.textContent = "🔒 Başvuru İşlemde";
        }
      } else {
        badgeContainer.innerHTML = `<span class="badge bg-success p-2 shadow-sm">🟢 Yeni Başvuruya Açık</span>`;
      }
    }
  } catch (err) {
    console.error("Başvuru durumu kontrol hatası:", err);
  }
}

async function sendAdminRequest() {
  const requestedTeam = document.getElementById("req-team-select").value;
  const adminReason = document.getElementById("req-reason-input").value.trim();

  if (!adminReason)
    return alert(
      "Lütfen yöneticilik talebiniz için kısa bir gerekçe yazınız kanka!",
    );

  // Giriş yapmış kullanıcının token'ını hafızadan çekiyoruz bro
  const currentToken =
    localStorage.getItem("token") || sessionStorage.getItem("token");

  try {
    // 🚨 ARTIK REGISTER DEĞİL, SADECE PANEL İÇİN ÖZEL YAZDIĞIMIZ TALEBE ŞUTLUYORUZ!
    const res = await fetch("/api/auth/send-panel-request", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + currentToken, // Ben içerideki adamım diyoruz
      },
      body: JSON.stringify({
        adminReason,
        requestedTeam,
      }),
    });

    const data = await res.json();

    if (res.ok) {
      alert(
        data.message ||
          "Yöneticilik başvurunuz Kurucu Admin onay listesine başarıyla şutlanmıştır! 👑",
      );
      checkMyRequestStatus();
    } else {
      alert(data.error || "Başvuru sırasında bir hata oluştu.");
    }
  } catch (err) {
    console.error(err);
    alert("Başvuru gönderilirken bir hata oluştu bro.");
  }
}
async function toggleReasonField() {
  const isChecked = document.getElementById("reg-admin-request").checked;
  const reasonContainer = document.getElementById("reason-field-container");
  const teamContainer = document.getElementById("team-request-container");

  if (isChecked) {
    reasonContainer.style.display = "block";
    teamContainer.style.display = "block";

    try {
      const res = await fetch("/api/players/teams");
      const teams = await res.json();
      const selectObj = document.getElementById("reg-admin-team");

      if (!teams || teams.length === 0) {
        selectObj.innerHTML = `<option value="">Sistemde henüz kayıtlı takım bulunmamaktadır.</option>`;
      } else {
        selectObj.innerHTML = teams
          .map((t) => `<option value="${escapeHtml(t.name)}">${escapeHtml(t.name)}</option>`)
          .join("");
      }
    } catch (err) {
      console.error("Kayıt ekranı takım listesi yüklenirken hata:", err);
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
      let username = data.username || "";

      if (data.token) {
        try {
          const base64Url = data.token.split(".")[1];
          const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
          const payload = JSON.parse(window.atob(base64));
          responsibleTeam = payload.responsibleTeam || "";
          username = payload.username || payload.name || "";
        } catch (e) {
          console.error("Token ayrıştırma hatası:", e);
        }
      }

      if (!username) {
        username = email.split("@")[0];
      }

      // ... (Giriş başarılı olduktan sonraki kısım) ...

      if (rememberMe) {
        localStorage.setItem("token", data.token);
        localStorage.setItem("role", data.role);
        localStorage.setItem("username", username);

        // Takım adı resmi haliyle saklanır ("Fenerbahçe"); karşılaştırmalarda
        // temizleMetin ayrıca kullanılır.
        localStorage.setItem("responsibleTeam", responsibleTeam);

        sessionStorage.removeItem("token");
        sessionStorage.removeItem("role");
        sessionStorage.removeItem("username");
        sessionStorage.removeItem("responsibleTeam");
      } else {
        localStorage.removeItem("token");
        localStorage.removeItem("role");
        localStorage.removeItem("username");
        localStorage.removeItem("responsibleTeam");

        sessionStorage.setItem("token", data.token);
        sessionStorage.setItem("role", data.role);
        sessionStorage.setItem("username", username);

        // Beni hatırla seçilmediyse oturum sadece bu sekme açıkken geçerli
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

async function fetchPlayers() {
  try {
    const res = await fetch("/api/players");
    allPlayers = await res.json();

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

// Ekranda en son gösterilen oyuncu listesi (sıralama bu liste üzerinde yapılır)
let sonGosterilenOyuncular = [];

function renderPlayerList(players) {
  sonGosterilenOyuncular = players;
  const role = localStorage.getItem("role") || sessionStorage.getItem("role");
  const userTeam =
    localStorage.getItem("responsibleTeam") ||
    sessionStorage.getItem("responsibleTeam") ||
    "";
  const isAdmin =
    role === "Admin" || role === "Kurucu Admin" || role === "Süper Admin";

  // 🚨 TÜRKÇE HARF VE GİZLİ BOŞLUK KİLİDİNİ KIRAN İÇ FONKSİYON kanka:
  const garantiTemizle = (metin) => {
    if (!metin) return "";
    return metin
      .toString()
      .trim()
      .toLowerCase()
      .replace(/ğ/g, "g")
      .replace(/ü/g, "u")
      .replace(/ş/g, "s")
      .replace(/ı/g, "i")
      .replace(/ö/g, "o")
      .replace(/ç/g, "c")
      .replace(/İ/g, "i")
      .replace(/[^a-z0-9]/g, "");
  };

  const temizUserTeam = garantiTemizle(userTeam);

  // 👑 ESAME SIRALAMASI: KALECİDEN FORVETE DOĞRU KUSURSUZ SIRALANDI
  const categories = [
    "Kaleci",
    "Defans",
    "Bek",
    "Orta Saha",
    "Kanat",
    "Forvet",
  ];

  let html = `
    <div class="d-flex justify-content-between align-items-center mt-4 mb-3">
      <h3 style="font-weight: 700; color: #212529; margin: 0;">Mevki Bazlı Detaylı Performans Analizi</h3>
      <button onclick="clearTeamFilter()" class="btn btn-sm btn-outline-secondary fw-bold px-3 shadow-sm">
        ⬅️ Filtreyi Temizle / Geri Dön
      </button>
    </div>
  `;

  const getSortIcon = (key) => {
    if (currentSortKey !== key) return " ↕️";
    return currentSortOrder === "desc" ? " 🔽" : " 🔼";
  };

  categories.forEach((cat) => {
    let catPlayers = players.filter((p) => p.position === cat);
    if (catPlayers.length === 0) return;

    if (currentSortKey) {
      catPlayers.sort((a, b) => {
        let valA =
          a[currentSortKey] !== undefined && a[currentSortKey] !== null
            ? parseFloat(a[currentSortKey])
            : -Infinity;
        let valB =
          b[currentSortKey] !== undefined && b[currentSortKey] !== null
            ? parseFloat(b[currentSortKey])
            : -Infinity;

        return currentSortOrder === "desc" ? valB - valA : valA - valB;
      });
    }

    let thFields = `
      <th class="text-center text-white" style="background-color: #1e293b; cursor:pointer;" onclick="toggleSort('totalMatches')">Toplam Maç${getSortIcon("totalMatches")}</th>
      <th class="text-center text-white" style="background-color: #334155; cursor:pointer;" onclick="toggleSort('starts11')">11 Başlama${getSortIcon("starts11")}</th>
    `;

    if (cat === "Defans") {
      thFields += `
        <th class="text-center" style="cursor:pointer;" onclick="toggleSort('goals')">Gol${getSortIcon("goals")}</th>
        <th class="text-center" style="cursor:pointer;" onclick="toggleSort('assists')">Asist${getSortIcon("assists")}</th>
        <th class="text-center" style="cursor:pointer;" onclick="toggleSort('tackles')">Top Çalma${getSortIcon("tackles")}</th>
        <th class="text-center" style="cursor:pointer;" onclick="toggleSort('interceptions')">Pas Arası${getSortIcon("interceptions")}</th>
        <th class="text-center" style="cursor:pointer;" onclick="toggleSort('crosses')">İsabetli Orta${getSortIcon("crosses")}</th>
        <th class="text-center text-danger" style="cursor:pointer;" onclick="toggleSort('foulsCommitted')">Yapılan Faul${getSortIcon("foulsCommitted")}</th>
        <th class="text-center text-white" style="background-color: #15803d; cursor:pointer;" onclick="toggleSort('duelsWon')">%İkili Müc.${getSortIcon("duelsWon")}</th>`;
    } else if (cat === "Bek") {
      thFields += `
        <th class="text-center" style="cursor:pointer;" onclick="toggleSort('goals')">Gol${getSortIcon("goals")}</th>
        <th class="text-center" style="cursor:pointer;" onclick="toggleSort('assists')">Asist${getSortIcon("assists")}</th>
        <th class="text-center" style="cursor:pointer;" onclick="toggleSort('tackles')">Top Çalma${getSortIcon("tackles")}</th>
        <th class="text-center" style="cursor:pointer;" onclick="toggleSort('crosses')">İsabetli Orta${getSortIcon("crosses")}</th>
        <th class="text-center text-danger" style="cursor:pointer;" onclick="toggleSort('foulsCommitted')">Yapılan Faul${getSortIcon("foulsCommitted")}</th>
        <th class="text-center text-white" style="background-color: #15803d; cursor:pointer;" onclick="toggleSort('duelsWon')">%İkili Müc.${getSortIcon("duelsWon")}</th>`;
    } else if (cat === "Orta Saha") {
      thFields += `
        <th class="text-center" style="cursor:pointer;" onclick="toggleSort('goals')">Gol${getSortIcon("goals")}</th>
        <th class="text-center" style="cursor:pointer;" onclick="toggleSort('assists')">Asist${getSortIcon("assists")}</th>
        <th class="text-center" style="cursor:pointer;" onclick="toggleSort('keyPasses')">Kilit Pas${getSortIcon("keyPasses")}</th>
        <th class="text-center" style="cursor:pointer;" onclick="toggleSort('passAccuracy')">Pas %${getSortIcon("passAccuracy")}</th>
        <th class="text-center text-warning" style="cursor:pointer;" onclick="toggleSort('longPassAccuracy')">Uzun Pas %${getSortIcon("longPassAccuracy")}</th>
        <th class="text-center text-warning" style="cursor:pointer;" onclick="toggleSort('ballRecoveries')">Top Kazanma${getSortIcon("ballRecoveries")}</th>
        <th class="text-center" style="cursor:pointer;" onclick="toggleSort('dribbles')">Başarılı Çalım${getSortIcon("dribbles")}</th>
        <th class="text-center text-danger" style="cursor:pointer;" onclick="toggleSort('foulsCommitted')">Yapılan Faul${getSortIcon("foulsCommitted")}</th>
        <th class="text-center text-white" style="background-color: #15803d; cursor:pointer;" onclick="toggleSort('duelsWon')">%İkili Müc.${getSortIcon("duelsWon")}</th>`;
    } else if (cat === "Kanat") {
      thFields += `
        <th class="text-center" style="cursor:pointer;" onclick="toggleSort('goals')">Gol${getSortIcon("goals")}</th>
        <th class="text-center" style="cursor:pointer;" onclick="toggleSort('assists')">Asist${getSortIcon("assists")}</th>
        <th class="text-center" style="cursor:pointer;" onclick="toggleSort('dribbles')">Başarılı Çalım${getSortIcon("dribbles")}</th>
        <th class="text-center" style="cursor:pointer;" onclick="toggleSort('crosses')">İsabetli Orta${getSortIcon("crosses")}</th>
        <th class="text-center text-danger" style="cursor:pointer;" onclick="toggleSort('foulsCommitted')">Yapılan Faul${getSortIcon("foulsCommitted")}</th>
        <th class="text-center text-white" style="background-color: #15803d; cursor:pointer;" onclick="toggleSort('duelsWon')">%İkili Müc.${getSortIcon("duelsWon")}</th>`;
    } else if (cat === "Forvet") {
      thFields += `
        <th class="text-center" style="cursor:pointer;" onclick="toggleSort('goals')">Gol${getSortIcon("goals")}</th>
        <th class="text-center" style="cursor:pointer;" onclick="toggleSort('assists')">Asist${getSortIcon("assists")}</th>
        <th class="text-center text-primary" style="cursor:pointer;" onclick="toggleSort('xG')">xG${getSortIcon("xG")}</th>
        <th class="text-center" style="cursor:pointer;" onclick="toggleSort('shotsOnTarget')">İsabetli Şut${getSortIcon("shotsOnTarget")}</th>
        <th class="text-center" style="cursor:pointer;" onclick="toggleSort('headerShots')">Kafa Şutu${getSortIcon("headerShots")}</th>
        <th class="text-center text-danger" style="cursor:pointer;" onclick="toggleSort('foulsCommitted')">Yapılan Faul${getSortIcon("foulsCommitted")}</th>
        <th class="text-center text-white" style="background-color: #15803d; cursor:pointer;" onclick="toggleSort('duelsWon')">%İkili Müc.${getSortIcon("duelsWon")}</th>`;
    } else if (cat === "Kaleci") {
      thFields += `
        <th class="text-center" style="cursor:pointer;" onclick="toggleSort('saves')">Kurtarış${getSortIcon("saves")}</th>
        <th class="text-center" style="cursor:pointer;" onclick="toggleSort('goalsConceded')">Yenilen Gol${getSortIcon("goalsConceded")}</th>
        <th class="text-center" style="cursor:pointer;" onclick="toggleSort('cleanSheets')">Clean Sheet${getSortIcon("cleanSheets")}</th>`;
    }

    html += `
      <h5 class="mt-3 text-secondary fw-bold" style="font-size:15px; border-left: 4px solid #0b1f33; padding-left:8px;">${cat} Bölgesi <span class="text-muted small fw-normal">(Sıralamak için sütun başlıklarına tıklayabilirsiniz bro)</span></h5>
      <div class="table-responsive shadow-sm rounded mb-4">
        <table class="table table-sm table-hover align-middle bg-white m-0" style="font-size: 14px;">
            <thead style="background-color: #0b1f33; color: #ffffff;">
                <tr>
                    <th class="py-2 ps-3" style="width:18%;">Oyuncu Adı</th>
                    <th class="py-2" style="width:12%;">Takım</th>
                    ${thFields}
                    ${isAdmin ? "<th class='py-2 text-end' style='width:12%; padding-right:15px;'>İşlemler</th>" : ""}
                </tr>
            </thead>
            <tbody>
                ${catPlayers
                  .map((p) => {
                    let tdFields = `<td class="text-center fw-semibold text-dark">${checkData(p.totalMatches)}</td><td class="text-center fw-semibold text-primary">${checkData(p.starts11)}</td>`;

                    if (cat === "Defans") {
                      tdFields += `<td class="text-center fw-bold">${checkData(p.goals)}</td><td class="text-center">${checkData(p.assists)}</td><td class="text-center text-dark fw-semibold">${checkData(p.tackles)}</td><td class="text-center text-dark fw-semibold">${checkData(p.interceptions)}</td><td class="text-center text-success fw-semibold">${checkData(p.crosses)}</td><td class="text-center text-danger fw-semibold">${checkData(p.foulsCommitted)}</td><td class="text-center table-success fw-bold">${checkData(p.duelsWon, true)}</td>`;
                    } else if (cat === "Bek") {
                      tdFields += `<td class="text-center fw-bold">${checkData(p.goals)}</td> <td class="text-center fw-bold">${checkData(p.assists)}</td><td class="text-center text-dark fw-semibold">${checkData(p.tackles)}</td><td class="text-center text-success fw-semibold">${checkData(p.crosses)}</td><td class="text-center text-danger fw-semibold">${checkData(p.foulsCommitted)}</td><td class="text-center table-success fw-bold">${checkData(p.duelsWon, true)}</td>`;
                    } else if (cat === "Orta Saha") {
                      tdFields += `<td class="text-center fw-bold">${checkData(p.goals)}</td><td class="text-center">${checkData(p.assists)}</td><td class="text-center text-info fw-semibold">${checkData(p.keyPasses)}</td><td class="text-center text-success fw-semibold">${checkData(p.passAccuracy, true)}</td><td class="text-center text-warning fw-bold">${checkData(p.longPassAccuracy, true)}</td><td class="text-center text-warning fw-bold">${checkData(p.ballRecoveries)}</td><td class="text-center text-info fw-semibold">${checkData(p.dribbles)}</td><td class="text-center text-danger fw-semibold">${checkData(p.foulsCommitted)}</td><td class="text-center table-success fw-bold">${checkData(p.duelsWon, true)}</td>`;
                    } else if (cat === "Kanat") {
                      tdFields += `<td class="text-center fw-bold">${checkData(p.goals)}</td><td class="text-center">${checkData(p.assists)}</td><td class="text-center text-info fw-semibold">${checkData(p.dribbles)}</td><td class="text-center text-success fw-semibold">${checkData(p.crosses)}</td><td class="text-center text-danger fw-semibold">${checkData(p.foulsCommitted)}</td><td class="text-center table-success fw-bold">${checkData(p.duelsWon, true)}</td>`;
                    } else if (cat === "Forvet") {
                      tdFields += `<td class="text-center fw-bold">${checkData(p.goals)}</td><td class="text-center">${checkData(p.assists)}</td><td class="text-center text-primary fw-semibold">${checkData(p.xG)}</td><td class="text-center text-info fw-semibold">${checkData(p.shotsOnTarget)}</td><td class="text-center text-secondary fw-semibold">${checkData(p.headerShots)}</td><td class="text-center text-danger fw-semibold">${checkData(p.foulsCommitted)}</td><td class="text-center table-success fw-bold">${checkData(p.duelsWon, true)}</td>`;
                    } else if (cat === "Kaleci") {
                      tdFields += `<td class="text-center text-danger fw-bold">${checkData(p.saves)}</td><td class="text-center text-dark fw-bold">${checkData(p.goalsConceded)}</td><td class="text-center text-success fw-bold">${p.cleanSheets !== undefined && p.cleanSheets !== null && p.cleanSheets !== "" ? p.cleanSheets + " Maç" : checkData(p.cleanSheets)}</td>`;
                    }

                    // 🚨 BURAYI SIFIR HATA PAYLI VE KANIRTAN KONTROLLE DEĞİŞTİRDİM BRO:
                    const temizPlayerTeam = garantiTemizle(p.team || "");

                    const canManageThisPlayer =
                      role === "Kurucu Admin" ||
                      role === "Süper Admin" ||
                      (role === "Admin" &&
                        temizUserTeam !== "" &&
                        temizUserTeam === temizPlayerTeam);

                    return `
                      <tr>
                          <td class="fw-bold ps-3 py-2">${escapeHtml(p.name)}</td>
                          <td class="text-secondary">${escapeHtml(p.team)}</td>
                          ${tdFields}
                          ${
                            canManageThisPlayer
                              ? `
                              <td class="text-end" style="padding-right:15px;">
                                  <button class="btn btn-sm btn-link text-warning p-0 me-2" style="text-decoration:none; font-weight:600;" onclick="editPlayer('${p._id}')">Düzenle</button>
                                  <button class="btn btn-sm btn-link text-danger p-0" style="text-decoration:none; font-weight:600;" onclick="deletePlayer('${p._id}')">Sil</button>
                              </td>`
                              : isAdmin
                                ? `<td class="text-end text-muted small fw-bold" style="padding-right:15px; font-style: italic; color: #dc3545 !important;">Yetki Yok 🔒</td>`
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

function toggleSort(key) {
  if (currentSortKey === key) {
    currentSortOrder = currentSortOrder === "desc" ? "asc" : "desc";
  } else {
    currentSortKey = key;
    currentSortOrder = "desc";
  }

  renderPlayerList(sonGosterilenOyuncular);
}

function onPositionChange(selectedPos = null) {
  const pos = selectedPos || document.getElementById("p-position").value;
  const container = document.getElementById("stats-inputs-container");
  let html = "";

  if (pos === "Defans") {
    html = `
      <div class="col-md-2"><input type="number" id="p-goals" class="form-control form-control-sm" placeholder="Gol" /></div>
      <div class="col-md-2"><input type="number" id="p-assists" class="form-control form-control-sm" placeholder="Asist" /></div>
      <div class="col-md-2"><input type="number" id="p-tackles" class="form-control form-control-sm" placeholder="Top Çalma" /></div>
      <div class="col-md-2"><input type="number" id="p-interceptions" class="form-control form-control-sm" placeholder="Pas Arası" /></div>
      <div class="col-md-1"><input type="number" id="p-crosses" class="form-control form-control-sm" placeholder="Orta" /></div>
      <div class="col-md-1"><input type="number" id="p-foulscommitted" class="form-control form-control-sm" placeholder="Faul" style="border: 1px solid #dc3545;" /></div>
      <div class="col-md-2"><input type="number" id="p-duelswon" class="form-control form-control-sm" placeholder="İkili Müc. %" style="border: 1px solid #15803d;" /></div>`;
  } else if (pos === "Bek") {
    html = `
      <div class="col-md-2"><input type="number" id="p-goals" class="form-control form-control-sm" placeholder="Gol" /></div>
      <div class="col-md-2"><input type="number" id="p-assists" class="form-control form-control-sm" placeholder="Asist" /></div>
      <div class="col-md-3"><input type="number" id="p-tackles" class="form-control form-control-sm" placeholder="Top Çalma" /></div>
      <div class="col-md-3"><input type="number" id="p-crosses" class="form-control form-control-sm" placeholder="İsabetli Orta" /></div>
      <div class="col-md-2"><input type="number" id="p-foulscommitted" class="form-control form-control-sm" placeholder="Faul" style="border: 1px solid #dc3545;" /></div>
      <div class="col-md-2"><input type="number" id="p-duelswon" class="form-control form-control-sm" placeholder="İkili Müc. %" style="border: 1px solid #15803d;" /></div>`;
  } else if (pos === "Orta Saha") {
    html = `
      <div class="col-md-2"><input type="number" id="p-goals" class="form-control form-control-sm" placeholder="Gol" /></div>
      <div class="col-md-2"><input type="number" id="p-assists" class="form-control form-control-sm" placeholder="Asist" /></div>
      <div class="col-md-2"><input type="number" id="p-keypasses" class="form-control form-control-sm" placeholder="Kilit Pas" /></div>
      <div class="col-md-2"><input type="number" id="p-passaccuracy" class="form-control form-control-sm" placeholder="Pas %" /></div>
      <div class="col-md-2"><input type="number" id="p-longpassaccuracy" class="form-control form-control-sm" placeholder="Uzun Pas %" style="border: 1px solid #ffc107;" /></div>
      <div class="col-md-2"><input type="number" id="p-ballrecoveries" class="form-control form-control-sm" placeholder="Top Kazanma" style="border: 1px solid #ffc107;" /></div>
      <div class="col-md-2 mt-2"><input type="number" id="p-dribbles" class="form-control form-control-sm" placeholder="Çalım" /></div>
      <div class="col-md-2 mt-2"><input type="number" id="p-foulscommitted" class="form-control form-control-sm" placeholder="Faul" style="border: 1px solid #dc3545;" /></div>
      <div class="col-md-2 mt-2"><input type="number" id="p-duelswon" class="form-control form-control-sm" placeholder="İkili Müc. %" style="border: 1px solid #15803d;" /></div>`;
  } else if (pos === "Kanat") {
    html = `
      <div class="col-md-2"><input type="number" id="p-goals" class="form-control form-control-sm" placeholder="Gol" /></div>
      <div class="col-md-2"><input type="number" id="p-assists" class="form-control form-control-sm" placeholder="Asist" /></div>
      <div class="col-md-2"><input type="number" id="p-dribbles" class="form-control form-control-sm" placeholder="Çalım" /></div>
      <div class="col-md-2"><input type="number" id="p-crosses" class="form-control form-control-sm" placeholder="Orta" /></div>
      <div class="col-md-2"><input type="number" id="p-foulscommitted" class="form-control form-control-sm" placeholder="Faul" style="border: 1px solid #dc3545;" /></div>
      <div class="col-md-2"><input type="number" id="p-duelswon" class="form-control form-control-sm" placeholder="İkili Müc. %" style="border: 1px solid #15803d;" /></div>`;
  } else if (pos === "Forvet") {
    html = `
      <div class="col-md-2"><input type="number" id="p-goals" class="form-control form-control-sm" placeholder="Gol" /></div>
      <div class="col-md-2"><input type="number" id="p-assists" class="form-control form-control-sm" placeholder="Asist" /></div>
      <div class="col-md-2"><input type="number" id="p-xg" class="form-control form-control-sm" placeholder="xG" /></div>
      <div class="col-md-2"><input type="number" id="p-shotsontarget" class="form-control form-control-sm" placeholder="İsabetli Şut" /></div>
      <div class="col-md-2"><input type="number" id="p-headershots" class="form-control form-control-sm" placeholder="Kafa Şutu" /></div>
      <div class="col-md-1 mt-1"><input type="number" id="p-foulscommitted" class="form-control form-control-sm" placeholder="Faul" style="border: 1px solid #dc3545;" /></div>
      <div class="col-md-1 mt-1"><input type="number" id="p-duelswon" class="form-control form-control-sm" placeholder="İkili Müc. %" style="border: 1px solid #15803d;" /></div>`;
  } else if (pos === "Kaleci") {
    html = `
      <div class="col-md-4"><input type="number" id="p-saves" class="form-control form-control-sm" placeholder="Kurtarış" /></div>
      <div class="col-md-4"><input type="number" id="p-goalsconceded" class="form-control form-control-sm" placeholder="Yenilen Gol" /></div>
      <div class="col-md-4"><input type="number" id="p-cleansheets" class="form-control form-control-sm" placeholder="Clean Sheet" /></div>`;
  }

  container.innerHTML = html;
}

function editPlayer(id) {
  const player = allPlayers.find((p) => p._id.toString() === id.toString());
  if (!player) return;

  document.getElementById("p-name").value = player.name;
  document.getElementById("p-position").value = player.position;
  document.getElementById("p-totalmatches").value = player.totalMatches ?? "";
  document.getElementById("p-starts11").value = player.starts11 ?? "";

  const teamSelect = document.getElementById("p-team");
  if (teamSelect) teamSelect.value = player.team;

  onPositionChange(player.position);

  if (player.position === "Kaleci") {
    if (document.getElementById("p-saves"))
      document.getElementById("p-saves").value = player.saves ?? "";
    if (document.getElementById("p-goalsconceded"))
      document.getElementById("p-goalsconceded").value =
        player.goalsConceded ?? "";
    if (document.getElementById("p-cleansheets"))
      document.getElementById("p-cleansheets").value = player.cleanSheets ?? "";
  }

  if (player.position === "Defans") {
    if (document.getElementById("p-goals"))
      document.getElementById("p-goals").value = player.goals ?? "";
    if (document.getElementById("p-assists"))
      document.getElementById("p-assists").value = player.assists ?? "";
    if (document.getElementById("p-tackles"))
      document.getElementById("p-tackles").value = player.tackles ?? "";
    if (document.getElementById("p-interceptions"))
      document.getElementById("p-interceptions").value =
        player.interceptions ?? "";
    if (document.getElementById("p-crosses"))
      document.getElementById("p-crosses").value = player.crosses ?? "";
    if (document.getElementById("p-foulscommitted"))
      document.getElementById("p-foulscommitted").value =
        player.foulsCommitted ?? "";
    if (document.getElementById("p-duelswon"))
      document.getElementById("p-duelswon").value = player.duelsWon ?? "";
  } else if (player.position === "Bek") {
    if (document.getElementById("p-goals"))
      document.getElementById("p-goals").value = player.goals ?? "";
    if (document.getElementById("p-assists"))
      document.getElementById("p-assists").value = player.assists ?? "";
    if (document.getElementById("p-tackles"))
      document.getElementById("p-tackles").value = player.tackles ?? "";
    if (document.getElementById("p-crosses"))
      document.getElementById("p-crosses").value = player.crosses ?? "";
    if (document.getElementById("p-foulscommitted"))
      document.getElementById("p-foulscommitted").value =
        player.foulsCommitted ?? "";
    if (document.getElementById("p-duelswon"))
      document.getElementById("p-duelswon").value = player.duelsWon ?? "";
  } else if (player.position === "Orta Saha") {
    if (document.getElementById("p-goals"))
      document.getElementById("p-goals").value = player.goals ?? "";
    if (document.getElementById("p-assists"))
      document.getElementById("p-assists").value = player.assists ?? "";
    if (document.getElementById("p-keypasses"))
      document.getElementById("p-keypasses").value = player.keyPasses ?? "";
    if (document.getElementById("p-passaccuracy"))
      document.getElementById("p-passaccuracy").value =
        player.passAccuracy ?? "";
    if (document.getElementById("p-longpassaccuracy"))
      document.getElementById("p-longpassaccuracy").value =
        player.longPassAccuracy ?? "";
    if (document.getElementById("p-ballrecoveries"))
      document.getElementById("p-ballrecoveries").value =
        player.ballRecoveries ?? "";
    if (document.getElementById("p-dribbles"))
      document.getElementById("p-dribbles").value = player.dribbles ?? "";
    if (document.getElementById("p-foulscommitted"))
      document.getElementById("p-foulscommitted").value =
        player.foulsCommitted ?? "";
    if (document.getElementById("p-duelswon"))
      document.getElementById("p-duelswon").value = player.duelsWon ?? "";
  } else if (player.position === "Kanat") {
    if (document.getElementById("p-goals"))
      document.getElementById("p-goals").value = player.goals ?? "";
    if (document.getElementById("p-assists"))
      document.getElementById("p-assists").value = player.assists ?? "";
    if (document.getElementById("p-dribbles"))
      document.getElementById("p-dribbles").value = player.dribbles ?? "";
    if (document.getElementById("p-crosses"))
      document.getElementById("p-crosses").value = player.crosses ?? "";
    if (document.getElementById("p-foulscommitted"))
      document.getElementById("p-foulscommitted").value =
        player.foulsCommitted ?? "";
    if (document.getElementById("p-duelswon"))
      document.getElementById("p-duelswon").value = player.duelsWon ?? "";
  } else if (player.position === "Forvet") {
    if (document.getElementById("p-goals"))
      document.getElementById("p-goals").value = player.goals ?? "";
    if (document.getElementById("p-assists"))
      document.getElementById("p-assists").value = player.assists ?? "";
    if (document.getElementById("p-xg"))
      document.getElementById("p-xg").value = player.xG ?? "";
    if (document.getElementById("p-shotsontarget"))
      document.getElementById("p-shotsontarget").value =
        player.shotsOnTarget ?? "";
    if (document.getElementById("p-headershots"))
      document.getElementById("p-headershots").value = player.headerShots ?? "";
    if (document.getElementById("p-foulscommitted"))
      document.getElementById("p-foulscommitted").value =
        player.foulsCommitted ?? "";
    if (document.getElementById("p-duelswon"))
      document.getElementById("p-duelswon").value = player.duelsWon ?? "";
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
  const totalMatches = document.getElementById("p-totalmatches").value;
  const starts11 = document.getElementById("p-starts11").value;
  const name = document.getElementById("p-name").value.trim();
  const team = document.getElementById("p-team").value;
  const position = document.getElementById("p-position").value;

  if (!name || !team)
    return alert("Lütfen sporcu adı ve takım alanlarını eksiksiz doldurunuz.");

  const playerData = {
    name,
    team,
    position,
    totalMatches: totalMatches !== "" ? totalMatches : null,
    starts11: starts11 !== "" ? starts11 : null,
  };

  if (position === "Kaleci") {
    const savesInput = document.querySelector("#p-saves");
    const concededInput = document.querySelector("#p-goalsconceded");
    const cleanInput = document.querySelector("#p-cleansheets");

    playerData.saves =
      savesInput && savesInput.value !== "" ? savesInput.value : null;
    playerData.goalsConceded =
      concededInput && concededInput.value !== "" ? concededInput.value : null;
    playerData.cleanSheets =
      cleanInput && cleanInput.value !== "" ? cleanInput.value : null;
    playerData.penaltiesSaved = null;
  }

  if (position === "Defans") {
    playerData.goals =
      document.getElementById("p-goals").value !== ""
        ? document.getElementById("p-goals").value
        : null;
    playerData.assists =
      document.getElementById("p-assists").value !== ""
        ? document.getElementById("p-assists").value
        : null;
    playerData.tackles =
      document.getElementById("p-tackles").value !== ""
        ? document.getElementById("p-tackles").value
        : null;
    playerData.interceptions =
      document.getElementById("p-interceptions").value !== ""
        ? document.getElementById("p-interceptions").value
        : null;
    playerData.crosses =
      document.getElementById("p-crosses").value !== ""
        ? document.getElementById("p-crosses").value
        : null;
    playerData.foulsCommitted =
      document.getElementById("p-foulscommitted").value !== ""
        ? document.getElementById("p-foulscommitted").value
        : null;
    playerData.duelsWon =
      document.getElementById("p-duelswon").value !== ""
        ? document.getElementById("p-duelswon").value
        : null;
  } else if (position === "Bek") {
    playerData.goals =
      document.getElementById("p-goals").value !== ""
        ? document.getElementById("p-goals").value
        : null;
    playerData.assists =
      document.getElementById("p-assists").value !== ""
        ? document.getElementById("p-assists").value
        : null;
    playerData.tackles =
      document.getElementById("p-tackles").value !== ""
        ? document.getElementById("p-tackles").value
        : null;
    playerData.crosses =
      document.getElementById("p-crosses").value !== ""
        ? document.getElementById("p-crosses").value
        : null;
    playerData.foulsCommitted =
      document.getElementById("p-foulscommitted").value !== ""
        ? document.getElementById("p-foulscommitted").value
        : null;
    playerData.duelsWon =
      document.getElementById("p-duelswon").value !== ""
        ? document.getElementById("p-duelswon").value
        : null;
  } else if (position === "Orta Saha") {
    playerData.goals =
      document.getElementById("p-goals").value !== ""
        ? document.getElementById("p-goals").value
        : null;
    playerData.assists =
      document.getElementById("p-assists").value !== ""
        ? document.getElementById("p-assists").value
        : null;
    playerData.keyPasses =
      document.getElementById("p-keypasses").value !== ""
        ? document.getElementById("p-keypasses").value
        : null;
    playerData.passAccuracy =
      document.getElementById("p-passaccuracy").value !== ""
        ? document.getElementById("p-passaccuracy").value
        : null;
    playerData.longPassAccuracy =
      document.getElementById("p-longpassaccuracy").value !== ""
        ? document.getElementById("p-longpassaccuracy").value
        : null;
    playerData.ballRecoveries =
      document.getElementById("p-ballrecoveries").value !== ""
        ? document.getElementById("p-ballrecoveries").value
        : null;
    playerData.dribbles =
      document.getElementById("p-dribbles").value !== ""
        ? document.getElementById("p-dribbles").value
        : null;
    playerData.foulsCommitted =
      document.getElementById("p-foulscommitted").value !== ""
        ? document.getElementById("p-foulscommitted").value
        : null;
    playerData.duelsWon =
      document.getElementById("p-duelswon").value !== ""
        ? document.getElementById("p-duelswon").value
        : null;
  } else if (position === "Kanat") {
    playerData.goals =
      document.getElementById("p-goals").value !== ""
        ? document.getElementById("p-goals").value
        : null;
    playerData.assists =
      document.getElementById("p-assists").value !== ""
        ? document.getElementById("p-assists").value
        : null;
    playerData.dribbles =
      document.getElementById("p-dribbles").value !== ""
        ? document.getElementById("p-dribbles").value
        : null;
    playerData.crosses =
      document.getElementById("p-crosses").value !== ""
        ? document.getElementById("p-crosses").value
        : null;
    playerData.foulsCommitted =
      document.getElementById("p-foulscommitted").value !== ""
        ? document.getElementById("p-foulscommitted").value
        : null;
    playerData.duelsWon =
      document.getElementById("p-duelswon").value !== ""
        ? document.getElementById("p-duelswon").value
        : null;
  } else if (position === "Forvet") {
    playerData.goals =
      document.getElementById("p-goals").value !== ""
        ? document.getElementById("p-goals").value
        : null;
    playerData.assists =
      document.getElementById("p-assists").value !== ""
        ? document.getElementById("p-assists").value
        : null;
    playerData.xG =
      document.getElementById("p-xg").value !== ""
        ? document.getElementById("p-xg").value
        : null;
    playerData.shotsOnTarget =
      document.getElementById("p-shotsontarget").value !== ""
        ? document.getElementById("p-shotsontarget").value
        : null;
    playerData.headerShots =
      document.getElementById("p-headershots").value !== ""
        ? document.getElementById("p-headershots").value
        : null;
    playerData.foulsCommitted =
      document.getElementById("p-foulscommitted").value !== ""
        ? document.getElementById("p-foulscommitted").value
        : null;
    playerData.duelsWon =
      document.getElementById("p-duelswon").value !== ""
        ? document.getElementById("p-duelswon").value
        : null;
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
      // Sunucunun söylediği gerçek sebebi göster (ör. "Pas % 100'den büyük olamaz.")
      const hata = await res.json().catch(() => ({}));
      alert(hata.error || "Yetki hatası veya geçersiz veri!");
      return;
    }

    alert(
      editingPlayerId
        ? "Sporcu bilgileri güncellendi! 💾"
        : "Sporcu kaydı işlendi! 📋",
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
    console.error(err);
  }
}

async function deletePlayer(id) {
  if (!confirm("Silmek istediğinize emin misiniz?")) return;
  const currentToken =
    localStorage.getItem("token") || sessionStorage.getItem("token");
  try {
    const res = await fetch(`/api/players/${id}`, {
      method: "DELETE",
      headers: { Authorization: "Bearer " + currentToken },
    });
    if (res.ok) {
      alert("Sporcu kaydı kaldırıldı.");
      fetchPlayers();
    }
  } catch (err) {
    console.error(err);
  }
}

function filterPlayers() {
  const searchText = temizleMetin(
    document.getElementById("search-input").value,
  );
  const filtered = allPlayers.filter(
    (p) =>
      temizleMetin(p.name).includes(searchText) ||
      temizleMetin(p.team).includes(searchText),
  );
  renderPlayerList(filtered);
}

async function renderLeagueTable() {
  try {
    const res = await fetch("/api/players/teams");
    const teams = await res.json();
    const tbody = document.getElementById("league-table-body");
    if (teams.length === 0) {
      tbody.innerHTML = `<tr><td colspan="10" class="text-muted text-center py-3">Kayıtlı takım yok.</td></tr>`;
      return;
    }

    const currentRole =
      localStorage.getItem("role") || sessionStorage.getItem("role");
    const isSuperOrCreator =
      currentRole === "Kurucu Admin" || currentRole === "Süper Admin";

    tbody.innerHTML = teams
      .map((t, index) => {
        const deleteButton = isSuperOrCreator
          ? `<button data-team="${escapeHtml(t.name)}" onclick="event.stopPropagation(); deleteTeamFromServer('${t._id}', this.dataset.team)" class="btn btn-sm btn-link text-danger p-0 ms-2" style="text-decoration:none; font-weight:700;">❌</button>`
          : "";

        return `<tr data-team="${escapeHtml(t.name)}" onclick="selectTeamForAnalysis(this.dataset.team)" style="cursor: pointer;" class="${temizleMetin(selectedTeam) === temizleMetin(t.name) ? "table-primary fw-bold" : ""}">
        <td class="ps-3 py-2 fw-bold">${index + 1}</td>
        <td class="text-primary fw-semibold d-flex justify-content-between align-items-center">
          <span>🛡️ ${escapeHtml(t.name)} <span class="text-muted small" style="font-size:11px;">(Detaylar için tıklayınız)</span></span>
          ${deleteButton}
        </td>
        <td class="text-center">${t.o}</td><td class="text-center">${t.g}</td><td class="text-center">${t.b}</td><td class="text-center">${t.m}</td><td class="text-center">${t.ag}</td><td class="text-center">${t.yg}</td><td class="text-center">${t.av}</td><td class="text-center fw-bold" style="background-color: #f8f9fa;">${t.p}</td>
      </tr>`;
      })
      .map((item) => item)
      .join("");

    const playerTeamSelect = document.getElementById("p-team");
    const adminTakimi =
      localStorage.getItem("responsibleTeam") ||
      sessionStorage.getItem("responsibleTeam") ||
      "";
    const secilebilirTakimlar =
      currentRole === "Admin"
        ? teams.filter((t) => temizleMetin(t.name) === temizleMetin(adminTakimi))
        : teams;
    if (playerTeamSelect && teams)
      playerTeamSelect.innerHTML = secilebilirTakimlar
        .map((t) => `<option value="${escapeHtml(t.name)}">${escapeHtml(t.name)}</option>`)
        .join("");
  } catch (err) {
    console.error("Lig tablosu render edilirken hata oluştu kanka:", err);
  }
}

function selectTeamForAnalysis(teamName) {
  if (!teamName) return;
  selectedTeam = teamName;

  renderLeagueTable();

  const filteredPlayers = allPlayers.filter(
    (p) => p.team && temizleMetin(p.team) === temizleMetin(teamName),
  );

  renderPlayerList(filteredPlayers);
  document
    .getElementById("player-list-container")
    .scrollIntoView({ behavior: "smooth" });
}

function logout() {
  localStorage.clear();
  sessionStorage.clear();
  location.reload();
}

function clearTeamFilter() {
  selectedTeam = null;
  currentSortKey = null;
  renderLeagueTable();
  document.getElementById("player-list-container").innerHTML =
    `<div class="alert alert-info text-center mt-4 shadow-sm">💡 Detaylı performans analizlerini görüntülemek için lütfen yukarıdaki puan tablosundan bir takım seçiniz.</div>`;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function fetchPendingAdmins() {
  try {
    const res = await fetch("/api/auth/pending-admins", { headers: authHeaders() });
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
          <strong class="text-dark">${escapeHtml(u.username)}</strong> <span class="text-secondary small">(${escapeHtml(u.email)})</span>
          <div class="text-dark small mt-1"><strong>Talep Edilen Kulüp:</strong> <span class="badge bg-primary px-2 py-1">${escapeHtml(u.responsibleTeam || "Belirtilmedi")}</span></div>
          <div class="text-muted small mt-1" style="font-style: italic;"><strong>Başvuru Gerekçesi:</strong> "${escapeHtml(u.adminReason || "Belirtilmedi")}"</div>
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
    console.error("Bekleyen başvurular yüklenirken hata:", err);
  }
}

async function fetchActiveAdmins() {
  try {
    const res = await fetch("/api/auth/active-admins", { headers: authHeaders() });
    const activeAdmins = await res.json();
    const tbody = document.getElementById("active-admins-list-body");

    if (!tbody) return;
    if (activeAdmins.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" class="text-muted text-center py-3">Sistemde aktif yönetici kaydı bulunmamaktadır.</td></tr>`;
      return;
    }

    tbody.innerHTML = activeAdmins
      .map((admin) => {
        const roleBadge =
          admin.role === "Süper Admin"
            ? `<span class="badge bg-success">Süper Admin</span>`
            : `<span class="badge bg-info text-dark">Takım Admini</span>`;
        return `
        <tr>
          <td class="ps-3 py-2 fw-bold text-dark">${escapeHtml(admin.username)}</td>
          <td class="text-secondary">${escapeHtml(admin.email)}</td>
          <td>${roleBadge}</td>
          <td class="fw-bold text-primary">${escapeHtml(admin.responsibleTeam) || '<span class="text-muted italic">Tüm Takımlar (Genel)</span>'}</td>
          <td class="pe-3 text-end">
            <button data-team="${escapeHtml(admin.responsibleTeam)}" onclick="changeAdminTeam('${admin._id}', this.dataset.team)" class="btn btn-sm btn-outline-warning fw-bold me-1" style="font-size:11px;">⚽ Kulüp Değiştir</button>
            <button data-username="${escapeHtml(admin.username)}" onclick="removeAdminFromServer('${admin._id}', this.dataset.username)" class="btn btn-sm btn-outline-danger fw-bold" style="font-size:11px;">❌ Yetki İptal</button>
          </td>
        </tr>`;
      })
      .join("");
  } catch (err) {
    console.error("Aktif yöneticiler listelenirken hata:", err);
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
    console.error(err);
  }
}

async function changeAdminTeam(userId, currentTeam) {
  try {
    const teamsRes = await fetch("/api/players/teams");
    const teams = await teamsRes.json();

    if (!teams || teams.length === 0)
      return alert("Sistemde kayıtlı takım bulunmamaktadır.");

    let selectHtml = `<select id="modal-new-team-select" class="form-select form-select-sm mt-2">`;
    selectHtml += `<option value="" ${currentTeam === "" ? "selected" : ""}>Tüm Takımlar (Genel Yönetim)</option>`;
    teams.forEach((t) => {
      selectHtml += `<option value="${escapeHtml(t.name)}" ${temizleMetin(t.name) === temizleMetin(currentTeam) ? "selected" : ""}>🛡️ ${escapeHtml(t.name)}</option>`;
    });
    selectHtml += `</select>`;

    const overlay = document.createElement("div");
    overlay.style =
      "position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.5); z-index: 9999; display: flex; align-items: center; justify-content: center;";
    overlay.innerHTML = `
      <div class="bg-white p-4 rounded shadow-lg text-center" style="max-width: 400px; width: 90%;">
        <h6 class="fw-bold text-dark mb-3">Yönetici Kulüp Atama Merkezi</h6>
        ${selectHtml}
        <div class="d-flex justify-content-center gap-2 mt-4">
          <button id="btn-modal-cancel" class="btn btn-sm btn-secondary fw-bold px-3">İptal</button>
          <button id="btn-modal-save" class="btn btn-sm btn-warning fw-bold px-3 text-dark">💾 Değişiklikleri Kaydet</button>
        </div>
      </div>`;

    document.body.appendChild(overlay);

    document.getElementById("btn-modal-cancel").onclick = () =>
      overlay.remove();
    document.getElementById("btn-modal-save").onclick = async () => {
      const selectedValue = document.getElementById(
        "modal-new-team-select",
      ).value;
      const res = await fetch(`/api/auth/update-admin-team/${userId}`, {
        method: "PUT",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ newTeam: selectedValue }),
      });

      if (res.ok) {
        alert("Yöneticinin sorumlu olduğu kulüp başarıyla güncellenmiştir. 💾");
        overlay.remove();
        fetchActiveAdmins();
      } else {
        const errorData = await res.json();
        alert(errorData.error || "Hata oluştu.");
      }
    };
  } catch (err) {
    console.error(err);
  }
}

async function removeAdminFromServer(userId, username) {
  if (
    !confirm(
      `⚠️ UYARI: ${username} isimli kullanıcının tüm yönetim yetkilerini iptal etmek istiyor musunuz?`,
    )
  )
    return;
  try {
    const res = await fetch(`/api/auth/remove-admin/${userId}`, {
      method: "DELETE",
      headers: authHeaders(),
    });
    if (res.ok) {
      alert(
        "İlgili kullanıcının yönetici yetkileri başarıyla iptal edilmiştir. ❌",
      );
      fetchActiveAdmins();
    }
  } catch (err) {
    console.error(err);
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
    if (res.ok) {
      alert("Yönetici yetkileri başarıyla tanımlanmıştır kanka! 👑");
      location.reload();
    } else {
      const errorData = await res.json();
      alert(errorData.error || "Onaylama sırasında hata oluştu.");
    }
  } catch (err) {
    console.error("Onaylama hatası:", err);
  }
}

async function rejectAdmin(userId) {
  if (!confirm("Bu başvuruyu reddetmek istediğinize emin misiniz?")) return;
  try {
    const res = await fetch(`/api/auth/reject-admin/${userId}`, {
      method: "PUT",
      headers: authHeaders(),
    });
    if (res.ok) {
      alert("Başvuru reddedilmiştir. ❌");
      fetchPendingAdmins();
      fetchActiveAdmins();
    } else {
      const errorData = await res.json();
      alert(errorData.error || "Reddetme işlemi sırasında bir hata oluştu.");
    }
  } catch (err) {
    console.error("Reddetme hatası:", err);
  }
}

async function deleteTeamFromServer(teamId, teamName) {
  if (
    !confirm(
      `⚠️ DİKKAT: ${teamName} takımını ligden çıkarmak istediğinize emin misiniz?`,
    )
  )
    return;
  const currentToken =
    localStorage.getItem("token") || sessionStorage.getItem("token");

  try {
    const res = await fetch(`/api/players/teams/${teamId}`, {
      method: "DELETE",
      headers: { Authorization: "Bearer " + currentToken },
    });

    const data = await res.json();
    if (res.ok) {
      alert(data.message);
      if (selectedTeam === teamName) clearTeamFilter();
      renderLeagueTable();
    } else {
      alert(data.error);
    }
  } catch (err) {
    console.error("Takım silinirken hata oluştu kanka:", err);
  }
}
