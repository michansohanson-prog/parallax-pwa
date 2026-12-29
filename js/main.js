import { repo, USERS } from "./repo.js";
import { store } from "./store.js";
import { initAuth } from "./auth.js";
import { initNav } from "./nav.js";
import { mountHome } from "./views/home.js";
import { mountChat } from "./views/chat.js";
import { mountInventory } from "./views/inventory.js";
import { mountMail } from "./views/mail.js";
import { mountPlaceholder } from "./views/placeholder.js";

const viewRoot = document.querySelector("#viewRoot");
const modalHost = document.querySelector("#modalHost");
const topbarTitle = document.querySelector("#topbarTitle");

let unmountCurrent = null;

const ROUTES = {
  home: { title: "HOME", mount: (r) => mountHome(r, modalHost) },
  chat: { title: "CHAT", mount: (r) => mountChat(r) },
  inventory: {
    title: "INVENTORY",
    mount: (r) => mountInventory(r, modalHost),
  },
  mail: { title: "MAIL", mount: (r) => mountMail(r, modalHost) },
};

function renderRoute() {
  if (!store.userId) return;
  if (unmountCurrent) {
    unmountCurrent();
    unmountCurrent = null;
  }
  const route = store.route;
  if (
    route !== "chat" &&
    route !== "inventory" &&
    route !== "mail" &&
    store.unread[route]
  ) {
    store.clearUnread(route);
  }
  const spec = ROUTES[route];
  topbarTitle.textContent = spec ? spec.title : route.toUpperCase();
  unmountCurrent = spec
    ? spec.mount(viewRoot)
    : mountPlaceholder(viewRoot, route);
}

initAuth(modalHost);
initNav();

repo.subscribeUnread((payload) => {
  if (!store.userId || payload?.userId !== store.userId) return;
  store.syncUnreadFromStorage(payload.userId, payload.unread);
});

// Global incoming-message watcher
repo.subscribeChat((payload) => {
  if (!store.userId) return;
  const record = payload?.record;
  if (!record || record.userId === store.userId) return;

  const channel = record.channel;
  if (channel !== "party" && channel !== "whispers") return;
  if (channel === "whispers") {
    const isRecipient = Array.isArray(record.participants)
      ? record.participants.includes(store.userId)
      : record.toUserId === store.userId;
    if (!isRecipient) return;
  }

  const pageVisible = document.visibilityState === "visible";
  const onChatPage = store.route === "chat" && pageVisible;
  const onSameChannel = onChatPage && store.chatActiveChannel === channel;

  if (!onChatPage || !onSameChannel) {
    store.setChatChannelUnread(channel, true);
    if (!onChatPage) store.clearUnread("home");
  }
});

// Global incoming-mail watcher (persists until unread mail is actually read)
repo.subscribeMail((payload) => {
  if (!store.userId) return;
  const rec = payload?.record;
  const isRecipient = Array.isArray(rec?.toUserIds)
    ? rec.toUserIds.includes(store.userId)
    : true;
  if (!isRecipient) return;

  store.syncMailUnreadFromRepo();
});

// Global incoming-trade watcher (lights up nav button + Inventory tile `!`)
function syncIncomingTradeBadge() {
  if (!store.userId) return;
  const incoming = repo.getIncomingTrades(store.userId);
  store.setUnread("inventory", incoming.length > 0);
}

repo.subscribeTrades(() => {
  syncIncomingTradeBadge();
});

// Keep Home's equipped item names aligned with structured inventory records
repo.subscribeInventory(() => {
  if (!store.userId || !store.player) return;
  const equippedNames = repo
    .loadInventory(store.userId)
    .filter((it) => it.equipped)
    .map((it) => it.name);
  store.updatePlayer({ items: equippedNames });
});

store.subscribe((event) => {
  if (event === "auth" && store.userId) {
    syncIncomingTradeBadge();
    store.syncMailUnreadFromRepo();
    renderRoute();
  }
  if (event === "route") renderRoute();
});

const savedSession = repo.getSession();
if (savedSession && USERS[savedSession]) {
  store.login(savedSession);
}
