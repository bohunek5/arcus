// Yacht Club Arcus — Modern Web Guidance interactive engine (ES module)
// Features: Responsive single-tree popover navbar + anchor fallback,
// declarative invoker polyfill detection, native dialog top-layer exit fallback,
// accessible scroll-snap carousel, WCAG readability modal, copy-to-clipboard,
// and :user-invalid + aria-invalid/aria-describedby form validation sync.

// 1. Conditional feature-detected polyfills (MWG mandate: never unconditional)
if (!Object.hasOwn(HTMLElement.prototype, "popover")) {
  import("https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js").catch(() => {});
}

if (!("commandForElement" in HTMLButtonElement.prototype)) {
  import("https://esm.run/invokers-polyfill").catch(() => {});
}

// 2. Responsive Single-Tree Navigation (MWG navbar guide)
function initNavbar() {
  const header = document.querySelector(".site-header");
  const inner = header?.querySelector(".header-inner");
  const menu = document.getElementById("site-menu");
  if (!header || !inner || !menu) return;

  const dropdowns = [...menu.querySelectorAll(".nav-dropdown")].map((li) => ({
    li,
    trigger: li.querySelector(".dropdown-trigger"),
    list: li.querySelector(".dropdown-list"),
    hoverPreview: false,
  }));

  let lastWidth = 0;

  function positionDropdownFallback(trigger, list) {
    if (CSS.supports("position-area", "block-end")) return;
    const tRect = trigger.getBoundingClientRect();
    const lRect = list.getBoundingClientRect();
    let top = tRect.bottom + 8;
    if (top + lRect.height > window.innerHeight - 12) {
      top = Math.max(12, tRect.top - lRect.height - 8);
    }
    const left = Math.max(12, Math.min(tRect.left, window.innerWidth - lRect.width - 12));
    list.style.top = `${top}px`;
    list.style.left = `${left}px`;
  }

  function syncLayout(force = false) {
    const currentWidth = header.clientWidth;
    const currentlyWide = header.classList.contains("is-wide");
    if (!force && !currentlyWide && currentWidth <= lastWidth) {
      lastWidth = currentWidth;
      return;
    }
    lastWidth = currentWidth;

    const wasMenuOpen = !currentlyWide && menu.matches(":popover-open");

    header.classList.add("is-measuring");
    header.classList.add("is-wide");
    menu.removeAttribute("popover");

    for (const d of dropdowns) {
      d.list.hidden = true;
      d.list.removeAttribute("popover");
    }

    const fitsInline = inner.scrollWidth <= inner.clientWidth;

    if (fitsInline) {
      for (const d of dropdowns) {
        d.list.setAttribute("popover", "auto");
        d.list.hidden = false;
        d.trigger.setAttribute("aria-expanded", "false");
      }
    } else {
      header.classList.remove("is-wide");
      menu.setAttribute("popover", "auto");
      for (const d of dropdowns) {
        d.list.removeAttribute("popover");
        d.list.hidden = true;
        d.trigger.setAttribute("aria-expanded", "false");
      }
      if (wasMenuOpen) {
        try {
          menu.showPopover();
        } catch {}
      }
    }

    requestAnimationFrame(() => header.classList.remove("is-measuring"));
  }

  // Dropdown interactions: popover in wide mode, inline disclosure in narrow mode
  for (const d of dropdowns) {
    d.list.addEventListener("toggle", (event) => {
      const open = event.newState === "open";
      d.trigger.setAttribute("aria-expanded", String(open));
      if (open && header.classList.contains("is-wide")) {
        positionDropdownFallback(d.trigger, d.list);
      }
      if (!open) d.hoverPreview = false;
    });

    d.trigger.addEventListener("click", (event) => {
      if (header.classList.contains("is-wide")) {
        if (d.hoverPreview && d.list.matches(":popover-open")) {
          // Clicking while hover-previewed pins it open instead of immediately toggling shut
          d.hoverPreview = false;
          event.preventDefault();
        }
        return;
      }
      // Narrow inline disclosure
      event.preventDefault();
      const willOpen = d.list.hidden;
      d.list.hidden = !willOpen;
      d.trigger.setAttribute("aria-expanded", String(willOpen));
    });

    d.li.addEventListener("pointerenter", (event) => {
      if (!header.classList.contains("is-wide")) return;
      if (event.pointerType === "touch" || !window.matchMedia("(hover: hover)").matches) return;
      if (!d.list.matches(":popover-open")) {
        d.hoverPreview = true;
        try {
          d.list.showPopover({ source: d.trigger });
        } catch {
          try {
            d.list.showPopover();
          } catch {}
        }
      }
    });

    d.li.addEventListener("pointerleave", () => {
      if (!header.classList.contains("is-wide")) return;
      if (d.hoverPreview && d.list.matches(":popover-open")) {
        d.hoverPreview = false;
        try {
          d.list.hidePopover();
        } catch {}
      }
    });

    d.li.addEventListener("focusout", (event) => {
      if (!header.classList.contains("is-wide")) return;
      if (event.relatedTarget && !d.li.contains(event.relatedTarget) && d.list.matches(":popover-open")) {
        d.hoverPreview = false;
        try {
          d.list.hidePopover();
        } catch {}
      }
    });
  }

  const ro = new ResizeObserver(() => syncLayout(false));
  ro.observe(header);
  ro.observe(menu);
  syncLayout(true);

  if (document.fonts?.ready) {
    document.fonts.ready.then(() => syncLayout(true));
  }

  // Fallback for shrinking/elevating header when scroll-driven animations unsupported
  if (!CSS.supports("(animation-timeline: scroll()) and (animation-range: 0% 100%)")) {
    const onScroll = () => header.classList.toggle("is-scrolled", window.scrollY > 24);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }
}

