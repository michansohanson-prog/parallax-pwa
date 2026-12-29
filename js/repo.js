// Persistence seam: localStorage now, Supabase Postgres + Realtime later.
const SESSION_KEY = "parallax.session.v1";
const STATE_PREFIX = "parallax.state.v1:";
const CHAT_KEY = "parallax.chat.v1";
const CHAT_CHANNEL_NAME = "parallax.chat.v1";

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

const broadcast =
  typeof BroadcastChannel !== "undefined"
    ? new BroadcastChannel(CHAT_CHANNEL_NAME)
    : null;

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
    };

    all[channel] = [...all[channel], record].slice(-200);
    try {
      localStorage.setItem(CHAT_KEY, JSON.stringify(all));
    } catch (e) {
      console.warn("Chat save failed:", e);
    }

    // Swap this broadcast for Supabase Realtime INSERT/Broadcast later
    broadcast?.postMessage({ type: "chat:update", channel, record });
    return all[channel];
  },
  subscribeChat(onUpdate) {
    const onStorage = (e) => {
      if (e.key === CHAT_KEY) onUpdate({ source: "storage" });
    };
    const onBroadcast = (e) => {
      if (e.data?.type === "chat:update") onUpdate(e.data);
    };

    window.addEventListener("storage", onStorage);
    broadcast?.addEventListener("message", onBroadcast);

    return () => {
      window.removeEventListener("storage", onStorage);
      broadcast?.removeEventListener("message", onBroadcast);
    };
  },
};
