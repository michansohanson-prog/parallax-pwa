// ===== Parallax — Home & Auth Controller =====
// LocalStorage repository seam for eventual Supabase swap-in.
const SESSION_KEY = "parallax.session.v1";
const STATE_PREFIX = "parallax.state.v1:";
const GOLD_OPTIONS = [1, 5, 10, 25, 100];

// Placeholder local accounts (5 players + 1 hidden admin)
// Replace with Supabase Auth before real multi-device use.
const USERS = {
  player1: {
    pass: "p1",
    role: "player",
    defaults: {
      name: "Aetherion",
      level: 12,
      maxHp: 340,
      gold: 1250,
      items: ["Emberfang Blade", "Voidweave Cloak", "Starforge Charm"],
    },
  },
  player2: {
    pass: "p2",
    role: "player",
    defaults: { name: "Vex", level: 1, maxHp: 12, gold: 50, items: [] },
  },
  player3: {
    pass: "p3",
    role: "player",
    defaults: { name: "Lyra", level: 1, maxHp: 10, gold: 50, items: [] },
  },
  player4: {
    pass: "p4",
    role: "player",
    defaults: { name: "Kael", level: 1, maxHp: 14, gold: 50, items: [] },
  },
  player5: {
    pass: "p5",
    role: "player",
    defaults: { name: "Nyx", level: 1, maxHp: 11, gold: 50, items: [] },
  },
  admin: {
    pass: "dm-secret",
    role: "admin",
    defaults: {
      name: "GM",
      level: 99,
      maxHp: 999,
      gold: 9999,
      items: ["Chrono Ledger"],
    },
  },
};

// ===== Repository seam (swap internals for Supabase later) =====
const repo = {
  getSession() {
    try {
      return localStorage.getItem(SESSION_KEY);
    } catch {
      return null;
    }
  },
  setSession(userId) {
    try {
      if (userId) localStorage.setItem(SESSION_KEY, userId);
      else localStorage.removeItem(SESSION_KEY);
    } catch (e) {
      console.warn("Session save failed:", e);
    }
  },
  loadState(userId) {
    const base = {
      ...USERS[userId].defaults,
      items: [...USERS[userId].defaults.items],
    };
    try {
      const raw = localStorage.getItem(STATE_PREFIX + userId);
      if (raw) return { ...base, ...JSON.parse(raw) };
    } catch (e) {
      console.warn("State load failed — using defaults:", e);
    }
    return base;
  },
  saveState(userId, nextState) {
    try {
      localStorage.setItem(STATE_PREFIX + userId, JSON.stringify(nextState));
    } catch (e) {
      console.warn("State save failed:", e);
    }
  },
};

const $ = (sel) => document.querySelector(sel);
let activeUserId = null;
let state = null;
let goldSign = 1;
let goldPending = 0;

// ===== Modal helper =====
function openOverlay(el) {
  el.hidden = false;
}
function closeOverlay(el) {
  el.hidden = true;
}
function wireBackdrop(el, onClose) {
  el.addEventListener("click", (e) => {
    if (e.target === el) onClose();
  });
}

// ===== Views =====
function showLogin() {
  activeUserId = null;
  state = null;
  $("#appView").hidden = true;
  $("#loginView").hidden = false;
  $("#loginError").hidden = true;
  $("#loginForm").reset();
}

function enterApp(userId) {
  activeUserId = userId;
  state = repo.loadState(userId);
  const isAdmin = USERS[userId].role === "admin";
  $("#adminBadge").hidden = !isAdmin;
  $("#levelUpdateBtn").hidden = !isAdmin;
  $("#loginView").hidden = true;
  $("#appView").hidden = false;
  render();
}

function persistAndRender() {
  repo.saveState(activeUserId, state);
  render();
}

function render() {
  if (!state) return;
  $("#playerName").textContent = state.name;
  $("#levelVal").textContent = state.level;
  $("#hpVal").textContent = state.maxHp.toLocaleString();
  $("#goldVal").textContent = state.gold.toLocaleString();
  renderItems();
}

function renderItems() {
  const list = $("#itemsList");
  const frag = document.createDocumentFragment();
  state.items.forEach((name, i) => {
    const li = document.createElement("li");
    li.className = "item";

    const span = document.createElement("span");
    span.className = "item__name";
    span.textContent = name;

    const btn = document.createElement("button");
    btn.className = "item__remove";
    btn.type = "button";
    btn.setAttribute("aria-label", "Remove item");
    btn.textContent = "×";
    btn.addEventListener("click", () => {
      state.items.splice(i, 1);
      repo.saveState(activeUserId, state);
      renderItems();
    });

    li.append(span, btn);
    frag.appendChild(li);
  });
  list.replaceChildren(frag);
}

function addItem() {
  const val = $("#itemInput").value.trim();
  if (!val) return;
  state.items.push(val);
  $("#itemInput").value = "";
  repo.saveState(activeUserId, state);
  renderItems();
}