// 3. Top-Layer Dialog Exit & Light-Dismiss Fallbacks (MWG dialog guides)
let supportsDisplayTransition;
function canTransitionDisplay() {
  if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
  if (!window.CSS?.supports?.("transition-behavior", "allow-discrete") || !document.body) {
    return false;
  }
  const probe = document.createElement("div");
  probe.style.cssText = "transition: display 1s allow-discrete !important; display: block;";
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = "none";
  supportsDisplayTransition = getComputedStyle(probe).display === "block";
  probe.remove();
  return supportsDisplayTransition;
}

function supportsTopLayerExit() {
  return Boolean(window.CSS?.supports?.("overlay", "auto") && canTransitionDisplay());
}

async function closeDialogSmoothly(dialog) {
  if (!dialog.open) return;
  if (!supportsTopLayerExit()) {
    dialog.setAttribute("data-closing", "");
    const animations = dialog.getAnimations({ subtree: true });
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise((r) => setTimeout(r, 400)),
      ]);
    }
    if (!dialog.hasAttribute("data-closing")) return;
    dialog.removeAttribute("data-closing");
  }
  dialog.close();
}

function initDialogs() {
  const dialogs = document.querySelectorAll("dialog");
  const hasClosedBy = "closedBy" in HTMLDialogElement.prototype;

  for (const dialog of dialogs) {
    // Route Escape through smooth exit fallback when needed
    dialog.addEventListener("cancel", (event) => {
      if (!supportsTopLayerExit() && event.cancelable) {
        event.preventDefault();
        closeDialogSmoothly(dialog);
      }
    });

    // Fallback light-dismiss for closedby="any" where unsupported (Safari)
    if (!hasClosedBy && dialog.getAttribute("closedby") === "any") {
      let pressedOutside = false;
      const isOutside = (e) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      dialog.addEventListener("pointerdown", (e) => {
        pressedOutside = isOutside(e);
      });
      dialog.addEventListener("pointerup", (e) => {
        if (pressedOutside && isOutside(e)) closeDialogSmoothly(dialog);
      });
    }
  }

  // Fallback click wiring if invokers-polyfill hasn't attached yet
  if (!("commandForElement" in HTMLButtonElement.prototype)) {
    document.addEventListener("click", (event) => {
      const btn = event.target.closest("button[commandfor][command]");
      if (!btn) return;
      const target = document.getElementById(btn.getAttribute("commandfor"));
      if (!target || target.tagName !== "DIALOG") return;
      const cmd = btn.getAttribute("command");
      if (cmd === "show-modal" && !target.open) target.showModal();
      if (cmd === "close" && target.open) closeDialogSmoothly(target);
    });
  }
}

