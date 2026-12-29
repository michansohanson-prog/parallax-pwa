import { store } from "./store.js";

export function initNav() {
  const overlay = document.querySelector("#navOverlay");
  const navBtn = document.querySelector("#navBtn");
  const closeBtn = document.querySelector("#navClose");

  function setOpen(open) {
    overlay.hidden = !open;
    navBtn.setAttribute("aria-expanded", String(open));
  }

  navBtn.addEventListener("click", () => setOpen(true));
  closeBtn.addEventListener("click", () => setOpen(false));
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) setOpen(false);
  });

  overlay.querySelectorAll(".navCard[data-page]").forEach((card) => {
    card.addEventListener("click", () => {
      store.setRoute(card.dataset.page);
      setOpen(false);
    });
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !overlay.hidden) setOpen(false);
  });

  return { isOpen: () => !overlay.hidden, close: () => setOpen(false) };
}
