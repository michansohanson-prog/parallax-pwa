import { USERS } from "./repo.js";
import { store } from "./store.js";

export function initAuth(modalHost) {
  const loginView = document.querySelector("#loginView");
  const appView = document.querySelector("#appView");
  const form = document.querySelector("#loginForm");
  const errorEl = document.querySelector("#loginError");
  const logoutBtn = document.querySelector("#logoutBtn");

  let escHandler = null;

  function closeLogoutModal() {
    if (!modalHost) return;
    modalHost.hidden = true;
    modalHost.innerHTML = "";
    if (escHandler) {
      document.removeEventListener("keydown", escHandler);
      escHandler = null;
    }
  }

  function openLogoutModal() {
    if (!modalHost) {
      store.logout();
      return;
    }

    modalHost.innerHTML = `
      <div class="modal__panel" role="dialog" aria-modal="true" aria-labelledby="logoutTitle">
        <h2 class="modal__title" id="logoutTitle">Log Out?</h2>
        <p class="modal__copy">End your current session on this device?</p>
        <div class="modal__actions">
          <button class="modal__cancel" id="logoutCancel" type="button">Cancel</button>
          <button class="modal__confirm" id="logoutConfirm" type="button">Log Out</button>
        </div>
      </div>
    `;
    modalHost.hidden = false;

    const onBackdrop = (e) => {
      if (e.target === modalHost) closeLogoutModal();
    };

    const cleanupAndClose = () => {
      modalHost.removeEventListener("click", onBackdrop);
      closeLogoutModal();
    };

    modalHost.addEventListener("click", onBackdrop);
    modalHost
      .querySelector("#logoutCancel")
      .addEventListener("click", cleanupAndClose);
    modalHost.querySelector("#logoutConfirm").addEventListener("click", () => {
      cleanupAndClose();
      store.logout();
    });

    escHandler = (e) => {
      if (e.key === "Escape") cleanupAndClose();
    };
    document.addEventListener("keydown", escHandler);
  }

  function syncViews() {
    const loggedIn = Boolean(store.userId);
    loginView.hidden = loggedIn;
    appView.hidden = !loggedIn;
    if (!loggedIn) {
      closeLogoutModal();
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

  logoutBtn.addEventListener("click", openLogoutModal);
  store.subscribe((event) => {
    if (event === "auth") syncViews();
  });
  syncViews();
}
