import { LORE_CATEGORIES, repo } from "../repo.js";
import { store } from "../store.js";

function escapeHtml(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function isSafeImageUrl(raw) {
  const s = String(raw || "").trim();
  if (!s) return false;
  if (s.startsWith("https://") || s.startsWith("http://")) return true;
  if (s.startsWith("./") || s.startsWith("../") || s.startsWith("/")) {
    return !s.startsWith("//");
  }
  return false;
}

function categoryMeta(catId) {
  return (
    LORE_CATEGORIES.find((c) => c.id === catId) ||
    LORE_CATEGORIES[LORE_CATEGORIES.length - 1]
  );
}

export function mountLore(root) {
  const isAdmin = store.role === "admin";
  let viewMode = "home"; // "home" | "category" | "detail"
  let activeCategoryId = null;
  let activeEntryId = null;
  let returnViewMode = "home";

  function renderCompactTile(entry) {
    const unread = repo.isLoreUnread(entry, store.userId);
    const cat = categoryMeta(entry.category);
    const draftTag = isAdmin && entry.published === false ? " · DRAFT" : "";
    return `
      <button
        type="button"
        class="loreTile ${unread ? "loreTile--unread" : ""}"
        data-entry-id="${escapeHtml(entry.id)}"
      >
        <div class="loreTile__text">
          <span class="loreTile__title">${escapeHtml(entry.title)}</span>
          <span class="loreTile__subtitle">${escapeHtml(entry.subtitle || cat.label)}${draftTag}</span>
        </div>
        ${unread ? `<span class="chatMsg__badge loreTile__badge" aria-label="Unread lore">!</span>` : ""}
      </button>
    `;
  }

  function openEntry(entryId, fromMode) {
    returnViewMode = fromMode;
    activeEntryId = entryId;
    viewMode = "detail";
    repo.markLoreViewed(entryId, store.userId);
    store.syncLoreUnreadFromRepo();
    render();
  }

  function wireTileClicks() {
    root.querySelectorAll(".loreTile[data-entry-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        openEntry(btn.dataset.entryId, viewMode);
      });
    });
  }

  function renderHome(entries) {
    const recentUnread = entries.filter((e) =>
      repo.isLoreUnread(e, store.userId),
    );

    root.innerHTML = `
      <section class="loreView">
        <div class="loreTopBar">
          <span class="loreTopBar__label">Codex</span>
        </div>

        <div class="loreScroll">
          <section class="loreSection">
            <div class="loreSection__head">
              <h2 class="loreSection__title">Recently Added</h2>
              ${recentUnread.length ? `<span class="chatMsg__badge" aria-hidden="true">!</span>` : ""}
            </div>
            ${
              recentUnread.length
                ? `<div class="loreTileList">${recentUnread.map(renderCompactTile).join("")}</div>`
                : `<p class="loreEmpty">All recent entries viewed.</p>`
            }
          </section>

          <section class="loreSection">
            <h2 class="loreSection__title">Categories</h2>
            <div class="loreCatGrid">
              ${LORE_CATEGORIES.map((cat) => {
                const catEntries = entries.filter((e) => e.category === cat.id);
                const unreadCount = catEntries.filter((e) =>
                  repo.isLoreUnread(e, store.userId),
                ).length;
                return `
                  <button
                    type="button"
                    class="loreCatCard ${unreadCount ? "loreCatCard--unread" : ""}"
                    data-cat-id="${cat.id}"
                  >
                    ${unreadCount ? `<span class="navCard__badge" aria-hidden="true">!</span>` : ""}
                    <span class="loreCatCard__icon" aria-hidden="true">${cat.icon}</span>
                    <span class="loreCatCard__label">${escapeHtml(cat.label)}</span>
                    <span class="loreCatCard__count">${catEntries.length}</span>
                  </button>
                `;
              }).join("")}
            </div>
          </section>
        </div>
      </section>
    `;

    root.querySelectorAll(".loreCatCard").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeCategoryId = btn.dataset.catId;
        viewMode = "category";
        render();
      });
    });

    wireTileClicks();
  }

  function renderCategory(entries) {
    const cat = categoryMeta(activeCategoryId);
    const list = entries.filter((e) => e.category === cat.id);

    root.innerHTML = `
      <section class="loreView">
        <div class="loreTopBar">
          <button type="button" class="friendCard__edit" id="loreBackHome">← Lore</button>
          <span class="loreTopBar__label">${escapeHtml(cat.label)}</span>
        </div>

        <div class="loreScroll">
          ${
            list.length
              ? `<div class="loreTileList">${list.map(renderCompactTile).join("")}</div>`
              : `<p class="loreEmpty">No entries in ${escapeHtml(cat.label)} yet.</p>`
          }
        </div>
      </section>
    `;

    root.querySelector("#loreBackHome").addEventListener("click", () => {
      viewMode = "home";
      activeCategoryId = null;
      render();
    });

    wireTileClicks();
  }

  function renderDetail(entries) {
    const entry = entries.find((e) => e.id === activeEntryId);
    if (!entry) {
      viewMode = "home";
      renderHome(entries);
      return;
    }

    const safeImg = isSafeImageUrl(entry.imageUrl) ? entry.imageUrl : "";
    const backLabel =
      returnViewMode === "category" && activeCategoryId
        ? `← ${categoryMeta(activeCategoryId).label}`
        : "← Lore";

    root.innerHTML = `
      <section class="loreView">
        <div class="loreTopBar">
          <button type="button" class="friendCard__edit" id="loreBackDetail">${escapeHtml(backLabel)}</button>
        </div>

        <div class="loreScroll">
          <article class="loreDetailCard">
            <header class="loreDetailCard__head">
              <span class="loreDetailCard__cat">${escapeHtml(categoryMeta(entry.category).label)}</span>
              <h1 class="loreDetailCard__title">${escapeHtml(entry.title)}</h1>
              ${entry.subtitle ? `<p class="loreDetailCard__subtitle">${escapeHtml(entry.subtitle)}</p>` : ""}
            </header>

            <div class="loreMediaFrame">
              ${
                safeImg
                  ? `<img class="loreMediaFrame__img" src="${escapeHtml(safeImg)}" alt="${escapeHtml(entry.title)}" decoding="async" />`
                  : `<div class="loreMediaFrame__placeholder" aria-label="16:9 image placeholder">
                       <span>16:9 WIDESCREEN ART</span>
                     </div>`
              }
            </div>

            <div class="loreDetailCard__body">${escapeHtml(entry.body || "No entry text yet.")}</div>
          </article>
        </div>
      </section>
    `;

    root.querySelector("#loreBackDetail").addEventListener("click", () => {
      viewMode = returnViewMode === "category" ? "category" : "home";
      render();
    });
  }

  function render() {
    const entries = repo.loadLoreEntries(store.userId);
    if (viewMode === "detail") renderDetail(entries);
    else if (viewMode === "category") renderCategory(entries);
    else renderHome(entries);
  }

  const unsubLore = repo.subscribeLore(() => {
    store.syncLoreUnreadFromRepo();
    render();
  });
  const unsubSeen = repo.subscribeLoreSeen((payload) => {
    if (payload?.userId === store.userId) {
      store.syncLoreUnreadFromRepo();
      if (viewMode !== "detail") render();
    }
  });

  store.syncLoreUnreadFromRepo();
  render();

  return () => {
    unsubLore();
    unsubSeen();
  };
}
