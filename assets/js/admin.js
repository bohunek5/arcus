// Yacht Club Arcus — Admin Panel Client (ES Module)
// Dual-mode:
//  1) Full Node CMS mode when server.mjs is available (./api/session, ./api/login, ./api/data, ./api/upload)
//  2) Static GitHub Pages preview mode (salted SHA-256 verification + localStorage live preview + JSON export)

const SALT = "ycarcus-preview-2026-v1::";
const EXPECTED_HASH = "d50021d24a9a3b6c0d83e0f00c55664e5bd9d56d1a6259d56879f116cea0fc7c";
const GATE_TOKEN_KEY = "ycarcus_gate_v1_token";
const STATIC_ADMIN_KEY = "ycarcus_admin_static_auth";
const LOCAL_OVERRIDE_KEY = "ycarcus_club_data_override";

const loginView = document.getElementById("admin-login-view");
const appView = document.getElementById("admin-app-view");
const logoutBtn = document.getElementById("admin-logout-btn");
const loginForm = document.getElementById("admin-login-form");
const loginErr = document.getElementById("login-error");
const toastEl = document.getElementById("admin-toast");
const modeNoteEl = document.getElementById("admin-mode-note");
const lastSavedEl = document.getElementById("admin-last-saved");
const resetLocalBtn = document.getElementById("admin-reset-local");
const exportJsonBtn = document.getElementById("admin-export-json");

let clubData = null;
let staticMode = false;

