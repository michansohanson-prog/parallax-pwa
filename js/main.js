import { repo, USERS } from "./repo.js";
import { store } from "./store.js";
import { initAuth } from "./auth.js";
import { initNav } from "./nav.js";
import { mountHome } from "./views/home.js";
import { mountChat } from "./views/chat.js";
import { mountInventory } from "./views/inventory.js";
import { mountMail } from "./views/mail.js";
import { mountFriends } from "./views/friends.js";
import { mountMaps } from "./views/maps.js";
import { mountGames } from "./views/games.js";
import { mountLore } from "./views/lore.js";
import { mountPets } from "./views/pets.js";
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
  maps: { title: "MAPS", mount: (r) => mountMaps(r, modalHost) },
  lore: { title: "LORE", mount: (r) => mountLore(r) },
  pets: { title: "PETS", mount: (r) => mountPets(r) },
  friends: { title: "FRIENDS", mount: (r) => mountFriends(r, modalHost) },
  games: { title: "GAMES", mount: (r) => mountGames(r, modalHost) },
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
    route !== "lore" &&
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

repo.subscribeChat((payload) => {
  if (!store.userId) return;
  const pageVisible = document.visibilityState === "visible";
  const onChatPage = store.route === "chat" && pageVisible;

  if (payload?.source === "storage") {
    if (!onChatPage) {
      store.setChatChannelUnread("party", true);
      store.setChatChannelUnread("whispers", true);
    }
    return;
  }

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

  const onSameChannel = onChatPage && store.chatActiveChannel === channel;
  if (!onChatPage || !onSameChannel) {
    store.setChatChannelUnread(channel, true);
  }
});

repo.subscribeMail((payload) => {
  if (!store.userId) return;
  const rec = payload?.record;
  const recipients = Array.isArray(rec?.toUserIds) ? rec.toUserIds : null;

  if (recipients) {
    const watchedIds =
      store.role === "admin"
        ? repo.getAdminManagedPersonaIds(store.userId)
        : [store.userId];
    const matches = recipients.some((id) => watchedIds.includes(id));
    if (!matches) return;
  }

  store.syncMailUnreadFromRepo();
});

repo.subscribeLore(() => {
  if (!store.userId) return;
  store.syncLoreUnreadFromRepo();
});

repo.subscribeLoreSeen((payload) => {
  if (!store.userId || payload?.userId !== store.userId) return;
  store.syncLoreUnreadFromRepo();
});

function syncIncomingTradeBadge() {
  if (!store.userId) return;
  const incoming = repo.getIncomingTrades(store.userId);
  store.setUnread("inventory", incoming.length > 0);
}

repo.subscribeTrades(() => {
  syncIncomingTradeBadge();
});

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
    store.syncLoreUnreadFromRepo();
    renderRoute();
  }
  if (event === "auth" && !store.userId && unmountCurrent) {
    unmountCurrent();
    unmountCurrent = null;
    viewRoot.innerHTML = "";
  }
  if (event === "route") renderRoute();
});

const savedSession = repo.getSession();
if (savedSession && USERS[savedSession]) {
  store.login(savedSession);
}
