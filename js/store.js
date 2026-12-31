import { USERS, repo } from "./repo.js";

const listeners = new Set();

function normalizeUnread(raw) {
  if (!raw || typeof raw !== "object") return {};
  const next = { ...raw };
  if (typeof next.chat === "boolean") {
    next.chat = next.chat ? { party: true, whispers: true } : {};
  } else if (next.chat && typeof next.chat === "object") {
    next.chat = { ...next.chat };
  } else if (next.chat != null) {
    next.chat = {};
  }
  return next;
}

export function isRouteUnread(unread, route) {
  const entry = unread?.[route];
  if (!entry) return false;
  if (typeof entry === "object") return Object.values(entry).some(Boolean);
  return Boolean(entry);
}

export function isChatChannelUnread(unread, channel) {
  const entry = unread?.chat;
  if (!entry) return false;
  if (typeof entry === "object") return Boolean(entry[channel]);
  return Boolean(entry);
}

export const store = {
  userId: null,
  role: "player",
  route: "home",
  player: null,
  unread: {},
  chatActiveChannel: null,
  mailActiveFolder: null,
  mailPersonaId: null,

  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  emit(event, payload) {
    listeners.forEach((fn) => fn(event, payload));
  },
  login(userId) {
    const cfg = USERS[userId];
    if (!cfg) return false;
    this.userId = userId;
    this.role = cfg.role;
    this.route = "home";
    this.chatActiveChannel = null;
    this.mailActiveFolder = null;
    this.mailPersonaId = userId;
    this.player = repo.loadPlayerState(userId);
    this.unread = normalizeUnread(repo.loadUnread(userId));
    repo.setSession(userId);
    this.emit("auth", { userId, role: this.role });
    this.emit("unread", this.unread);
    return true;
  },
  logout() {
    this.userId = null;
    this.role = "player";
    this.route = "home";
    this.chatActiveChannel = null;
    this.mailActiveFolder = null;
    this.mailPersonaId = null;
    this.player = null;
    this.unread = {};
    repo.setSession(null);
    this.emit("auth", null);
    this.emit("unread", this.unread);
  },
  updatePlayer(patch) {
    if (!this.userId || !this.player) return;
    this.player = { ...this.player, ...patch };
    repo.savePlayerState(this.userId, this.player);
    this.emit("player", this.player);
  },
  setRoute(route) {
    this.route = route;
    if (route !== "chat") this.chatActiveChannel = null;
    if (route !== "mail") this.mailActiveFolder = null;
    if (
      route !== "chat" &&
      route !== "inventory" &&
      route !== "mail" &&
      route !== "lore" &&
      this.unread[route]
    ) {
      this.clearUnread(route);
    }
    this.emit("route", route);
  },
  setChatActiveChannel(channel) {
    this.chatActiveChannel = channel;
    this.emit("chatChannel", channel);
  },
  setMailActiveFolder(folder) {
    this.mailActiveFolder = folder;
    this.emit("mailFolder", folder);
  },
  setMailPersona(personaId) {
    if (this.role !== "admin") {
      this.mailPersonaId = this.userId;
      return;
    }
    this.mailPersonaId = personaId || this.userId;
    this.emit("mailPersona", this.mailPersonaId);
  },
  setUnread(route, value = true) {
    if (!this.userId) return;
    const current = normalizeUnread(this.unread);
    if (Boolean(current[route]) === Boolean(value)) return;
    current[route] = Boolean(value);
    this.unread = current;
    repo.saveUnread(this.userId, this.unread);
    this.emit("unread", this.unread);
  },
  syncMailUnreadFromRepo() {
    if (!this.userId) return;
    const count =
      this.role === "admin"
        ? repo.getAggregateUnreadMailCount(this.userId)
        : repo.getUnreadMailCount(this.userId);
    this.setUnread("mail", count > 0);
  },
  syncLoreUnreadFromRepo() {
    if (!this.userId) return;
    const count = repo.getUnreadLoreCount(this.userId);
    this.setUnread("lore", count > 0);
  },
  setChatChannelUnread(channel, value = true) {
    if (!this.userId || (channel !== "party" && channel !== "whispers")) return;
    const current = normalizeUnread(this.unread);
    const chatMap = { ...(current.chat || {}) };
    if (Boolean(chatMap[channel]) === Boolean(value)) return;
    if (value) chatMap[channel] = true;
    else delete chatMap[channel];
    current.chat = chatMap;
    this.unread = current;
    repo.saveUnread(this.userId, this.unread);
    this.emit("unread", this.unread);
  },
  clearUnread(route) {
    if (!this.userId || !this.unread[route]) return;
    const next = normalizeUnread(this.unread);
    delete next[route];
    this.unread = next;
    repo.saveUnread(this.userId, this.unread);
    this.emit("unread", this.unread);
  },
  clearChatChannelUnread(channel) {
    this.setChatChannelUnread(channel, false);
  },
  syncUnreadFromStorage(userId, nextUnread) {
    if (!this.userId || userId !== this.userId) return;
    this.unread = normalizeUnread(nextUnread);
    this.emit("unread", this.unread);
  },
  hasAnyUnread() {
    return Object.keys(this.unread || {}).some((route) =>
      isRouteUnread(this.unread, route),
    );
  },
};