function showToast(msg, isError = false) {
  toastEl.hidden = false;
  toastEl.textContent = msg;
  toastEl.style.background = isError ? "var(--danger-soft)" : "var(--ok-soft)";
  toastEl.style.color = isError ? "var(--danger)" : "var(--ok)";
  toastEl.style.borderColor = isError ? "var(--danger)" : "var(--ok)";
  toastEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function escAttr(v) {
  return String(v ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

function sha256Fallback(ascii) {
  const rightRotate = (v, a) => (v >>> a) | (v << (32 - a));
  const maxWord = Math.pow(2, 32);
  let result = "";
  const words = [];
  const bytes = new TextEncoder().encode(ascii);
  const asciiBitLength = bytes.length * 8;
  const hash = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const k = [
    0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
    0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
    0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
    0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
    0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
    0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
    0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
    0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
  ];
  for (let i = 0; i < bytes.length; i++) words[i >> 2] |= bytes[i] << ((3 - i) % 4) * 8;
  words[bytes.length >> 2] |= 0x80 << ((3 - bytes.length) % 4) * 8;
  words[(((bytes.length + 8) >> 6) << 4) + 15] = asciiBitLength;
  for (let j = 0; j < words.length;) {
    const w = words.slice(j, (j += 16));
    const oldHash = hash.slice(0);
    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15], w2 = w[i - 2];
      const a = hash[0], e = hash[4];
      const t1 =
        hash[7] +
        (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & hash[5]) ^ (~e & hash[6])) +
        k[i] +
        (w[i] =
          i < 16
            ? w[i]
            : (w[i - 16] +
                (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                w[i - 7] +
                (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
              0);
      const t2 = (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
      hash.unshift((t1 + t2) | 0);
      hash[4] = (hash[4] + t1) | 0;
      hash.pop();
    }
    for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
  }
  for (let i = 0; i < 8; i++) result += ((hash[i] + maxWord) % maxWord).toString(16).padStart(8, "0");
  return result;
}

async function digestHex(str) {
  if (window.crypto && crypto.subtle) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  return sha256Fallback(str);
}

function updateStaticButtons() {
  if (!resetLocalBtn) return;
  resetLocalBtn.hidden = !(staticMode && Boolean(localStorage.getItem(LOCAL_OVERRIDE_KEY)));
}

function renderNewsEditor() {
  const wrap = document.getElementById("admin-news-list");
  wrap.innerHTML = "";
  clubData.news.forEach((item, idx) => {
    const card = document.createElement("div");
    card.className = "admin-item-card";
    card.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:0.75rem; flex-wrap:wrap;">
        <strong>Wpis #${idx + 1}: ${escAttr(item.title || "Nowy wpis")}</strong>
        <div style="display:flex; gap:0.75rem; align-items:center;">
          <label style="display:flex; align-items:center; gap:0.4rem; font-size:0.9rem; font-weight:600;">
            <input type="checkbox" data-news-featured="${idx}" ${item.featured ? "checked" : ""} style="inline-size:1.15rem; block-size:1.15rem;">
            Na stronie głównej
          </label>
          <button class="copy-btn" type="button" data-news-delete="${idx}" style="border-color:var(--danger); color:var(--danger);">Usuń</button>
        </div>
      </div>
      <div class="form-row">
        <div class="field"><label>Data</label><input type="text" data-news-field="date" data-idx="${idx}" value="${escAttr(item.date)}"></div>
        <div class="field"><label>Kategoria</label><input type="text" data-news-field="category" data-idx="${idx}" value="${escAttr(item.category)}"></div>
      </div>
      <div class="field"><label>Tytuł</label><input type="text" data-news-field="title" data-idx="${idx}" value="${escAttr(item.title)}"></div>
      <div class="field"><label>Treść / skrót</label><textarea data-news-field="excerpt" data-idx="${idx}">${escAttr(item.excerpt)}</textarea></div>
      <div class="field"><label>Ścieżka zdjęcia (np. assets/img/marina-sunset.webp)</label><input type="text" data-news-field="image" data-idx="${idx}" value="${escAttr(item.image)}"></div>
    `;
    wrap.appendChild(card);
  });
}

function renderRegattasEditor() {
  const wrap = document.getElementById("admin-regattas-list");
  wrap.innerHTML = "";
  clubData.regattas.forEach((item, idx) => {
    const card = document.createElement("div");
    card.className = "admin-item-card";
    card.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:0.75rem;">
        <strong>Regaty #${idx + 1}</strong>
        <button class="copy-btn" type="button" data-regatta-delete="${idx}" style="border-color:var(--danger); color:var(--danger);">Usuń</button>
      </div>
      <div class="form-row">
        <div class="field"><label>Termin</label><input type="text" data-reg-field="date" data-idx="${idx}" value="${escAttr(item.date)}"></div>
        <div class="field"><label>Etykieta</label><input type="text" data-reg-field="badge" data-idx="${idx}" value="${escAttr(item.badge)}"></div>
      </div>
      <div class="field"><label>Nazwa regat</label><input type="text" data-reg-field="title" data-idx="${idx}" value="${escAttr(item.title)}"></div>
      <div class="field"><label>Krótki opis</label><input type="text" data-reg-field="description" data-idx="${idx}" value="${escAttr(item.description)}"></div>
    `;
    wrap.appendChild(card);
  });
}

function renderHarborEditor() {
  const wrap = document.getElementById("admin-harbor-list");
  wrap.innerHTML = "";
  clubData.harborFees.forEach((item, idx) => {
    const card = document.createElement("div");
    card.className = "admin-item-card";
    card.innerHTML = `
      <div class="form-row">
        <div class="field"><label>Usługa portowa</label><input type="text" data-harbor-field="service" data-idx="${idx}" value="${escAttr(item.service)}"></div>
        <div class="field"><label>Cena</label><input type="text" data-harbor-field="price" data-idx="${idx}" value="${escAttr(item.price)}"></div>
      </div>
      <div class="field"><label>Zakres / uwagi</label><input type="text" data-harbor-field="scope" data-idx="${idx}" value="${escAttr(item.scope)}"></div>
    `;
    wrap.appendChild(card);
  });
}

function renderClubEditor() {
  const c = clubData.contact;
  document.getElementById("c-phone").value = c.managerPhone || "";
  document.getElementById("c-camps-phone").value = c.campsPhone || "";
  document.getElementById("c-email").value = c.emailPrimary || "";
  document.getElementById("c-krs").value = c.krs || "";
  document.getElementById("c-bank-bs").value = c.bankBS || "";
  document.getElementById("c-bank-alior").value = c.bankAlior || "";

  const boardWrap = document.getElementById("admin-board-list");
  boardWrap.innerHTML = "";
  clubData.authorities.board.forEach((m, idx) => {
    const row = document.createElement("div");
    row.className = "form-row";
    row.innerHTML = `
      <div class="field"><label>Funkcja</label><input type="text" data-board-field="role" data-idx="${idx}" value="${escAttr(m.role)}"></div>
      <div class="field"><label>Imię i nazwisko</label><input type="text" data-board-field="name" data-idx="${idx}" value="${escAttr(m.name)}"></div>
    `;
    boardWrap.appendChild(row);
  });
}

function populateForm() {
  document.getElementById("f-bulletin-visible").checked = Boolean(clubData.bulletin?.visible);
  document.getElementById("f-bulletin-badge").value = clubData.bulletin?.badge || "";
  document.getElementById("f-bulletin-title").value = clubData.bulletin?.title || "";
  document.getElementById("f-bulletin-text").value = clubData.bulletin?.text || "";
  lastSavedEl.textContent = `Ostatnia aktualizacja danych: ${clubData.updatedAt || "dziś"}`;

  renderNewsEditor();
  renderRegattasEditor();
  renderHarborEditor();
  renderClubEditor();
  updateStaticButtons();
}

function collectEdits() {
  clubData.bulletin.visible = document.getElementById("f-bulletin-visible").checked;
  clubData.bulletin.badge = document.getElementById("f-bulletin-badge").value.trim();
  clubData.bulletin.title = document.getElementById("f-bulletin-title").value.trim();
  clubData.bulletin.text = document.getElementById("f-bulletin-text").value.trim();

  document.querySelectorAll("[data-news-field]").forEach((el) => {
    const idx = Number(el.dataset.idx);
    if (clubData.news[idx]) clubData.news[idx][el.dataset.newsField] = el.value.trim();
  });
  document.querySelectorAll("[data-news-featured]").forEach((el) => {
    const idx = Number(el.dataset.newsFeatured);
    if (clubData.news[idx]) clubData.news[idx].featured = el.checked;
  });

  document.querySelectorAll("[data-reg-field]").forEach((el) => {
    const idx = Number(el.dataset.idx);
    if (clubData.regattas[idx]) clubData.regattas[idx][el.dataset.regField] = el.value.trim();
  });

  document.querySelectorAll("[data-harbor-field]").forEach((el) => {
    const idx = Number(el.dataset.idx);
    if (clubData.harborFees[idx]) clubData.harborFees[idx][el.dataset.harborField] = el.value.trim();
  });

  clubData.contact.managerPhone = document.getElementById("c-phone").value.trim();
  clubData.contact.campsPhone = document.getElementById("c-camps-phone").value.trim();
  clubData.contact.emailPrimary = document.getElementById("c-email").value.trim();
  clubData.contact.krs = document.getElementById("c-krs").value.trim();
  clubData.contact.bankBS = document.getElementById("c-bank-bs").value.trim();
  clubData.contact.bankAlior = document.getElementById("c-bank-alior").value.trim();

  document.querySelectorAll("[data-board-field]").forEach((el) => {
    const idx = Number(el.dataset.idx);
    if (clubData.authorities.board[idx]) clubData.authorities.board[idx][el.dataset.boardField] = el.value.trim();
  });
}

async function saveAll() {
  collectEdits();
  if (staticMode) {
    try {
      const stamp = new Date().toISOString().slice(0, 16).replace("T", " ");
      clubData.updatedAt = stamp;
      localStorage.setItem(LOCAL_OVERRIDE_KEY, JSON.stringify(clubData));
      lastSavedEl.textContent = `Zapisano w podglądzie przeglądarki (${stamp})`;
      updateStaticButtons();
      showToast("Zmiany zapisane w podglądzie przeglądarki — otwórz podstrony, aby zobaczyć je od razu. Możesz też pobrać gotowy plik club-data.json.");
    } catch (err) {
      showToast(`Nie udało się zapisać zmian w pamięci przeglądarki: ${err.message}`, true);
    }
    return;
  }

  try {
    const res = await fetch("./api/data", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(clubData),
    });
    const out = await res.json();
    if (!res.ok) throw new Error(out.error || "Błąd zapisu");
    localStorage.removeItem(LOCAL_OVERRIDE_KEY);
    clubData.updatedAt = out.updatedAt;
    lastSavedEl.textContent = `Zapisano pomyślnie (${out.updatedAt})`;
    showToast("Zmiany zostały zapisane i są już widoczne na stronie Y.C. Arcus.");
  } catch (err) {
    showToast(`Nie udało się zapisać zmian: ${err.message}`, true);
  }
}

async function loadClubData() {
  if (staticMode) {
    try {
      const saved = localStorage.getItem(LOCAL_OVERRIDE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === "object" && Array.isArray(parsed.news)) {
          return parsed;
        }
      }
    } catch {}
    const res = await fetch("data/club-data.json", { cache: "no-store" });
    return res.json();
  }
  const res = await fetch("./api/data", { cache: "no-store" });
  return res.json();
}

async function enterDashboard(user) {
  document.getElementById("admin-user-name").textContent = user || "admin";
  loginView.hidden = true;
  appView.hidden = false;
  logoutBtn.hidden = false;
  if (modeNoteEl) {
    if (staticMode) {
      modeNoteEl.hidden = false;
      modeNoteEl.textContent =
        "Tryb podglądu GitHub Pages: zapisane zmiany działają natychmiast w tej przeglądarce na wszystkich podstronach, a przycisk „Pobierz JSON” pozwala wyeksportować gotowy plik data/club-data.json na serwer docelowy.";
    } else {
      modeNoteEl.hidden = true;
    }
  }
  clubData = await loadClubData();
  populateForm();
}

// Tabs
document.querySelectorAll("[data-tab]").forEach((tab) => {
  tab.addEventListener("click", () => {
    const target = tab.dataset.tab;
    document.querySelectorAll("[data-tab]").forEach((t) => t.setAttribute("aria-selected", String(t === tab)));
    document.querySelectorAll("[data-panel]").forEach((p) => {
      p.hidden = p.dataset.panel !== target;
    });
  });
});

// Add / Delete items
document.getElementById("btn-add-news")?.addEventListener("click", () => {
  collectEdits();
  clubData.news.unshift({
    id: `wpis-${Date.now()}`,
    date: new Date().toLocaleDateString("pl-PL"),
    category: "Aktualności klubu",
    title: "Nowy komunikat Y.C. Arcus",
    excerpt: "Wpisz treść ogłoszenia lub relacji z wydarzenia klubowego.",
    image: "assets/img/marina-sunset.webp",
    imageAlt: "Marina Yacht Club Arcus w Rajgrodzie",
    featured: true,
  });
  renderNewsEditor();
});

document.getElementById("btn-add-regatta")?.addEventListener("click", () => {
  collectEdits();
  clubData.regattas.push({
    date: "Termin regat",
    title: "Nowe regaty klubowe",
    description: "Opis trasy i programu spotkania żeglarskiego.",
    badge: "Cykl klubowy",
    flagship: false,
  });
  renderRegattasEditor();
});

document.addEventListener("click", (e) => {
  const delNews = e.target.closest("[data-news-delete]");
  if (delNews) {
    collectEdits();
    clubData.news.splice(Number(delNews.dataset.newsDelete), 1);
    renderNewsEditor();
    return;
  }
  const delReg = e.target.closest("[data-regatta-delete]");
  if (delReg) {
    collectEdits();
    clubData.regattas.splice(Number(delReg.dataset.regattaDelete), 1);
    renderRegattasEditor();
  }
});

document.getElementById("admin-save-top")?.addEventListener("click", saveAll);
document.getElementById("admin-save-bottom")?.addEventListener("click", saveAll);

// Export club-data.json
exportJsonBtn?.addEventListener("click", () => {
  if (!clubData) return;
  collectEdits();
  const blob = new Blob([JSON.stringify(clubData, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "club-data.json";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast("Pobrano plik club-data.json — gotowy do wgrania do folderu data/ na serwerze.");
});

// Reset static browser override
resetLocalBtn?.addEventListener("click", async () => {
  localStorage.removeItem(LOCAL_OVERRIDE_KEY);
  clubData = await loadClubData();
  populateForm();
  showToast("Przywrócono domyślne dane klubowe z pliku data/club-data.json.");
});

// Client-side WebP compression helper for static preview mode
function fileToCompactWebpDataUrl(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const maxW = 1200;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const out = canvas.toDataURL("image/webp", 0.82);
        URL.revokeObjectURL(objectUrl);
        resolve(out);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Nie udało się odczytać obrazu."));
    };
    img.src = objectUrl;
  });
}

// Image Upload
document.getElementById("btn-upload")?.addEventListener("click", async () => {
  const fileInput = document.getElementById("upload-file");
  const resultBox = document.getElementById("upload-result");
  const file = fileInput?.files?.[0];
  if (!file) {
    resultBox.hidden = false;
    resultBox.textContent = "Wybierz najpierw plik zdjęcia.";
    return;
  }

  if (staticMode) {
    try {
      const webpUrl = await fileToCompactWebpDataUrl(file);
      resultBox.hidden = false;
      resultBox.innerHTML = `Zdjęcie przygotowane w formacie WebP do lokalnego podglądu (${Math.round(webpUrl.length / 1024)} KB). Możesz wkleić poniższy ciąg w pole „Ścieżka zdjęcia” w aktualnościach:<br><textarea readonly rows="3" style="inline-size:100%; margin-block-start:0.5rem; font-family:var(--font-mono); font-size:0.78rem;">${escAttr(webpUrl)}</textarea>`;
    } catch (err) {
      resultBox.hidden = false;
      resultBox.textContent = `Błąd przetwarzania zdjęcia: ${err.message}`;
    }
    return;
  }

  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const res = await fetch("./api/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: file.name, dataUrl: reader.result }),
      });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error || "Błąd wgrywania");
      resultBox.hidden = false;
      resultBox.innerHTML = `Zdjęcie wgrane pomyślnie! Ścieżka do użycia w aktualnościach: <code class="mono">${escAttr(out.path)}</code>`;
    } catch (err) {
      resultBox.hidden = false;
      resultBox.textContent = `Błąd: ${err.message}`;
    }
  };
  reader.readAsDataURL(file);
});

