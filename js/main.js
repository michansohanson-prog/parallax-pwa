import { repo, USERS } from "./repo.js";
import { store } from "./store.js";
import { initAuth } from "./auth.js";
import { initNav } from "./nav.js";
import { mountHome } from "./views/home.js";
import { mountChat } from "./views/chat.js";
import { mountPlaceholder } from "./views/placeholder.js";

const viewRoot = document.querySelector("#viewRoot");
const modalHost = document.querySelector("#modalHost");
const topbarTitle = document.querySelector("#topbarTitle");

let unmountCurrent = null;

const ROUTES = {
  home: { title: "HOME", mount: (r) => mountHome(r, modalHost) },
  chat: { title: "CHAT", mount: (r) => mountChat(r) },
};

function renderRoute() {
  if (!store.userId) return;
  if (unmountCurrent) {
    unmountCurrent();
    unmountCurrent = null;
  }
  const route = store.route;
  if (route !== "chat" && store.unread[route]) {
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

// Keep unread badges synced across tabs for the active user
repo.subscribeUnread((payload) => {
  if (!store.userId || payload?.userId !== store.userId) return;
  store.syncUnreadFromStorage(payload.userId, payload.unread);
});

// Global incoming-message watcher (works off-screen; swap for Supabase Realtime later)
repo.subscribeChat((payload) => {
  if (!store.userId) return;
  const record = payload?.record;
  if (!record) return;

  // Ignore messages authored by the active user
  if (record.userId === store.userId) return;

  // For whispers, only flag recipients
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

  // Only flag the nav button when NOT actively viewing Chat
  if (!onChatPage) {
    store.setChatChannelUnread(channel, true);
  } else if (!onSameChannel) {
    // On Chat, different channel: flag tab only (never nav button)
    store.setChatChannelUnread(channel, true);
    store.clearUnread("home");
  }
});

store.subscribe((event) => {
  if (event === "auth" && store.userId) renderRoute();
  if (event === "route") renderRoute();
});

const savedSession = repo.getSession();
if (savedSession && USERS[savedSession]) {
  store.login(savedSession);
}
