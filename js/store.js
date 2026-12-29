import { USERS, repo } from "./repo.js";

const listeners = new Set();

export const store = {
  userId: null,
  role: "player",
  route: "home",
  player: null,

  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  emit(event, payload) {
    listeners.forEach((fn) => fn(event, payload));
  },
  login(userId) {
    this.userId = userId;
    this.role = USERS[userId].role;
    this.route = "home";
    this.player = repo.loadPlayerState(userId);
    repo.setSession(userId);
    this.emit("auth", { userId, role: this.role });
  },
  logout() {
    this.userId = null;
    this.role = "player";
    this.route = "home";
    this.player = null;
    repo.setSession(null);
    this.emit("auth", null);
  },
  updatePlayer(patch) {
    this.player = { ...this.player, ...patch };
    repo.savePlayerState(this.userId, this.player);
    this.emit("player", this.player);
  },
  setRoute(route) {
    this.route = route;
    this.emit("route", route);
  },
};