// Login & Logout
loginForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  loginErr.style.display = "none";
  const username = document.getElementById("login-user").value.trim();
  const password = document.getElementById("login-pass").value;

  if (staticMode) {
    const hash = await digestHex(SALT + username.toLowerCase() + "::" + password.trim());
    if (hash !== EXPECTED_HASH) {
      loginErr.textContent = "Nieprawidłowy login lub hasło.";
      loginErr.style.display = "block";
      return;
    }
    sessionStorage.setItem(STATIC_ADMIN_KEY, EXPECTED_HASH);
    document.getElementById("login-pass").value = "";
    await enterDashboard(username.toLowerCase());
    return;
  }

  try {
    const res = await fetch("./api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    const out = await res.json();
    if (!res.ok) {
      loginErr.textContent = out.error || "Nieprawidłowy login lub hasło.";
      loginErr.style.display = "block";
      return;
    }
    document.getElementById("login-pass").value = "";
    await enterDashboard(out.user);
  } catch {
    loginErr.textContent = "Brak połączenia z serwerem panelu.";
    loginErr.style.display = "block";
  }
});

logoutBtn?.addEventListener("click", async () => {
  if (staticMode) {
    sessionStorage.removeItem(STATIC_ADMIN_KEY);
    sessionStorage.setItem("ycarcus_admin_logged_out", "1");
    appView.hidden = true;
    logoutBtn.hidden = true;
    loginView.hidden = false;
    return;
  }
  await fetch("./api/logout", { method: "POST" });
  appView.hidden = true;
  logoutBtn.hidden = true;
  loginView.hidden = false;
});

