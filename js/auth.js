import { USERS } from "./repo.js";
import { store } from "./store.js";

export function initAuth() {
  const loginView = document.querySelector("#loginView");
  const appView = document.querySelector("#appView");
  const form = document.querySelector("#loginForm");
  const errorEl = document.querySelector("#loginError");
  const logoutBtn = document.querySelector("#logoutBtn");

  function syncViews() {
    const loggedIn = Boolean(store.userId);
    loginView.hidden = loggedIn;
    appView.hidden = !loggedIn;
    if (!loggedIn) {
      errorEl.hidden = true;
      form.reset();
    }
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const user = document
      .querySelector("#loginUser")
      .value.trim()
      .toLowerCase();
    const pass = document.querySelector("#loginPass").value;
    if (!USERS[user] || USERS[user].pass !== pass) {
      errorEl.textContent = "Invalid username or password.";
      errorEl.hidden = false;
      return;
    }
    store.login(user);
  });

  logoutBtn.addEventListener("click", () => store.logout());
  store.subscribe((event) => {
    if (event === "auth") syncViews();
  });
  syncViews();
}
