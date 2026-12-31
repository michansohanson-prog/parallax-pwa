// Persistence seam: localStorage now, Supabase Postgres + Realtime later.
import { LORE_CATEGORIES, SEED_LORE } from "./lore-seed.js";

export { LORE_CATEGORIES };

const SESSION_KEY = "parallax.session.v1";
const STATE_PREFIX = "parallax.state.v1:";
const UNREAD_PREFIX = "parallax.unread.v1:";
const CHAT_SEEN_PREFIX = "parallax.chat_seen.v1:";
const MAIL_SEEN_PREFIX = "parallax.mail_seen.v1:";
const LORE_SEEN_PREFIX = "parallax.lore_seen.v1:";
const CHAT_KEY = "parallax.chat.v1";
const MAIL_KEY = "parallax.mail.v1";
const LORE_KEY = "parallax.lore.v1";
const NPCS_KEY = "parallax.npcs.v1";
const MAPS_KEY = "parallax.maps.v1";
const INVENTORY_KEY = "parallax.inventory.v1";
const TRADES_KEY = "parallax.trades.v1";
const GAMES_KEY = "parallax.games.v1";

const BUS_CHANNEL_NAME = "parallax.bus.v1";

export const RARITY_ORDER = {
  common: 1,
  uncommon: 2,
  magic: 3,
  epic: 4,
  legendary: 5,
};