// 4. Accessibility & Readability Preferences (#a11y-dialog)
function initA11yPreferences() {
  const STORAGE_KEY = "ycarcus_a11y_prefs";
  const root = document.documentElement;
  const dialog = document.getElementById("a11y-dialog");

  const defaultPrefs = { font: "normal", contrast: "normal", motion: "normal" };
  let prefs = { ...defaultPrefs };

  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (saved && typeof saved === "object") prefs = { ...defaultPrefs, ...saved };
  } catch {}

  function apply() {
    root.dataset.font = prefs.font;
    root.dataset.contrast = prefs.contrast;
    root.dataset.motion = prefs.motion;

    // Sync instant one-click top-bar buttons
    for (const btn of document.querySelectorAll("[data-quick-a11y]")) {
      const key = btn.dataset.quickA11y;
      const active = prefs[key] !== "normal";
      btn.setAttribute("aria-pressed", String(active));
    }

    if (!dialog) return;

    for (const btn of dialog.querySelectorAll("[data-a11y-toggle]")) {
      const key = btn.dataset.a11yToggle;
      const active = prefs[key] !== "normal";
      btn.setAttribute("aria-pressed", String(active));
      const pill = btn.querySelector(".state-pill");
      if (pill) pill.textContent = active ? "Włączono" : "Wyłączono";
    }
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {}
  }

  function toggleKey(key) {
    const onVal = key === "font" ? "large" : key === "contrast" ? "high" : "reduced";
    prefs[key] = prefs[key] === "normal" ? onVal : "normal";
    apply();
    save();
  }

  apply();

  document.addEventListener("click", (event) => {
    const quick = event.target.closest("[data-quick-a11y]");
    if (quick) {
      toggleKey(quick.dataset.quickA11y);
    }
  });

  if (!dialog) return;

  dialog.addEventListener("click", (event) => {
    const toggle = event.target.closest("[data-a11y-toggle]");
    if (toggle) {
      toggleKey(toggle.dataset.a11yToggle);
      return;
    }

    if (event.target.closest("[data-a11y-reset]")) {
      prefs = { ...defaultPrefs };
      apply();
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {}
    }
  });
}

// 5. Gallery Lightbox (<dialog id="lightbox-dialog" closedby="any">)
function initLightbox() {
  const dialog = document.getElementById("lightbox-dialog");
  if (!dialog) return;
  const imgEl = dialog.querySelector(".lightbox-img");
  const titleEl = dialog.querySelector(".lightbox-title");
  const capEl = dialog.querySelector(".lightbox-caption");

  document.addEventListener("click", (event) => {
    const trigger = event.target.closest("[data-lightbox-src]");
    if (!trigger) return;
    imgEl.src = trigger.dataset.lightboxSrc;
    imgEl.alt = trigger.dataset.lightboxAlt || "";
    titleEl.textContent = trigger.dataset.lightboxTitle || "Fotografia z archiwum Y.C. Arcus";
    capEl.textContent = trigger.dataset.lightboxCaption || trigger.dataset.lightboxAlt || "";
    if (!dialog.open) dialog.showModal();
  });
}

