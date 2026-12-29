// Persistence seam: localStorage now, Supabase Postgres + Realtime later.
const SESSION_KEY = "parallax.session.v1";
const STATE_PREFIX = "parallax.state.v1:";
const CHAT_KEY = "parallax.chat.v1";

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
  loadMessages(channel) {
    try {
      const all = JSON.parse(localStorage.getItem(CHAT_KEY) || "{}");
      return Array.isArray(all[channel]) ? all[channel] : [];
    } catch {
      return [];
    }
  },
  appendMessage(channel, msg) {
    try {
      const all = JSON.parse(localStorage.getItem(CHAT_KEY) || "{}");
      const list = Array.isArray(all[channel]) ? all[channel] : [];
      list.push(msg);
      all[channel] = list.slice(-200);
      localStorage.setItem(CHAT_KEY, JSON.stringify(all));
      return all[channel];
    } catch (e) {
      console.warn("Chat save failed:", e);
      return [];
    }
  },
};
