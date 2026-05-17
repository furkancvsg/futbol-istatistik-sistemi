let allPlayers = [];
let editingPlayerId = null;

window.onload = () => {
  if (localStorage.getItem("token")) {
    showDashboard();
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

  const role = localStorage.getItem("role");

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

async function login() {
  const email = document.getElementById("login-email").value;
  const password = document.getElementById("login-password").value;

  try {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (res.ok) {
      localStorage.setItem("token", data.token);
      localStorage.setItem("role", data.role);
      showDashboard();
    } else alert(data.error || "Giriş başarısız!");
  } catch (err) {
    console.error(err);
  }
}

async function fetchPlayers() {
  try {
    const res = await fetch("/api/players");
    allPlayers = await res.json();
    allPlayers.sort((a, b) => b.goals - a.goals);
    renderPlayerList(allPlayers);
  } catch (err) {
    console.error("Veriler yüklenemedi!");
  }
}

function renderPlayerList(players) {
  const role = localStorage.getItem("role");
  const isAdmin = role === "Admin" || role === "Kurucu Admin";

  let html = `
        <h3 class="mt-4 mb-3" style="font-weight: 700; color: #212529;">Oyuncu Performans Analizi (FBref Standardı)</h3>
        <div class="table-responsive shadow-sm rounded">
          <table class="table table-sm table-hover align-middle bg-white m-0" style="font-size: 14px;">
              <thead style="background-color: #0b1f33; color: #ffffff;">
                  <tr>
                      <th class="py-2 ps-3">Oyuncu Adı</th>
                      <th class="py-2">Takım</th>
                      <th class="py-2 text-center" style="background-color: #12304e;">Gol</th>
                      <th class="py-2 text-center">Asist</th>
                      <th class="py-2 text-center">xG</th>
                      <th class="py-2 text-center">G-xG</th>
                      ${isAdmin ? "<th class='py-2 text-end pe-3'>İşlemler</th>" : ""}
                  </tr>
              </thead>
              <tbody>
                  ${players
                    .map((p) => {
                      const playerXG = parseFloat(p.xG) || 0;
                      const diff = (p.goals - playerXG).toFixed(2);
                      let diffClass = "text-muted";
                      let diffPrefix = "";
                      if (diff > 0) {
                        diffClass = "text-success fw-bold";
                        diffPrefix = "+";
                      } else if (diff < 0) {
                        diffClass = "text-danger fw-bold";
                      }

                      return `
                      <tr>
                          <td class="fw-bold ps-3 py-2">${p.name}</td>
                          <td class="text-secondary">${p.team}</td>
                          <td class="text-center fw-bold" style="background-color: #f8f9fa;">${p.goals}</td>
                          <td class="text-center">${p.assists}</td>
                          <td class="text-center text-primary fw-semibold">${playerXG.toFixed(2)}</td>
                          <td class="text-center ${diffClass}">${diffPrefix}${diff}</td>
                          ${
                            isAdmin
                              ? `
                              <td class="text-end pe-2">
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
  document.getElementById("player-list-container").innerHTML = html;
}

function editPlayer(id) {
  const player = allPlayers.find((p) => p._id === id);
  if (!player) return;
  document.getElementById("p-name").value = player.name;
  document.getElementById("p-team").value = player.team;
  document.getElementById("p-goals").value = player.goals;
  document.getElementById("p-assists").value = player.assists;
  document.getElementById("p-xg").value = player.xG || "";
  editingPlayerId = id;
  const btn = document.querySelector("#admin-actions button");
  btn.textContent = "Değişiklikleri Kaydet";
  btn.className = "btn btn-warning btn-sm w-100 fw-bold";
}

async function addPlayer() {
  const name = document.getElementById("p-name").value.trim();
  const team = document.getElementById("p-team").value.trim();
  const goals = document.getElementById("p-goals").value;
  const assists = document.getElementById("p-assists").value;
  const xG = document.getElementById("p-xg").value;

  if (!name || !team || goals === "" || assists === "")
    return alert("Lütfen tüm alanları eksiksiz doldur!");

  const playerData = { name, team, goals, assists, xG };
  let res;
  const headers = {
    "Content-Type": "application/json",
    Authorization: "Bearer " + localStorage.getItem("token"),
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
    document.getElementById("p-goals").value = "";
    document.getElementById("p-assists").value = "";
    document.getElementById("p-xg").value = "";
    editingPlayerId = null;
    const btn = document.querySelector("#admin-actions button");
    btn.textContent = "Ekle";
    btn.className = "btn btn-success btn-sm w-100";
    fetchPlayers();
  }
}

async function deletePlayer(id) {
  if (!confirm("Bu oyuncuyu silmek istediğine emin misin?")) return;
  const res = await fetch(`/api/players/${id}`, {
    method: "DELETE",
    headers: { Authorization: "Bearer " + localStorage.getItem("token") },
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

function logout() {
  localStorage.removeItem("token");
  localStorage.removeItem("role");
  location.reload();
}
