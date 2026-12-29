// Persistence seam: localStorage now, Supabase Postgres + Realtime later.
const SESSION_KEY = "parallax.session.v1";
const STATE_PREFIX = "parallax.state.v1:";
const UNREAD_PREFIX = "parallax.unread.v1:";
const CHAT_SEEN_PREFIX = "parallax.chat_seen.v1:";
const CHAT_KEY = "parallax.chat.v1";
const INVENTORY_KEY = "parallax.inventory.v1";
const TRADES_KEY = "parallax.trades.v1";

const BUS_CHANNEL_NAME = "parallax.bus.v1";

export const RARITY_ORDER = {
  common: 1,
  uncommon: 2,
  magic: 3,
  epic: 4,
  legendary: 5,
};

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
      items: ["Emberfang Blade", "Voidweave Cloak", "Starforge Charm"],
    },
  },
  player2: {
    pass: "p2",
    role: "player",
    color: "#ff3ea5",
    defaults: { name: "Vex", level: 1, maxHp: 12, gold: 50, items: [] },
  },
  player3: {
    pass: "p3",
    role: "player",
    color: "#ffcf40",
    defaults: { name: "Lyra", level: 1, maxHp: 10, gold: 50, items: [] },
  },
  player4: {
    pass: "p4",
    role: "player",
    color: "#38bdf8",
    defaults: { name: "Kael", level: 1, maxHp: 14, gold: 50, items: [] },
  },
  player5: {
    pass: "p5",
    role: "player",
    color: "#22c55e",
    defaults: { name: "Nyx", level: 1, maxHp: 11, gold: 50, items: [] },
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
      items: ["Chrono Ledger"],
    },
  },
};

export function getUserColor(userId) {
  if (userId && USERS[userId]?.color) return USERS[userId].color;
  const key = String(userId || "");
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_USER_COLORS[hash % FALLBACK_USER_COLORS.length];
}

// Single multiplexed BroadcastChannel bus (replaces per-domain channels).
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
      onUpdate({ source: "storage", topic });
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
  loadPlayerState(userId) {
    const base = {
      ...USERS[userId].defaults,
      items: [...USERS[userId].defaults.items],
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
      });
    });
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
    const trades = readAllTrades();
    const offer = {
      id: `trd-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      fromUserId,
      fromName: USERS[fromUserId]?.defaults?.name || fromUserId,
      toUserId,
      toName: USERS[toUserId]?.defaults?.name || toUserId,
      item: { ...item },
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

    if (accept) {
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
    return { offer, accepted: Boolean(accept) };
  },
  subscribeTrades(onUpdate) {
    return subscribeBus("trades", TRADES_KEY, onUpdate);
  },
};
