import { store, isRouteUnread } from "./store.js";

export function initNav() {
  const overlay = document.querySelector("#navOverlay");
  const navBtn = document.querySelector("#navBtn");
  const closeBtn = document.querySelector("#navClose");
  const cards = Array.from(overlay.querySelectorAll(".navCard[data-page]"));

  const navBadge = document.createElement("span");
  navBadge.className = "navBtn__badge";
  navBadge.textContent = "!";
  navBadge.hidden = true;
  navBadge.setAttribute("aria-hidden", "true");
  navBtn.appendChild(navBadge);

  const cardBadges = new Map();
  cards.forEach((card) => {
    const badge = document.createElement("span");
    badge.className = "navCard__badge";
    badge.textContent = "!";
    badge.hidden = true;
    badge.setAttribute("aria-hidden", "true");
    card.appendChild(badge);
    cardBadges.set(card.dataset.page, badge);
  });

  function syncBadges() {
    const unread = store.unread || {};
    const anyUnread = Object.keys(unread).some((route) =>
      isRouteUnread(unread, route),
    );

    navBadge.hidden = !anyUnread;
    navBtn.classList.toggle("navBtn--unread", anyUnread);

    cards.forEach((card) => {
      const page = card.dataset.page;
      const flagged = isRouteUnread(unread, page);
      card.classList.toggle("navCard--unread", flagged);
      const badge = cardBadges.get(page);
      if (badge) badge.hidden = !flagged;
    });
  }

  function setOpen(open) {
    overlay.hidden = !open;
    navBtn.setAttribute("aria-expanded", String(open));
    if (open) syncBadges();
  }

  const onKeyDown = (e) => {
    if (e.key === "Escape" && !overlay.hidden) setOpen(false);
  };

  navBtn.addEventListener("click", () => setOpen(true));
  closeBtn.addEventListener("click", () => setOpen(false));
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) setOpen(false);
  });

  cards.forEach((card) => {
    card.addEventListener("click", () => {
      store.setRoute(card.dataset.page);
      setOpen(false);
    });
  });

  document.addEventListener("keydown", onKeyDown);

  const unsub = store.subscribe((event) => {
    if (event === "unread" || event === "auth") syncBadges();
  });

  syncBadges();

  return {
    isOpen: () => !overlay.hidden,
    close: () => setOpen(false),
    destroy: () => {
      document.removeEventListener("keydown", onKeyDown);
      unsub();
    },
  };
}