// Auto-enter dashboard in static mode if preview gate unlocks while on admin.html
window.addEventListener("arcus:gate-unlocked", async (ev) => {
  if (staticMode && appView.hidden) {
    sessionStorage.setItem(STATIC_ADMIN_KEY, EXPECTED_HASH);
    sessionStorage.removeItem("ycarcus_admin_logged_out");
    await enterDashboard(ev.detail?.user || "admin");
  }
});

// Detect server mode vs static GitHub Pages mode on load
(async () => {
  const isKnownStaticHost = location.hostname.endsWith(".github.io") || location.protocol === "file:";
  if (!isKnownStaticHost) {
    try {
      const res = await fetch("./api/session", { cache: "no-store" });
      const ct = res.headers.get("content-type") || "";
      if (res.ok && ct.includes("application/json")) {
        staticMode = false;
        const out = await res.json();
        if (out.authenticated) await enterDashboard(out.user);
        return;
      }
    } catch {
      // Fall through to static preview mode
    }
  }

  staticMode = true;
  const loggedOutManually = sessionStorage.getItem("ycarcus_admin_logged_out") === "1";
  const hasStaticAuth =
    sessionStorage.getItem(STATIC_ADMIN_KEY) === EXPECTED_HASH ||
    (!loggedOutManually && sessionStorage.getItem(GATE_TOKEN_KEY) === EXPECTED_HASH);
  if (hasStaticAuth) {
    sessionStorage.setItem(STATIC_ADMIN_KEY, EXPECTED_HASH);
    await enterDashboard("admin");
  }
})();
