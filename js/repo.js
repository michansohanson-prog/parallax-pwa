// Persistence seam: localStorage now, Supabase Postgres + Realtime later.
const SESSION_KEY = "parallax.session.v1";
const STATE_PREFIX = "parallax.state.v1:";
const UNREAD_PREFIX = "parallax.unread.v1:";
const CHAT_SEEN_PREFIX = "parallax.chat_seen.v1:";
const CHAT_KEY = "parallax.chat.v1";
const INVENTORY_KEY = "parallax.inventory.v1";
const TRADES_KEY = "parallax.trades.v1";

const CHAT_CHANNEL_NAME = "parallax.chat.v1";
const UNREAD_CHANNEL_NAME = "parallax.unread.v1";
const CHAT_SEEN_CHANNEL_NAME = "parallax.chat_seen.v1";
const INVENTORY_CHANNEL_NAME = "parallax.inventory.v1";
const TRADES_CHANNEL_NAME = "parallax.trades.v1";

export const RARITY_ORDER = {
  common: 1,
  uncommon: 2,
  magic: 3,
  epic: 4,
  legendary: 5,
};

const ADMIN_STARTER_ITEMS = [
  {
    id: "inv-admin-1",
    name: "Worn Torch",
    rarity: "common",
    type: "consumables",
    description: "Smells of tallow; buys thirty minutes of honest light.",
  },
  {
    id: "inv-admin-2",
    name: "Wayfinder Cloak",
    rarity: "uncommon",
    type: "gear",
    description:
      "Sheds drizzle and keeps the hood from slipping in crosswinds.",
  },
  {
    id: "inv-admin-3",
    name: "Pulsewire Vial",
    rarity: "magic",
    type: "consumables",
    description:
      "Fizzing azure draught that knits hairline fractures on contact.",
  },
  {
    id: "inv-admin-4",
    name: "Nightglass Aegis",
    rarity: "epic",
    type: "gear",
    description: "Faceted obsidian buckler that bends stray hexes off-angle.",
  },
  {
    id: "inv-admin-5",
    name: "Crown of Tides",
    rarity: "legendary",
    type: "artifacts",
    description:
      "Hums with barometric pressure; answers only to a sworn ledger.",
  },
];

export const USERS = {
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

function makeChannel(name) {
  return typeof BroadcastChannel !== "undefined"
    ? new BroadcastChannel(name)
    : null;
}

const chatBroadcast = makeChannel(CHAT_CHANNEL_NAME);
const unreadBroadcast = makeChannel(UNREAD_CHANNEL_NAME);
const chatSeenBroadcast = makeChannel(CHAT_SEEN_CHANNEL_NAME);
const inventoryBroadcast = makeChannel(INVENTORY_CHANNEL_NAME);
const tradesBroadcast = makeChannel(TRADES_CHANNEL_NAME);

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
  inventoryBroadcast?.postMessage({ type: "inventory:update" });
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
  tradesBroadcast?.postMessage({ type: "trades:update" });
}