// 6. Accessible Scroll-Snap Carousel (MWG carousel guide)
function initCarousels() {
  for (const carousel of document.querySelectorAll(".arcus-carousel")) {
    const track = carousel.querySelector(".carousel-track");
    const slides = [...track.querySelectorAll('[aria-roledescription="slide"]')];
    const prevBtn = carousel.querySelector('[data-direction="previous"]');
    const nextBtn = carousel.querySelector('[data-direction="next"]');
    const markersNav = carousel.querySelector(".carousel-markers");
    const statusEl = carousel.querySelector('[role="status"]');
    if (!track || slides.length === 0) continue;

    let currentIdx = 0;
    let settledIdx = 0;
    let pendingTarget = null;
    let rafId = 0;
    let debounceTimer = 0;

    // Build marker buttons
    const markers = slides.map((slide, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.setAttribute("aria-label", slide.dataset.markerName || `Slajd ${idx + 1} z ${slides.length}`);
      if (idx === 0) btn.setAttribute("aria-current", "true");
      btn.addEventListener("click", () => goTo(idx));
      markersNav?.appendChild(btn);
      return btn;
    });

    function setActiveMarker(idx) {
      if (idx === currentIdx && markers[idx]?.getAttribute("aria-current") === "true") return;
      currentIdx = idx;
      markers.forEach((m, i) => {
        if (i === idx) m.setAttribute("aria-current", "true");
        else m.removeAttribute("aria-current");
      });
    }

    function nearestIndex() {
      const center = track.scrollLeft + track.clientWidth / 2;
      let best = 0;
      let minDist = Infinity;
      slides.forEach((s, i) => {
        const sCenter = s.offsetLeft + s.offsetWidth / 2;
        const dist = Math.abs(sCenter - center);
        if (dist < minDist) {
          minDist = dist;
          best = i;
        }
      });
      return best;
    }

    function goTo(idx) {
      const wrapped = ((idx % slides.length) + slides.length) % slides.length;
      pendingTarget = wrapped;
      setActiveMarker(wrapped);
      const target = slides[wrapped];
      const delta = target.offsetLeft + target.offsetWidth / 2 - (track.scrollLeft + track.clientWidth / 2);
      const reduced =
        window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
        document.documentElement.dataset.motion === "reduced";
      track.scrollBy({ left: delta, behavior: reduced ? "instant" : "smooth" });
    }

    function onSettled() {
      const idx = nearestIndex();
      pendingTarget = null;
      setActiveMarker(idx);
      if (idx !== settledIdx) {
        settledIdx = idx;
        if (statusEl) statusEl.textContent = `Slajd ${idx + 1} z ${slides.length}`;
      }
    }

    prevBtn?.addEventListener("click", () => goTo((pendingTarget ?? currentIdx) - 1));
    nextBtn?.addEventListener("click", () => goTo((pendingTarget ?? currentIdx) + 1));

    track.addEventListener(
      "scroll",
      () => {
        if (pendingTarget === null && !rafId) {
          rafId = requestAnimationFrame(() => {
            rafId = 0;
            setActiveMarker(nearestIndex());
          });
        }
        if (!("onscrollend" in window)) {
          clearTimeout(debounceTimer);
          debounceTimer = setTimeout(onSettled, 130);
        }
      },
      { passive: true }
    );

    if ("onscrollend" in window) {
      track.addEventListener("scrollend", onSettled);
    }
  }
}

// 7. Gallery Category Filter
function initGalleryFilters() {
  const bar = document.querySelector(".gallery-filters");
  if (!bar) return;
  const items = [...document.querySelectorAll(".gallery-item")];

  bar.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-filter]");
    if (!btn) return;
    const cat = btn.dataset.filter;
    for (const b of bar.querySelectorAll("[data-filter]")) {
      b.setAttribute("aria-pressed", String(b === btn));
    }
    for (const item of items) {
      item.hidden = cat !== "all" && item.dataset.category !== cat;
    }
  });
}

// 8. Copy-to-Clipboard (KRS 0000071387 & Bank Accounts)
function initCopyButtons() {
  document.addEventListener("click", async (event) => {
    const btn = event.target.closest("[data-copy]");
    if (!btn) return;
    const text = btn.dataset.copy;
    const orig = btn.dataset.origLabel || btn.textContent;
    btn.dataset.origLabel = orig;

    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }

    btn.dataset.copied = "true";
    btn.textContent = "Skopiowano ✓";
    setTimeout(() => {
      delete btn.dataset.copied;
      btn.textContent = orig;
    }, 2200);
  });
}