// ===== Build gold preset buttons from single source of truth =====
const goldValuesEl = $("#goldModalValues");
GOLD_OPTIONS.forEach((val) => {
  const btn = document.createElement("button");
  btn.className = "goldModal__btn";
  btn.type = "button";
  btn.dataset.value = String(val);

  const sign = document.createElement("span");
  sign.className = "goldModal__sign";
  sign.textContent = "+";

  const num = document.createElement("span");
  num.className = "goldModal__num";
  num.textContent = String(val);

  btn.append(sign, num);
  btn.addEventListener("click", () => {
    goldPending = Math.max(0, goldPending + goldSign * val);
    renderGoldPending();
  });
  goldValuesEl.appendChild(btn);
});

function renderGoldPending() {
  $("#goldModalTotal").textContent = goldPending.toLocaleString();
  const signChar = goldSign > 0 ? "+" : "−";
  goldValuesEl.querySelectorAll(".goldModal__sign").forEach((s) => {
    s.textContent = signChar;
  });
}

// ===== Auth wiring =====
$("#loginForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const user = $("#loginUser").value.trim().toLowerCase();
  const pass = $("#loginPass").value;
  if (!USERS[user] || USERS[user].pass !== pass) {
    $("#loginError").textContent = "Invalid username or password.";
    $("#loginError").hidden = false;
    return;
  }
  repo.setSession(user);
  enterApp(user);
});

$("#logoutBtn").addEventListener("click", () => {
  repo.setSession(null);
  showLogin();
});

// ===== Stat modals =====
const hpModal = $("#hpModal");
const hpInput = $("#hpInput");
const levelModal = $("#levelModal");
const levelInput = $("#levelInput");
const goldModal = $("#goldModal");
const navOverlay = $("#navOverlay");
const navBtn = $("#navBtn");

function setNavOpen(open) {
  navOverlay.hidden = !open;
  navBtn.setAttribute("aria-expanded", String(open));
}

function saveHp() {
  const next = parseInt(hpInput.value.trim(), 10);
  if (!Number.isFinite(next) || next < 1) return;
  state.maxHp = next;
  persistAndRender();
  closeOverlay(hpModal);
}

function saveLevel() {
  const next = parseInt(levelInput.value.trim(), 10);
  if (!Number.isFinite(next) || next < 1) return;
  state.level = next;
  persistAndRender();
  closeOverlay(levelModal);
}

$("#hpUpdateBtn").addEventListener("click", () => {
  hpInput.value = state.maxHp;
  openOverlay(hpModal);
  requestAnimationFrame(() => hpInput.focus());
});
$("#hpConfirm").addEventListener("click", saveHp);
$("#hpCancel").addEventListener("click", () => closeOverlay(hpModal));
hpInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") saveHp();
});
wireBackdrop(hpModal, () => closeOverlay(hpModal));

$("#levelUpdateBtn").addEventListener("click", () => {
  levelInput.value = state.level;
  openOverlay(levelModal);
  requestAnimationFrame(() => levelInput.focus());
});
$("#levelConfirm").addEventListener("click", saveLevel);
$("#levelCancel").addEventListener("click", () => closeOverlay(levelModal));
levelInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") saveLevel();
});
wireBackdrop(levelModal, () => closeOverlay(levelModal));

function openGoldModal(sign) {
  goldSign = sign;
  goldPending = state.gold;
  goldModal.classList.toggle("goldModal--inc", sign > 0);
  goldModal.classList.toggle("goldModal--dec", sign < 0);
  renderGoldPending();
  openOverlay(goldModal);
}
$("#goldIncBtn").addEventListener("click", () => openGoldModal(1));
$("#goldDecBtn").addEventListener("click", () => openGoldModal(-1));
$("#goldModalCancel").addEventListener("click", () => closeOverlay(goldModal));
$("#goldModalConfirm").addEventListener("click", () => {
  state.gold = goldPending;
  persistAndRender();
  closeOverlay(goldModal);
});
wireBackdrop(goldModal, () => closeOverlay(goldModal));

// ===== Items & Nav =====
$("#addItemBtn").addEventListener("click", addItem);
$("#itemInput").addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    addItem();
  }
});

navBtn.addEventListener("click", () => setNavOpen(true));
$("#navClose").addEventListener("click", () => setNavOpen(false));
wireBackdrop(navOverlay, () => setNavOpen(false));

document.querySelectorAll(".navCard").forEach((card) => {
  card.addEventListener("click", () => {
    console.log("Navigate to:", card.dataset.page);
    setNavOpen(false);
  });
});

document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (!navOverlay.hidden) setNavOpen(false);
  if (!hpModal.hidden) closeOverlay(hpModal);
  if (!levelModal.hidden) closeOverlay(levelModal);
  if (!goldModal.hidden) closeOverlay(goldModal);
});

// ===== Boot =====
const savedSession = repo.getSession();
if (savedSession && USERS[savedSession]) {
  enterApp(savedSession);
} else {
  showLogin();
}
