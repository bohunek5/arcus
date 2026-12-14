// Yacht Club Arcus — Progressive CMS Hydration
// Public pages render complete static HTML immediately; this module syncs
// any live updates saved via /admin.html into data/club-data.json.

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function hydrateBulletin(data) {
  const box = document.querySelector("[data-cms-bulletin]");
  if (!box || !data.bulletin) return;
  const b = data.bulletin;
  box.hidden = !b.visible;
  if (!b.visible) return;
  const badge = box.querySelector("[data-cms-bulletin-badge]");
  const title = box.querySelector("[data-cms-bulletin-title]");
  const text = box.querySelector("[data-cms-bulletin-text]");
  const link = box.querySelector("[data-cms-bulletin-link]");
  if (badge) badge.textContent = b.badge || "";
  if (title) title.textContent = b.title || "";
  if (text) text.textContent = b.text || "";
  if (link && b.linkText) {
    link.textContent = b.linkText;
    if (b.linkHref) link.setAttribute("href", b.linkHref);
  }
}

function hydrateNews(data) {
  if (!Array.isArray(data.news) || !data.news.length) return;

  const homeGrid = document.querySelector("[data-cms-home-news]");
  if (homeGrid) {
    const featured = data.news.filter((n) => n.featured).slice(0, 3);
    const list = featured.length ? featured : data.news.slice(0, 3);
    homeGrid.innerHTML = list
      .map(
        (n) => `
      <div class="card-slot">
        <article class="cq-card">
          <div class="cq-card-media">
            <img src="${esc(n.image)}" width="1200" height="900" loading="lazy" decoding="async" alt="${esc(n.imageAlt || n.title)}">
          </div>
          <div class="cq-card-body">
            <span class="eyebrow">${esc(n.date)} · ${esc(n.category)}</span>
            <h3>${esc(n.title)}</h3>
            <p>${esc(n.excerpt)}</p>
            <div style="margin-block-start: auto; padding-block-start: 0.65rem;">
              <a class="text-link" href="aktualnosci.html#${esc(n.id)}">Czytaj więcej →</a>
            </div>
          </div>
        </article>
      </div>`
      )
      .join("");
  }

  const fullGrid = document.querySelector("[data-cms-all-news]");
  if (fullGrid) {
    fullGrid.innerHTML = data.news
      .map(
        (n) => `
      <div class="card-slot" id="${esc(n.id)}">
        <article class="cq-card">
          <div class="cq-card-media">
            <img src="${esc(n.image)}" width="1200" height="900" loading="lazy" decoding="async" alt="${esc(n.imageAlt || n.title)}">
          </div>
          <div class="cq-card-body">
            <span class="eyebrow">${esc(n.date)} · ${esc(n.category)}</span>
            <h3>${esc(n.title)}</h3>
            <p>${esc(n.excerpt)}</p>
          </div>
        </article>
      </div>`
      )
      .join("");
  }
}

function hydrateRegattas(data) {
  const list = document.querySelector("[data-cms-regattas]");
  if (!list || !Array.isArray(data.regattas) || !data.regattas.length) return;
  list.innerHTML = data.regattas
    .map(
      (r) => `
    <article class="regatta-row${r.flagship ? " regatta-row--flagship" : ""}">
      <span class="regatta-date">${esc(r.date)}</span>
      <div class="regatta-title">
        <h3>${esc(r.title)}</h3>
        <p>${esc(r.description)}</p>
      </div>
      <span class="regatta-badge"${r.flagship ? ' style="background: var(--brass-soft); color: var(--brass);"' : ""}>${esc(r.badge)}</span>
    </article>`
    )
    .join("");
}

function hydrateHarborFees(data) {
  const tbody = document.querySelector("[data-cms-harbor-fees]");
  if (!tbody || !Array.isArray(data.harborFees) || !data.harborFees.length) return;
  tbody.innerHTML = data.harborFees
    .map(
      (f) => `
    <tr>
      <td><strong>${esc(f.service)}</strong></td>
      <td>${esc(f.scope)}</td>
      <td class="num">${esc(f.price)}</td>
    </tr>`
    )
    .join("");
}

function hydrateAuthorities(data) {
  if (!data.authorities) return;
  const fillList = (selector, arr) => {
    const ul = document.querySelector(selector);
    if (!ul || !Array.isArray(arr)) return;
    ul.innerHTML = arr.map((item) => `<li><span><strong>${esc(item.role)}:</strong> ${esc(item.name)}</span></li>`).join("");
  };
  fillList("[data-cms-board]", data.authorities.board);
  fillList("[data-cms-audit]", data.authorities.auditCommittee);
  fillList("[data-cms-court]", data.authorities.peerCourt);
}

function hydrateContact(data) {
  if (!data.contact) return;
  const c = data.contact;
  const map = {
    "[data-cms-manager-phone]": c.managerPhone,
    "[data-cms-camps-phone]": c.campsPhone,
    "[data-cms-email-primary]": c.emailPrimary,
    "[data-cms-krs]": c.krs,
    "[data-cms-bank-bs]": c.bankBS,
    "[data-cms-bank-alior]": c.bankAlior,
  };
  for (const [sel, val] of Object.entries(map)) {
    if (!val) continue;
    document.querySelectorAll(sel).forEach((el) => {
      el.textContent = val;
    });
  }
}

const LOCAL_OVERRIDE_KEY = "ycarcus_club_data_override";

async function runHydration() {
  let data = null;
  try {
    const rawOverride = localStorage.getItem(LOCAL_OVERRIDE_KEY);
    if (rawOverride) {
      const parsed = JSON.parse(rawOverride);
      if (parsed && typeof parsed === "object" && Array.isArray(parsed.news)) {
        data = parsed;
      }
    }
  } catch {
    // Ignore invalid localStorage override
  }

  if (!data) {
    try {
      const res = await fetch("data/club-data.json", { cache: "no-store" });
      if (!res.ok) return;
      data = await res.json();
    } catch {
      // Graceful static fallback already present in HTML
      return;
    }
  }

  try {
    hydrateBulletin(data);
    hydrateNews(data);
    hydrateRegattas(data);
    hydrateHarborFees(data);
    hydrateAuthorities(data);
    hydrateContact(data);
  } catch {
    // Graceful static fallback already present in HTML
  }
}

runHydration();