function cloneItems(items) {
  return items.map((item) => ({ ...item }));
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
      if (raw) return { ...base, ...JSON.parse(raw) };
    } catch (e) {
      console.warn("State load failed:", e);
    }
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
    unreadBroadcast?.postMessage({
      type: "unread:update",
      userId,
      unread: unreadMap,
    });
  },
  subscribeUnread(onUpdate) {
    const onStorage = (e) => {
      if (e.key && e.key.startsWith(UNREAD_PREFIX)) {
        const userId = e.key.slice(UNREAD_PREFIX.length);
        let unread = {};
        try {
          unread = e.newValue ? JSON.parse(e.newValue) : {};
        } catch {
          unread = {};
        }
        onUpdate({ source: "storage", type: "unread:update", userId, unread });
      }
    };
    const onBroadcast = (e) => {
      if (e.data?.type === "unread:update") {
        onUpdate({ source: "broadcast", ...e.data });
      }
    };
    window.addEventListener("storage", onStorage);
    unreadBroadcast?.addEventListener("message", onBroadcast);
    return () => {
      window.removeEventListener("storage", onStorage);
      unreadBroadcast?.removeEventListener("message", onBroadcast);
    };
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
    chatSeenBroadcast?.postMessage({
      type: "chat_seen:update",
      userId,
      seen: seenMap,
    });
  },
  subscribeChatSeen(onUpdate) {
    const onStorage = (e) => {
      if (e.key && e.key.startsWith(CHAT_SEEN_PREFIX)) {
        const userId = e.key.slice(CHAT_SEEN_PREFIX.length);
        let seen = {};
        try {
          seen = e.newValue ? JSON.parse(e.newValue) : {};
        } catch {
          seen = {};
        }
        onUpdate({ source: "storage", type: "chat_seen:update", userId, seen });
      }
    };
    const onBroadcast = (e) => {
      if (e.data?.type === "chat_seen:update") {
        onUpdate({ source: "broadcast", ...e.data });
      }
    };
    window.addEventListener("storage", onStorage);
    chatSeenBroadcast?.addEventListener("message", onBroadcast);
    return () => {
      window.removeEventListener("storage", onStorage);
      chatSeenBroadcast?.removeEventListener("message", onBroadcast);
    };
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
    chatBroadcast?.postMessage({ type: "chat:update", channel, record });
    return all[channel];
  },
  subscribeChat(onUpdate) {
    const onStorage = (e) => {
      if (e.key === CHAT_KEY)
        onUpdate({ source: "storage", type: "chat:update" });
    };
    const onBroadcast = (e) => {
      if (e.data?.type === "chat:update")
        onUpdate({ source: "broadcast", ...e.data });
    };
    window.addEventListener("storage", onStorage);
    chatBroadcast?.addEventListener("message", onBroadcast);
    return () => {
      window.removeEventListener("storage", onStorage);
      chatBroadcast?.removeEventListener("message", onBroadcast);
    };
  },

  // ===== Inventory & Trades (Supabase-ready seam) =====
  loadInventory(userId) {
    const all = readAllInventories();
    if (Array.isArray(all[userId])) return cloneItems(all[userId]);
    if (userId === "admin") {
      const seeded = cloneItems(ADMIN_STARTER_ITEMS);
      all.admin = seeded;
      writeAllInventories(all);
      return cloneItems(seeded);
    }
    return [];
  },
  saveInventory(userId, items) {
    const all = readAllInventories();
    all[userId] = cloneItems(items);
    writeAllInventories(all);
  },
  subscribeInventory(onUpdate) {
    const onStorage = (e) => {
      if (e.key === INVENTORY_KEY) onUpdate({ source: "storage" });
    };
    const onBroadcast = (e) => {
      if (e.data?.type === "inventory:update")
        onUpdate({ source: "broadcast" });
    };
    window.addEventListener("storage", onStorage);
    inventoryBroadcast?.addEventListener("message", onBroadcast);
    return () => {
      window.removeEventListener("storage", onStorage);
      inventoryBroadcast?.removeEventListener("message", onBroadcast);
    };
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
      };
      allInv[offer.toUserId] = [...recipientItems, giftedItem];
      writeAllInventories(allInv);
    }

    return { offer, accepted: Boolean(accept) };
  },
  subscribeTrades(onUpdate) {
    const onStorage = (e) => {
      if (e.key === TRADES_KEY) onUpdate({ source: "storage" });
    };
    const onBroadcast = (e) => {
      if (e.data?.type === "trades:update") onUpdate({ source: "broadcast" });
    };
    window.addEventListener("storage", onStorage);
    tradesBroadcast?.addEventListener("message", onBroadcast);
    return () => {
      window.removeEventListener("storage", onStorage);
      tradesBroadcast?.removeEventListener("message", onBroadcast);
    };
  },
};