const CSS_COLOR_RE =
  /^(#[0-9a-f]{3,8}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)|rgba\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*[\d.]+\s*\)|hsl\(\s*[\d.]+\s*,\s*[\d.]+%\s*,\s*[\d.]+%\s*\))$/i;

export function sanitizeCssColor(raw, fallback = "#00e8ff") {
  const s = String(raw || "").trim();
  return CSS_COLOR_RE.test(s) ? s : fallback;
}

function makePlaceholderMapDataUri(label, scale, accent, bg) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
    <defs>
      <pattern id="g" width="60" height="60" patternUnits="userSpaceOnUse">
        <path d="M 60 0 L 0 0 0 60" fill="none" stroke="${accent}" stroke-opacity="0.18" stroke-width="1"/>
      </pattern>
    </defs>
    <rect width="1200" height="800" fill="${bg}"/>
    <rect width="1200" height="800" fill="url(#g)"/>
    <circle cx="340" cy="360" r="190" fill="none" stroke="${accent}" stroke-opacity="0.35" stroke-width="2"/>
    <circle cx="810" cy="460" r="130" fill="none" stroke="#ff3ea5" stroke-opacity="0.28" stroke-width="2"/>
    <path d="M120 640 Q420 260 690 430 T1110 210" fill="none" stroke="${accent}" stroke-opacity="0.45" stroke-width="3" stroke-dasharray="10 8"/>
    <text x="48" y="72" fill="#ece8ff" font-family="sans-serif" font-size="36" font-weight="700" letter-spacing="4">${label}</text>
    <text x="48" y="112" fill="${accent}" font-family="sans-serif" font-size="18" letter-spacing="3">SCALE: ${scale.toUpperCase()} • PLACEHOLDER ASSET</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const MAPS_CATALOG = [
  {
    id: "map-world",
    title: "Aetheris Reach",
    scale: "World",
    summary: "Continents, sea lanes, and relay spires.",
    imageUrl: makePlaceholderMapDataUri(
      "AETHERIS REACH",
      "World",
      "#00e8ff",
      "#0c0824",
    ),
  },
  {
    id: "map-region",
    title: "Shattered Coast",
    scale: "Region",
    summary: "Fjords, lighthouse chains, and smuggler coves.",
    imageUrl: makePlaceholderMapDataUri(
      "SHATTERED COAST",
      "Region",
      "#38bdf8",
      "#0a1329",
    ),
  },
  {
    id: "map-district",
    title: "Spire & Pier 04",
    scale: "District",
    summary: "Transit rails, bazaar arcs, and dockside wards.",
    imageUrl: makePlaceholderMapDataUri(
      "SPIRE & PIER 04",
      "District",
      "#c084fc",
      "#170a2e",
    ),
  },
  {
    id: "map-interior",
    title: "Brass Vault — Sublevel 2",
    scale: "Interior",
    summary: "Security bulkheads, archive stacks, and sanctum.",
    imageUrl: makePlaceholderMapDataUri(
      "BRASS VAULT • L2",
      "Interior",
      "#ffcf40",
      "#1d1208",
    ),
  },
];

const FOW_COLS = 32;
const FOW_ROWS = 24;
export const FOW_GRID = { cols: FOW_COLS, rows: FOW_ROWS };

const FALLBACK_USER_COLORS = [
  "#00e8ff",
  "#ff3ea5",
  "#ffcf40",
  "#38bdf8",
  "#22c55e",
  "#c084fc",
  "#fb923c",
  "#f43f5e",
];

const ADMIN_STARTER_ITEMS = [
  {
    id: "inv-admin-1",
    name: "Worn Torch",
    rarity: "common",
    type: "consumables",
    description: "Smells of tallow; buys thirty minutes of honest light.",
    equipped: false,
  },
  {
    id: "inv-admin-2",
    name: "Wayfinder Cloak",
    rarity: "uncommon",
    type: "gear",
    description:
      "Sheds drizzle and keeps the hood from slipping in crosswinds.",
    equipped: false,
  },
  {
    id: "inv-admin-3",
    name: "Pulsewire Vial",
    rarity: "magic",
    type: "consumables",
    description:
      "Fizzing azure draught that knits hairline fractures on contact.",
    equipped: false,
  },
  {
    id: "inv-admin-4",
    name: "Nightglass Aegis",
    rarity: "epic",
    type: "gear",
    description: "Faceted obsidian buckler that bends stray hexes off-angle.",
    equipped: false,
  },
  {
    id: "inv-admin-5",
    name: "Crown of Tides",
    rarity: "legendary",
    type: "artifacts",
    description:
      "Hums with barometric pressure; answers only to a sworn ledger.",
    equipped: false,
  },
];

export const USERS = {
  player1: {
    pass: "p1",
    role: "player",
    color: "#00e8ff",
    defaults: {
      name: "Aetherion",
      level: 12,
      maxHp: 340,
      gold: 1250,
      affiliation: "Vanguard",
      location: "Spire District",
      notes: "Point blade and primary scout.",
      items: ["Emberfang Blade", "Voidweave Cloak", "Starforge Charm"],
    },
  },
  player2: {
    pass: "p2",
    role: "player",
    color: "#ff3ea5",
    defaults: {
      name: "Vex",
      level: 1,
      maxHp: 12,
      gold: 50,
      affiliation: "Vanguard",
      location: "Spire District",
      notes: "Cipher breaker and flanker.",
      items: [],
    },
  },
  player3: {
    pass: "p3",
    role: "player",
    color: "#ffcf40",
    defaults: {
      name: "Lyra",
      level: 1,
      maxHp: 10,
      gold: 50,
      affiliation: "Vanguard",
      location: "Spire District",
      notes: "Relic scholar and support.",
      items: [],
    },
  },
  player4: {
    pass: "p4",
    role: "player",
    color: "#38bdf8",
    defaults: {
      name: "Kael",
      level: 1,
      maxHp: 14,
      gold: 50,
      affiliation: "Vanguard",
      location: "Spire District",
      notes: "Frontline shield and quartermaster.",
      items: [],
    },
  },
  player5: {
    pass: "p5",
    role: "player",
    color: "#22c55e",
    defaults: {
      name: "Nyx",
      level: 1,
      maxHp: 11,
      gold: 50,
      affiliation: "Vanguard",
      location: "Spire District",
      notes: "Shadow runner and courier.",
      items: [],
    },
  },
  admin: {
    pass: "dm-secret",
    role: "admin",
    color: "#c084fc",
    defaults: {
      name: "GM",
      level: 99,
      maxHp: 999,
      gold: 9999,
      affiliation: "Archon Relay",
      location: "Signal Sanctum",
      notes: "Campaign overseer.",
      items: ["Chrono Ledger"],
    },
  },
};

const SEED_NPCS = [
  {
    id: "npc:friendone",
    name: "FriendOne",
    color: "#f97316",
    affiliation: "Dockside Guild",
    location: "Pier 04",
    notes: "Trades contraband charts for clean fuel cells.",
  },
  {
    id: "npc:bananatwo",
    name: "BananaTwo",
    color: "#eab308",
    affiliation: "Sunmarket Brokers",
    location: "Atrium Bazaar",
    notes: "Knows every rumor before the bells ring.",
  },
];

export function isAuthorizedMediaSender(userId) {
  if (!userId) return false;
  if (userId === "admin" || USERS[userId]?.role === "admin") return true;
  const lower = String(userId).toLowerCase();
  return (
    lower.startsWith("unknown:") ||
    lower.startsWith("mystery:") ||
    lower.startsWith("npc:")
  );
}

const SEED_MAIL = [
  {
    id: "mail-seed-1",
    fromUserId: "admin",
    fromName: "GM",
    toUserIds: ["player1", "player2", "player3", "player4", "player5"],
    toNames: ["Aetherion", "Vex", "Lyra", "Kael", "Nyx"],
    subject: "Ciphered Relay — Sector 09",
    body: "The perimeter beacons flickered twice before dawn. Hold the cache until the party confirms.",
    imageUrl: "",
    videoUrl: "",
    createdAt: "2026-12-28T19:15:00.000Z",
    readBy: [],
    isSystemBounce: false,
  },
  {
    id: "mail-seed-2",
    fromUserId: "mystery:relay-00",
    fromName: "???",
    toUserIds: ["player1"],
    toNames: ["Aetherion"],
    subject: "Unindexed Signal",
    body: "Do not trust the brass ledger in the lower vault. (Origin unverified.)",
    imageUrl: "",
    videoUrl: "",
    createdAt: "2026-12-29T08:40:00.000Z",
    readBy: [],
    isSystemBounce: false,
  },
];

const bus =
  typeof BroadcastChannel !== "undefined"
    ? new BroadcastChannel(BUS_CHANNEL_NAME)
    : null;

function publishBus(topic, payload = {}) {
  bus?.postMessage({ topic, ...payload });
}

function subscribeBus(topic, storageKeyOrPrefix, onUpdate) {
  const onStorage = (e) => {
    if (!e.key) return;
    if (storageKeyOrPrefix.endsWith(":")) {
      if (e.key.startsWith(storageKeyOrPrefix)) {
        const userId = e.key.slice(storageKeyOrPrefix.length);
        let parsed = {};
        try {
          parsed = e.newValue ? JSON.parse(e.newValue) : {};
        } catch {
          parsed = {};
        }
        onUpdate({ source: "storage", topic, userId, data: parsed });
      }
    } else if (e.key === storageKeyOrPrefix) {
      let parsed = null;
      try {
        parsed = e.newValue ? JSON.parse(e.newValue) : null;
      } catch {
        parsed = null;
      }
      onUpdate({ source: "storage", topic, storageData: parsed });
    }
  };
  const onMessage = (e) => {
    if (e.data?.topic === topic) {
      onUpdate({ source: "broadcast", ...e.data });
    }
  };
  window.addEventListener("storage", onStorage);
  bus?.addEventListener("message", onMessage);
  return () => {
    window.removeEventListener("storage", onStorage);
    bus?.removeEventListener("message", onMessage);
  };
}

function createDefaultMapEntry() {
  return {
    revealed: Array.from({ length: FOW_ROWS }, () =>
      Array.from({ length: FOW_COLS }, () => false),
    ),
    pins: [],
    globalStrokes: [],
    personalStrokesByUser: {},
  };
}

function readAllMapsState() {
  try {
    const raw = JSON.parse(localStorage.getItem(MAPS_KEY) || "{}");
    return raw && typeof raw === "object" ? raw : {};
  } catch {
    return {};
  }
}

function writeAllMapsState(all, mapId) {
  try {
    localStorage.setItem(MAPS_KEY, JSON.stringify(all));
  } catch (e) {
    console.warn("Maps save failed:", e);
  }
  publishBus("maps", { mapId });
}

function ensureMapEntry(all, mapId) {
  const base = createDefaultMapEntry();
  const cur = all[mapId] || {};
  const revealed = Array.isArray(cur.revealed)
    ? Array.from({ length: FOW_ROWS }, (_, r) =>
        Array.from({ length: FOW_COLS }, (_, c) =>
          Boolean(cur.revealed[r]?.[c]),
        ),
      )
    : base.revealed;
  const entry = {
    revealed,
    pins: Array.isArray(cur.pins) ? cur.pins : [],
    globalStrokes: Array.isArray(cur.globalStrokes) ? cur.globalStrokes : [],
    personalStrokesByUser:
      cur.personalStrokesByUser && typeof cur.personalStrokesByUser === "object"
        ? cur.personalStrokesByUser
        : {},
  };
  all[mapId] = entry;
  return entry;
}

function readAllNpcs() {
  try {
    const raw = localStorage.getItem(NPCS_KEY);
    if (raw === null) {
      const seeded = SEED_NPCS.map((n) => ({ ...n }));
      localStorage.setItem(NPCS_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeAllNpcs(npcs) {
  try {
    localStorage.setItem(NPCS_KEY, JSON.stringify(npcs));
  } catch (e) {
    console.warn("NPC save failed:", e);
  }
  publishBus("npcs", { npcs });
}

function readAllChat() {
  try {
    const raw = JSON.parse(localStorage.getItem(CHAT_KEY) || "{}");
    return {
      party: Array.isArray(raw.party) ? raw.party : [],
      whispers: Array.isArray(raw.whispers) ? raw.whispers : [],
    };
  } catch {
    return { party: [], whispers: [] };
  }
}

function readAllMail() {
  try {
    const raw = localStorage.getItem(MAIL_KEY);
    if (raw === null) {
      const seeded = SEED_MAIL.map((m) => ({
        ...m,
        toUserIds: [...m.toUserIds],
        toNames: [...m.toNames],
        readBy: [...m.readBy],
      }));
      localStorage.setItem(MAIL_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeAllMail(messages) {
  try {
    localStorage.setItem(MAIL_KEY, JSON.stringify(messages.slice(-300)));
  } catch (e) {
    console.warn("Mail save failed:", e);
  }
}

function normalizeLoreEntry(entry) {
  const validCat = LORE_CATEGORIES.some((c) => c.id === entry?.category)
    ? entry.category
    : "other";
  const now = new Date().toISOString();
  return {
    id: String(
      entry?.id ||
        `lore-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ),
    category: validCat,
    title: String(entry?.title || "Untitled").trim() || "Untitled",
    subtitle: String(entry?.subtitle || "").trim(),
    body: String(entry?.body || "").trim(),
    imageUrl: String(entry?.imageUrl || "").trim(),
    published: Boolean(entry?.published),
    createdAt: entry?.createdAt || now,
    updatedAt: entry?.updatedAt || entry?.createdAt || now,
  };
}

function mergeSeedIntoLore(existing) {
  const byId = new Map(existing.map((e) => [e.id, e]));
  let changed = false;
  for (const seed of SEED_LORE) {
    const normalized = normalizeLoreEntry({ ...seed });
    const cur = byId.get(normalized.id);
    if (
      !cur ||
      cur.published !== normalized.published ||
      Date.parse(normalized.updatedAt) > Date.parse(cur.updatedAt || 0)
    ) {
      byId.set(normalized.id, normalized);
      changed = true;
    }
  }
  return { entries: Array.from(byId.values()), changed };
}

function readAllLore() {
  try {
    const raw = localStorage.getItem(LORE_KEY);
    if (raw === null) {
      const seeded = SEED_LORE.map((e) => normalizeLoreEntry({ ...e }));
      localStorage.setItem(LORE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed.map(normalizeLoreEntry) : [];
    const { entries, changed } = mergeSeedIntoLore(list);
    if (changed) {
      localStorage.setItem(LORE_KEY, JSON.stringify(entries));
    }
    return entries;
  } catch {
    return SEED_LORE.map((e) => normalizeLoreEntry({ ...e }));
  }
}

function writeAllLore(entries) {
  try {
    localStorage.setItem(LORE_KEY, JSON.stringify(entries));
  } catch (e) {
    console.warn("Lore save failed:", e);
  }
  publishBus("lore", { entries });
}

function readLoreSeen(userId) {
  if (!userId) return {};
  try {
    const raw = JSON.parse(
      localStorage.getItem(LORE_SEEN_PREFIX + userId) || "{}",
    );
    return raw && typeof raw === "object" ? raw : {};
  } catch {
    return {};
  }
}

function writeLoreSeen(userId, seenMap) {
  if (!userId) return;
  try {
    localStorage.setItem(LORE_SEEN_PREFIX + userId, JSON.stringify(seenMap));
  } catch (e) {
    console.warn("Lore seen save failed:", e);
  }
  publishBus("lore_seen", { userId, seen: seenMap });
}

function readAllInventories() {
  try {
    const raw = JSON.parse(localStorage.getItem(INVENTORY_KEY) || "{}");
    return raw && typeof raw === "object" ? raw : {};
  } catch {
    return {};
  }
}

function writeAllInventories(all) {
  try {
    localStorage.setItem(INVENTORY_KEY, JSON.stringify(all));
  } catch (e) {
    console.warn("Inventory save failed:", e);
  }
  publishBus("inventory");
}

function readAllTrades() {
  try {
    const raw = JSON.parse(localStorage.getItem(TRADES_KEY) || "[]");
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function writeAllTrades(trades) {
  try {
    localStorage.setItem(TRADES_KEY, JSON.stringify(trades));
  } catch (e) {
    console.warn("Trades save failed:", e);
  }
  publishBus("trades");
}

function cloneItems(items) {
  return items.map((item) => ({ ...item, equipped: Boolean(item.equipped) }));
}

function normalizeInventoryItem(item, index = 0) {
  if (typeof item === "string") {
    return {
      id: `inv-legacy-${index}-${item.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
      name: item,
      rarity: "common",
      type: "gear",
      description: "Imported from legacy active loadout.",
      equipped: true,
    };
  }
  return {
    id: item.id || `inv-${Date.now()}-${index}`,
    name: String(item.name || "Unnamed Item"),
    rarity: item.rarity || "common",
    type: item.type || "gear",
    description: item.description || "",
    equipped: Boolean(item.equipped),
  };
}

function syncUserUnreadInventoryFlag(userId) {
  if (!userId) return;
  const incomingCount = readAllTrades().filter(
    (t) => t.toUserId === userId && t.status === "pending",
  ).length;
  let current = {};
  try {
    current = JSON.parse(localStorage.getItem(UNREAD_PREFIX + userId) || "{}");
  } catch {
    current = {};
  }
  const hasUnread = incomingCount > 0;
  if (Boolean(current.inventory) === hasUnread) return;
  const next = { ...current };
  if (hasUnread) next.inventory = true;
  else delete next.inventory;
  try {
    localStorage.setItem(UNREAD_PREFIX + userId, JSON.stringify(next));
  } catch (e) {
    console.warn("Unread sync failed:", e);
  }
  publishBus("unread", { userId, unread: next });
}

export function getUserColor(userId) {
  if (userId && USERS[userId]?.color) {
    return sanitizeCssColor(USERS[userId].color);
  }
  const npc = readAllNpcs().find((n) => n.id === userId);
  if (npc?.color) return sanitizeCssColor(npc.color);
  const key = String(userId || "");
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_USER_COLORS[hash % FALLBACK_USER_COLORS.length];
}

export function getContactName(userId) {
  if (USERS[userId]?.defaults?.name) return USERS[userId].defaults.name;
  const npc = readAllNpcs().find((n) => n.id === userId);
  return npc?.name || userId || "Unknown";
}

export function resolveUserIdByNameOrId(raw) {
  const cleaned = String(raw || "").trim();
  if (!cleaned) return null;
  const lower = cleaned.toLowerCase();
  if (USERS[lower]) return lower;
  for (const [id, cfg] of Object.entries(USERS)) {
    const display = (cfg.defaults?.name || "").toLowerCase();
    if (display && display === lower) return id;
  }
  const npcs = readAllNpcs();
  const npcMatch = npcs.find(
    (n) =>
      String(n.id).toLowerCase() === lower ||
      String(n.name).toLowerCase() === lower,
  );
  return npcMatch ? npcMatch.id : null;
}

export const repo = {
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

  // ===== Maps, FoW, Pins & Drawings =====
  loadMapState(mapId, userId) {
    const all = readAllMapsState();
    const entry = ensureMapEntry(all, mapId);
    const isAdmin = USERS[userId]?.role === "admin";
    const visiblePins = entry.pins.filter(
      (p) => p.scope === "global" || isAdmin || p.ownerId === userId,
    );
    const personalStrokes = Array.isArray(entry.personalStrokesByUser[userId])
      ? entry.personalStrokesByUser[userId]
      : [];
    return {
      revealed: entry.revealed,
      pins: visiblePins,
      globalStrokes: entry.globalStrokes,
      personalStrokes,
    };
  },
  saveMapPin(mapId, pin, actorUserId) {
    const all = readAllMapsState();
    const entry = ensureMapEntry(all, mapId);
    const isAdmin = USERS[actorUserId]?.role === "admin";
    const existingIdx = entry.pins.findIndex((p) => p.id === pin.id);
    if (existingIdx >= 0) {
      const existing = entry.pins[existingIdx];
      if (!isAdmin && existing.ownerId !== actorUserId) return null;
      const nextScope =
        existing.scope === "global" && !isAdmin
          ? "global"
          : pin.scope === "global"
            ? "global"
            : "personal";
      entry.pins[existingIdx] = {
        ...existing,
        title: String(pin.title || "Pin").trim() || "Pin",
        info: String(pin.info || "").trim(),
        scope: nextScope,
        updatedAt: new Date().toISOString(),
      };
      writeAllMapsState(all, mapId);
      return entry.pins[existingIdx];
    }
    const created = {
      id: `pin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      x: Number(pin.x),
      y: Number(pin.y),
      title: String(pin.title || "Pin").trim() || "Pin",
      info: String(pin.info || "").trim(),
      scope: pin.scope === "global" ? "global" : "personal",
      ownerId: actorUserId,
      ownerName: getContactName(actorUserId),
      createdAt: new Date().toISOString(),
    };
    entry.pins.push(created);
    writeAllMapsState(all, mapId);
    return created;
  },
  deleteMapPin(mapId, pinId, actorUserId) {
    const all = readAllMapsState();
    const entry = ensureMapEntry(all, mapId);
    const isAdmin = USERS[actorUserId]?.role === "admin";
    const target = entry.pins.find((p) => p.id === pinId);
    if (!target) return false;
    if (!isAdmin && target.ownerId !== actorUserId) return false;
    entry.pins = entry.pins.filter((p) => p.id !== pinId);
    writeAllMapsState(all, mapId);
    return true;
  },
  addMapStroke(mapId, stroke, scope, actorUserId) {
    if (!Array.isArray(stroke.points) || stroke.points.length < 2) return null;
    const all = readAllMapsState();
    const entry = ensureMapEntry(all, mapId);
    const record = {
      id: `stk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      color: sanitizeCssColor(stroke.color, getUserColor(actorUserId)),
      width: Number(stroke.width) || 3,
      points: stroke.points,
      ownerId: actorUserId,
    };
    if (scope === "global") {
      entry.globalStrokes.push(record);
    } else {
      const list = Array.isArray(entry.personalStrokesByUser[actorUserId])
        ? entry.personalStrokesByUser[actorUserId]
        : [];
      list.push(record);
      entry.personalStrokesByUser[actorUserId] = list;
    }
    writeAllMapsState(all, mapId);
    return record;
  },
  deleteMapStroke(mapId, strokeId, scope, actorUserId) {
    const all = readAllMapsState();
    const entry = ensureMapEntry(all, mapId);
    const isAdmin = USERS[actorUserId]?.role === "admin";
    if (scope === "global") {
      const before = entry.globalStrokes.length;
      entry.globalStrokes = entry.globalStrokes.filter(
        (s) => s.id !== strokeId || (!isAdmin && s.ownerId !== actorUserId),
      );
      if (entry.globalStrokes.length === before) return false;
    } else {
      const list = entry.personalStrokesByUser[actorUserId];
      if (!Array.isArray(list)) return false;
      const before = list.length;
      entry.personalStrokesByUser[actorUserId] = list.filter(
        (s) => s.id !== strokeId,
      );
      if (entry.personalStrokesByUser[actorUserId].length === before) {
        return false;
      }
    }
    writeAllMapsState(all, mapId);
    return true;
  },
  undoMapStroke(mapId, scope, actorUserId) {
    const all = readAllMapsState();
    const entry = ensureMapEntry(all, mapId);
    const isAdmin = USERS[actorUserId]?.role === "admin";
    if (scope === "global") {
      if (!isAdmin) {
        const idx = [...entry.globalStrokes]
          .reverse()
          .findIndex((s) => s.ownerId === actorUserId);
        if (idx === -1) return false;
        entry.globalStrokes.splice(entry.globalStrokes.length - 1 - idx, 1);
      } else {
        if (!entry.globalStrokes.length) return false;
        entry.globalStrokes.pop();
      }
      writeAllMapsState(all, mapId);
      return true;
    }
    const list = entry.personalStrokesByUser[actorUserId];
    if (!Array.isArray(list) || !list.length) return false;
    list.pop();
    writeAllMapsState(all, mapId);
    return true;
  },
  clearMapStrokes(mapId, scope, actorUserId) {
    const all = readAllMapsState();
    const entry = ensureMapEntry(all, mapId);
    const isAdmin = USERS[actorUserId]?.role === "admin";
    if (scope === "global") {
      entry.globalStrokes = isAdmin
        ? []
        : entry.globalStrokes.filter((s) => s.ownerId !== actorUserId);
    } else {
      entry.personalStrokesByUser[actorUserId] = [];
    }
    writeAllMapsState(all, mapId);
  },
  setMapFowCells(mapId, cells, revealedValue, actorUserId) {
    if (USERS[actorUserId]?.role !== "admin") return false;
    const all = readAllMapsState();
    const entry = ensureMapEntry(all, mapId);
    const nextVal = Boolean(revealedValue);
    let changed = false;
    cells.forEach(({ r, c }) => {
      if (r >= 0 && r < FOW_ROWS && c >= 0 && c < FOW_COLS) {
        if (entry.revealed[r][c] !== nextVal) {
          entry.revealed[r][c] = nextVal;
          changed = true;
        }
      }
    });
    if (changed) writeAllMapsState(all, mapId);
    return true;
  },
  resetMapFow(mapId, revealedValue, actorUserId) {
    if (USERS[actorUserId]?.role !== "admin") return false;
    const all = readAllMapsState();
    const entry = ensureMapEntry(all, mapId);
    entry.revealed = Array.from({ length: FOW_ROWS }, () =>
      Array.from({ length: FOW_COLS }, () => Boolean(revealedValue)),
    );
    writeAllMapsState(all, mapId);
    return true;
  },
  subscribeMaps(onUpdate) {
    return subscribeBus("maps", MAPS_KEY, onUpdate);
  },

  // ===== Friends & NPCs =====
  loadNpcs() {
    return readAllNpcs();
  },
  addNpc(
    { name, affiliation = "", location = "", notes = "", color = "" },
    actorUserId = null,
  ) {
    if (actorUserId && USERS[actorUserId]?.role !== "admin") return null;
    const cleanName = String(name || "").trim();
    if (!cleanName) return null;
    const slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const id = `npc:${slug}-${Date.now().toString(36).slice(-4)}`;
    const npcs = readAllNpcs();
    const record = {
      id,
      name: cleanName,
      color: color ? sanitizeCssColor(color) : getUserColor(id),
      affiliation: String(affiliation || "").trim() || "Independent",
      location: String(location || "").trim() || "Unknown",
      notes: String(notes || "").trim(),
    };
    npcs.push(record);
    writeAllNpcs(npcs);
    return record;
  },
  updateNpc(npcId, patch, actorUserId = null) {
    if (actorUserId && USERS[actorUserId]?.role !== "admin") return;
    const npcs = readAllNpcs();
    const next = npcs.map((n) => (n.id === npcId ? { ...n, ...patch } : n));
    writeAllNpcs(next);
  },
  removeNpc(npcId, actorUserId = null) {
    if (actorUserId && USERS[actorUserId]?.role !== "admin") return false;
    if (!npcId || USERS[npcId]) return false;
    const npcs = readAllNpcs();
    const next = npcs.filter((n) => n.id !== npcId);
    if (next.length === npcs.length) return false;
    writeAllNpcs(next);
    return true;
  },
  subscribeNpcs(onUpdate) {
    return subscribeBus("npcs", NPCS_KEY, onUpdate);
  },
  getFriendsRoster(viewerUserId) {
    const party = Object.entries(USERS)
      .filter(([, cfg]) => cfg.role === "player")
      .map(([id, cfg]) => {
        const state = this.loadPlayerState(id);
        return {
          id,
          kind: "party",
          name: state.name || cfg.defaults?.name || id,
          color: sanitizeCssColor(cfg.color, getUserColor(id)),
          affiliation:
            state.affiliation || cfg.defaults?.affiliation || "Party",
          location: state.location || cfg.defaults?.location || "Unknown",
          notes: state.notes || cfg.defaults?.notes || "",
        };
      });

    const npcs = readAllNpcs().map((n) => ({
      id: n.id,
      kind: "npc",
      name: n.name,
      color: sanitizeCssColor(n.color, getUserColor(n.id)),
      affiliation: n.affiliation || "Independent",
      location: n.location || "Unknown",
      notes: n.notes || "",
    }));

    return { party, npcs, viewerUserId };
  },

  loadPlayerState(userId) {
    const cfg = USERS[userId];
    if (!cfg) return null;
    const base = {
      ...cfg.defaults,
      items: [...cfg.defaults.items],
    };
    try {
      const raw = localStorage.getItem(STATE_PREFIX + userId);
      if (raw) {
        const parsed = JSON.parse(raw);
        const merged = { ...base, ...parsed };
        merged.items = this.reconcileHomeItemsWithInventory(
          userId,
          merged.items,
        );
        return merged;
      }
    } catch (e) {
      console.warn("State load failed:", e);
    }
    base.items = this.reconcileHomeItemsWithInventory(userId, base.items);
    return base;
  },
  savePlayerState(userId, nextState) {
    try {
      localStorage.setItem(STATE_PREFIX + userId, JSON.stringify(nextState));
    } catch (e) {
      console.warn("State save failed:", e);
    }
  },
  loadUnread(userId) {
    try {
      const raw = JSON.parse(
        localStorage.getItem(UNREAD_PREFIX + userId) || "{}",
      );
      return raw && typeof raw === "object" ? raw : {};
    } catch {
      return {};
    }
  },
  saveUnread(userId, unreadMap) {
    if (!userId) return;
    try {
      localStorage.setItem(UNREAD_PREFIX + userId, JSON.stringify(unreadMap));
    } catch (e) {
      console.warn("Unread save failed:", e);
    }
    publishBus("unread", { userId, unread: unreadMap });
  },
  subscribeUnread(onUpdate) {
    return subscribeBus("unread", UNREAD_PREFIX, (ev) => {
      if (ev.source === "storage") {
        onUpdate({
          source: "storage",
          type: "unread:update",
          userId: ev.userId,
          unread: ev.data,
        });
      } else {
        onUpdate({
          source: "broadcast",
          type: "unread:update",
          userId: ev.userId,
          unread: ev.unread,
        });
      }
    });
  },
  loadChatSeen(userId) {
    if (!userId) return {};
    try {
      const raw = JSON.parse(
        localStorage.getItem(CHAT_SEEN_PREFIX + userId) || "{}",
      );
      return raw && typeof raw === "object" ? raw : {};
    } catch {
      return {};
    }
  },
  saveChatSeen(userId, seenMap) {
    if (!userId) return;
    try {
      localStorage.setItem(CHAT_SEEN_PREFIX + userId, JSON.stringify(seenMap));
    } catch (e) {
      console.warn("Chat seen save failed:", e);
    }
    publishBus("chat_seen", { userId, seen: seenMap });
  },
  subscribeChatSeen(onUpdate) {
    return subscribeBus("chat_seen", CHAT_SEEN_PREFIX, (ev) => {
      if (ev.source === "storage") {
        onUpdate({
          source: "storage",
          type: "chat_seen:update",
          userId: ev.userId,
          seen: ev.data,
        });
      } else {
        onUpdate({
          source: "broadcast",
          type: "chat_seen:update",
          userId: ev.userId,
          seen: ev.seen,
        });
      }
    });
  },
  loadMessages(channel, currentUserId) {
    const all = readAllChat();
    if (channel === "party") return all.party;
    if (channel === "whispers") {
      return all.whispers.filter((m) =>
        Array.isArray(m.participants)
          ? m.participants.includes(currentUserId)
          : m.userId === currentUserId || m.toUserId === currentUserId,
      );
    }
    return [];
  },
  appendMessage(channel, msg) {
    if (channel !== "party" && channel !== "whispers") return [];
    const all = readAllChat();
    const record = {
      id: msg.id || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      channel,
      userId: msg.userId,
      author: msg.author,
      toUserId: channel === "whispers" ? msg.toUserId : null,
      toName: channel === "whispers" ? msg.toName : null,
      participants:
        channel === "whispers"
          ? Array.from(new Set([msg.userId, msg.toUserId].filter(Boolean)))
          : null,
      text: msg.text,
      time: msg.time,
      createdAt: msg.createdAt || new Date().toISOString(),
    };
    all[channel] = [...all[channel], record].slice(-200);
    try {
      localStorage.setItem(CHAT_KEY, JSON.stringify(all));
    } catch (e) {
      console.warn("Chat save failed:", e);
    }
    publishBus("chat", { channel, record });
    return all[channel];
  },
  subscribeChat(onUpdate) {
    return subscribeBus("chat", CHAT_KEY, (ev) => {
      onUpdate({
        source: ev.source,
        type: "chat:update",
        channel: ev.channel,
        record: ev.record,
        storageData: ev.storageData,
      });
    });
  },

  // ===== Mail (Supabase-ready seam) =====
  loadMail(folder, userId) {
    const all = readAllMail();
    if (folder === "sent") {
      return all
        .filter((m) => m.fromUserId === userId)
        .sort(
          (a, b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0),
        );
    }
    return all
      .filter((m) => Array.isArray(m.toUserIds) && m.toUserIds.includes(userId))
      .sort(
        (a, b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0),
      );
  },
  getUnreadMailCount(userId) {
    if (!userId) return 0;
    const inbox = this.loadMail("inbox", userId);
    return inbox.filter(
      (m) => !Array.isArray(m.readBy) || !m.readBy.includes(userId),
    ).length;
  },
  getAdminManagedPersonaIds(adminUserId = "admin") {
    const ids = adminUserId ? [adminUserId] : [];
    readAllNpcs().forEach((n) => {
      if (n?.id && !ids.includes(n.id)) ids.push(n.id);
    });
    return ids;
  },
  getUnreadMailCountByPersona(userId) {
    return this.getUnreadMailCount(userId);
  },
  getAggregateUnreadMailCount(userId) {
    if (!userId) return 0;
    if (USERS[userId]?.role !== "admin") {
      return this.getUnreadMailCount(userId);
    }
    const personaIds = this.getAdminManagedPersonaIds(userId);
    return personaIds.reduce(
      (sum, pid) => sum + this.getUnreadMailCount(pid),
      0,
    );
  },
  markMailRead(mailId, userId) {
    if (!userId) return;
    const all = readAllMail();
    let changed = false;
    const next = all.map((m) => {
      if (m.id !== mailId) return m;
      const readBy = Array.isArray(m.readBy) ? m.readBy : [];
      if (readBy.includes(userId)) return m;
      changed = true;
      return { ...m, readBy: [...readBy, userId] };
    });
    if (changed) {
      writeAllMail(next);
      publishBus("mail", { action: "read", mailId, userId });
    }
  },
  sendMail({
    fromUserId,
    fromName,
    toInputs = [],
    subject,
    body,
    imageUrl = "",
    videoUrl = "",
    replyToId = null,
    isSystemBounce = false,
  }) {
    const resolvedIds = [];
    const resolvedNames = [];
    const unknownRecipients = [];

    toInputs.forEach((entry) => {
      const token = String(entry || "").trim();
      if (!token) return;
      const uid = resolveUserIdByNameOrId(token);
      if (uid) {
        if (!resolvedIds.includes(uid)) {
          resolvedIds.push(uid);
          resolvedNames.push(getContactName(uid));
        }
      } else {
        unknownRecipients.push(token);
      }
    });

    const canAttachMedia = isAuthorizedMediaSender(fromUserId);
    const record = {
      id: `mail-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      fromUserId,
      fromName: fromName || getContactName(fromUserId),
      toUserIds: resolvedIds,
      toNames: resolvedNames,
      unknownRecipients,
      subject: String(subject || "(No Subject)").trim() || "(No Subject)",
      body: String(body || "").trim(),
      imageUrl: canAttachMedia ? String(imageUrl || "").trim() : "",
      videoUrl: canAttachMedia ? String(videoUrl || "").trim() : "",
      replyToId: replyToId || null,
      createdAt: new Date().toISOString(),
      readBy: [fromUserId],
      isSystemBounce: Boolean(isSystemBounce),
    };

    const all = readAllMail();
    all.push(record);
    writeAllMail(all);
    publishBus("mail", { action: "send", record });

    let bounce = null;
    if (
      !isSystemBounce &&
      resolvedIds.length === 0 &&
      unknownRecipients.length > 0
    ) {
      bounce = {
        id: `mail-bounce-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        fromUserId: "system:bounce",
        fromName: "Relay Daemon",
        toUserIds: [fromUserId],
        toNames: [fromName || getContactName(fromUserId)],
        unknownRecipients: [],
        subject: `Re: ${record.subject}`,
        body: `Error sending Mail: Unknown recipient (${unknownRecipients.join(", ")}). The signal dissolved before reaching any known dossier.`,
        imageUrl: "",
        videoUrl: "",
        replyToId: record.id,
        createdAt: new Date(Date.now() + 250).toISOString(),
        readBy: [],
        isSystemBounce: true,
      };
      const updated = readAllMail();
      updated.push(bounce);
      writeAllMail(updated);
      publishBus("mail", { action: "bounce", record: bounce });
    }

    return { record, bounce, unknownRecipients };
  },
  subscribeMail(onUpdate) {
    return subscribeBus("mail", MAIL_KEY, (ev) => {
      onUpdate({
        source: ev.source,
        type: "mail:update",
        action: ev.action,
        record: ev.record,
        storageData: ev.storageData,
      });
    });
  },
  loadMailSeen(userId) {
    if (!userId) return {};
    try {
      const raw = JSON.parse(
        localStorage.getItem(MAIL_SEEN_PREFIX + userId) || "{}",
      );
      return raw && typeof raw === "object" ? raw : {};
    } catch {
      return {};
    }
  },
  saveMailSeen(userId, seenMap) {
    if (!userId) return;
    try {
      localStorage.setItem(MAIL_SEEN_PREFIX + userId, JSON.stringify(seenMap));
    } catch (e) {
      console.warn("Mail seen save failed:", e);
    }
    publishBus("mail_seen", { userId, seen: seenMap });
  },

  // ===== Lore Wiki (Seed-driven, Supabase-ready seam) =====
  loadLoreEntries(viewerUserId) {
    const isAdmin = USERS[viewerUserId]?.role === "admin";
    return readAllLore()
      .filter((e) => isAdmin || e.published !== false)
      .sort(
        (a, b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0),
      );
  },
  isLoreUnread(entry, userId) {
    if (!entry || !userId || entry.published === false) return false;
    const seen = readLoreSeen(userId);
    const seenAt = seen[entry.id];
    if (!seenAt) return true;
    return (
      Date.parse(entry.updatedAt || entry.createdAt || 0) >
      Date.parse(seenAt || 0)
    );
  },
  getRecentlyAddedLore(userId, limit = 8) {
    return this.loadLoreEntries(userId)
      .filter((e) => this.isLoreUnread(e, userId))
      .slice(0, limit);
  },
  getUnreadLoreCount(userId) {
    if (!userId) return 0;
    return this.loadLoreEntries(userId).filter((e) =>
      this.isLoreUnread(e, userId),
    ).length;
  },
  markLoreViewed(entryId, userId) {
    if (!entryId || !userId) return;
    const entry = readAllLore().find((e) => e.id === entryId);
    if (!entry) return;
    const seen = readLoreSeen(userId);
    const stamp =
      entry.updatedAt || entry.createdAt || new Date().toISOString();
    if (seen[entryId] === stamp) return;
    seen[entryId] = stamp;
    writeLoreSeen(userId, seen);
  },
  subscribeLore(onUpdate) {
    return subscribeBus("lore", LORE_KEY, onUpdate);
  },
  subscribeLoreSeen(onUpdate) {
    return subscribeBus("lore_seen", LORE_SEEN_PREFIX, onUpdate);
  },

  // ===== Inventory & Trades (Supabase-ready seam) =====
  loadInventory(userId) {
    const all = readAllInventories();
    if (Array.isArray(all[userId])) {
      return all[userId].map((it, idx) => normalizeInventoryItem(it, idx));
    }
    const defaults = USERS[userId]?.defaults?.items || [];
    const seeded =
      userId === "admin"
        ? cloneItems(ADMIN_STARTER_ITEMS)
        : defaults.map((name, idx) => normalizeInventoryItem(name, idx));
    all[userId] = seeded;
    writeAllInventories(all);
    return cloneItems(seeded);
  },
  saveInventory(userId, items) {
    if (!userId) return;
    const all = readAllInventories();
    all[userId] = items.map((it, idx) => normalizeInventoryItem(it, idx));
    writeAllInventories(all);
  },
  reconcileHomeItemsWithInventory(userId, legacyOrNames = []) {
    const inv = this.loadInventory(userId);
    const names = Array.isArray(legacyOrNames)
      ? legacyOrNames
          .map((x) => (typeof x === "string" ? x : x?.name))
          .filter(Boolean)
      : [];

    let changed = false;
    const invByLowerName = new Map(
      inv.map((it) => [it.name.toLowerCase(), it]),
    );

    for (const name of names) {
      const key = name.toLowerCase();
      if (!invByLowerName.has(key)) {
        const created = normalizeInventoryItem(name, inv.length);
        inv.push(created);
        invByLowerName.set(key, created);
        changed = true;
      } else {
        const existing = invByLowerName.get(key);
        if (!existing.equipped) {
          existing.equipped = true;
          changed = true;
        }
      }
    }

    if (changed) {
      this.saveInventory(userId, inv);
    }

    return inv.filter((it) => it.equipped).map((it) => it.name);
  },
  equipInventoryItem(userId, itemId, equipped = true) {
    const inv = this.loadInventory(userId);
    const next = inv.map((it) =>
      it.id === itemId ? { ...it, equipped: Boolean(equipped) } : it,
    );
    this.saveInventory(userId, next);
    return next.filter((it) => it.equipped).map((it) => it.name);
  },
  subscribeInventory(onUpdate) {
    return subscribeBus("inventory", INVENTORY_KEY, onUpdate);
  },
  loadTrades() {
    return readAllTrades();
  },
  getIncomingTrades(userId) {
    if (!userId) return [];
    return readAllTrades().filter(
      (t) => t.toUserId === userId && t.status === "pending",
    );
  },
  getOutgoingPendingTradeForItem(fromUserId, itemId) {
    return (
      readAllTrades().find(
        (t) =>
          t.fromUserId === fromUserId &&
          t.item?.id === itemId &&
          t.status === "pending",
      ) || null
    );
  },
  createTradeOffer({ fromUserId, toUserId, item }) {
    if (!fromUserId || !toUserId || fromUserId === toUserId || !item?.id) {
      return null;
    }
    const trades = readAllTrades();
    const offer = {
      id: `trd-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      fromUserId,
      fromName: getContactName(fromUserId),
      toUserId,
      toName: getContactName(toUserId),
      item: {
        id: item.id,
        name: item.name,
        rarity: item.rarity || "common",
        type: item.type || "gear",
        description: item.description || "",
      },
      status: "pending",
      createdAt: new Date().toISOString(),
    };
    trades.push(offer);
    writeAllTrades(trades);
    syncUserUnreadInventoryFlag(toUserId);
    return offer;
  },
  cancelTradeOffer(tradeId, actorUserId) {
    const trades = readAllTrades();
    const idx = trades.findIndex(
      (t) =>
        t.id === tradeId &&
        t.fromUserId === actorUserId &&
        t.status === "pending",
    );
    if (idx === -1) return null;
    const removed = trades[idx];
    trades.splice(idx, 1);
    writeAllTrades(trades);
    syncUserUnreadInventoryFlag(removed.toUserId);
    return removed;
  },
  resolveTradeOffer(tradeId, recipientUserId, accept) {
    const trades = readAllTrades();
    const idx = trades.findIndex(
      (t) =>
        t.id === tradeId &&
        t.toUserId === recipientUserId &&
        t.status === "pending",
    );
    if (idx === -1) return null;
    const offer = trades[idx];
    trades.splice(idx, 1);
    writeAllTrades(trades);

    const allInv = readAllInventories();
    const senderItems = Array.isArray(allInv[offer.fromUserId])
      ? cloneItems(allInv[offer.fromUserId])
      : offer.fromUserId === "admin"
        ? cloneItems(ADMIN_STARTER_ITEMS)
        : [];
    const recipientItems = Array.isArray(allInv[offer.toUserId])
      ? cloneItems(allInv[offer.toUserId])
      : offer.toUserId === "admin"
        ? cloneItems(ADMIN_STARTER_ITEMS)
        : [];

    const hasOfferedItem = senderItems.some((it) => it.id === offer.item?.id);
    if (accept && hasOfferedItem) {
      allInv[offer.fromUserId] = senderItems.filter(
        (it) => it.id !== offer.item.id,
      );
      const giftedItem = {
        ...offer.item,
        id: `inv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        equipped: false,
      };
      allInv[offer.toUserId] = [...recipientItems, giftedItem];
      writeAllInventories(allInv);
    }

    syncUserUnreadInventoryFlag(recipientUserId);
    return { offer, accepted: Boolean(accept && hasOfferedItem) };
  },
  subscribeTrades(onUpdate) {
    return subscribeBus("trades", TRADES_KEY, onUpdate);
  },

  // ===== Games (Supabase-ready seam) =====
  loadGameScores(userId) {
    if (!userId) return {};
    try {
      const all = JSON.parse(localStorage.getItem(GAMES_KEY) || "{}");
      return all && typeof all[userId] === "object" ? all[userId] : {};
    } catch {
      return {};
    }
  },
  saveGameHighScore(userId, gameId, score) {
    if (!userId || !gameId) return;
    try {
      const all = JSON.parse(localStorage.getItem(GAMES_KEY) || "{}");
      const userScores =
        all[userId] && typeof all[userId] === "object" ? all[userId] : {};
      const next = Math.max(
        Number(userScores[gameId] || 0),
        Number(score || 0),
      );
      all[userId] = { ...userScores, [gameId]: next };
      localStorage.setItem(GAMES_KEY, JSON.stringify(all));
    } catch (e) {
      console.warn("Game score save failed:", e);
    }
  },
};
