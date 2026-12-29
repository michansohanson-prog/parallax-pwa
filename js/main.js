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
  const spec = ROUTES[route];
  topbarTitle.textContent = spec ? spec.title : route.toUpperCase();
  unmountCurrent = spec
    ? spec.mount(viewRoot)
    : mountPlaceholder(viewRoot, route);
}

initAuth(modalHost);
initNav();

store.subscribe((event) => {
  if (event === "auth" && store.userId) renderRoute();
  if (event === "route") renderRoute();
});

const savedSession = repo.getSession();
if (savedSession && USERS[savedSession]) {
  store.login(savedSession);
}