// 9. Accessible Form Validation (:user-invalid + aria-invalid / aria-describedby sync)
function initForms() {
  const forms = document.querySelectorAll(".arcus-form");
  if (!forms.length) return;

  const supportsUserInvalid = CSS.supports("selector(:user-invalid)");
  const announcer = document.createElement("div");
  announcer.setAttribute("aria-live", "polite");
  announcer.className = "visually-hidden";
  document.body.appendChild(announcer);

  let announceTimer = 0;
  let announcedField = null;
  const flagged = new WeakSet();
  const announced = new WeakSet();
  const dirtyFallback = new WeakMap();

  function linkError(el, shown) {
    const errorId = el.dataset.error;
    if (!errorId) return;
    const ids = (el.getAttribute("aria-describedby") || "")
      .split(/\s+/)
      .filter((id) => id && id !== errorId);
    if (shown) ids.push(errorId);
    if (ids.length) el.setAttribute("aria-describedby", ids.join(" "));
    else el.removeAttribute("aria-describedby");
  }

  function announceError(el) {
    const err = document.getElementById(el.dataset.error);
    if (!err) return;
    const label = el.labels?.[0]?.textContent?.trim();
    clearTimeout(announceTimer);
    announcer.textContent = "";
    announcedField = el;
    announceTimer = setTimeout(() => {
      announcer.textContent = `${label ? `${label}: ` : ""}${err.textContent.trim()}`;
    }, 450);
  }

  function syncAria(el, announce = false) {
    if (!el.matches?.("input, select, textarea")) return;
    const invalid = supportsUserInvalid
      ? el.matches(":user-invalid")
      : el.classList.contains("user-invalid-fallback");

    if (invalid) {
      if (announce && !announced.has(el)) {
        announceError(el);
        announced.add(el);
      }
      el.setAttribute("aria-invalid", "true");
      linkError(el, true);
      flagged.add(el);
    } else if (flagged.has(el) || el.getAttribute("aria-invalid") !== "true") {
      el.setAttribute("aria-invalid", "false");
      linkError(el, false);
      flagged.delete(el);
      announced.delete(el);
      if (announcedField === el) {
        clearTimeout(announceTimer);
        announcer.textContent = "";
      }
    }
  }

  for (const form of forms) {
    const fields = form.querySelectorAll("input, select, textarea");
    fields.forEach((f) => f.setAttribute("aria-invalid", "false"));

    form.addEventListener(
      "blur",
      (e) => {
        if (!supportsUserInvalid && e.target.checkValidity) {
          const st = dirtyFallback.get(e.target) || { interacted: false, blurred: false };
          st.blurred = true;
          dirtyFallback.set(e.target, st);
          if (st.interacted) {
            const ok = e.target.validity.valid;
            e.target.classList.toggle("user-invalid-fallback", !ok);
            e.target.classList.toggle("user-valid-fallback", ok);
          }
        }
        syncAria(e.target, true);
      },
      true
    );

    form.addEventListener("input", (e) => {
      if (!supportsUserInvalid && e.target.checkValidity) {
        const st = dirtyFallback.get(e.target) || { interacted: false, blurred: false };
        st.interacted = true;
        dirtyFallback.set(e.target, st);
        if (st.blurred) {
          const ok = e.target.validity.valid;
          e.target.classList.toggle("user-invalid-fallback", !ok);
          e.target.classList.toggle("user-valid-fallback", ok);
        }
      }
      if (e.target.hasAttribute("aria-invalid")) syncAria(e.target, false);
    });

    form.addEventListener(
      "change",
      (e) => {
        syncAria(e.target, true);
      },
      true
    );

    form.addEventListener(
      "invalid",
      (e) => {
        if (!supportsUserInvalid) {
          e.target.classList.add("user-invalid-fallback");
        }
        announced.add(e.target);
        syncAria(e.target, false);
      },
      true
    );

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!form.reportValidity()) return;

      const data = new FormData(form);
      const topic = data.get("topic") || "Zapytanie ze strony ycarcus.pl";
      const name = data.get("name") || "";
      const email = data.get("email") || "";
      const phone = data.get("phone") || "";
      const message = data.get("message") || "";

      const body = [
        `Imię i nazwisko: ${name}`,
        `E-mail: ${email}`,
        phone ? `Telefon: ${phone}` : null,
        `Temat: ${topic}`,
        "",
        message,
      ]
        .filter(Boolean)
        .join("\n");

      const mailto = `mailto:biuro@ycarcus.pl?subject=${encodeURIComponent(
        `[YC Arcus] ${topic}`
      )}&body=${encodeURIComponent(body)}`;

      const status = form.querySelector(".form-status");
      if (status) {
        status.hidden = false;
        status.innerHTML = `Wiadomość jest gotowa do wysłania na adres <strong>biuro@ycarcus.pl</strong>. <a href="${mailto}">Otwórz program pocztowy</a> lub zadzwoń do Kierownika Ośrodka: <a href="tel:+48780257989">780-257-989</a>.`;
        status.focus?.();
      }
      window.location.href = mailto;
    });
  }
}

// 10. Details exclusive name fallback (MWG accordion guide)
if (!Object.hasOwn(HTMLDetailsElement.prototype, "name")) {
  document.addEventListener(
    "toggle",
    (event) => {
      const details = event.target;
      if (!(details instanceof HTMLDetailsElement) || !details.open || !details.hasAttribute("name")) return;
      const name = CSS.escape(details.getAttribute("name"));
      for (const other of document.querySelectorAll(`details[name="${name}"]`)) {
        if (other !== details) other.open = false;
      }
    },
    { capture: true }
  );
}

// Bootstrap
initNavbar();
initDialogs();
initA11yPreferences();
initLightbox();
initCarousels();
initGalleryFilters();
initCopyButtons();
initForms();
