import { USERS, RARITY_ORDER, repo, getUserColor } from "../repo.js";
import { store } from "../store.js";
import { createUserSelect } from "../ui/userSelect.js";

const SORT_OPTIONS = [
  { id: "rarity", label: "Rarity" },
  { id: "type", label: "Type" },
  { id: "alpha", label: "A–Z" },
];

const TYPE_ORDER = {
  consumables: 1,
  gear: 2,
  artifacts: 3,
};

function formatRarity(rarity) {
  return (rarity || "common").toUpperCase();
}

function formatType(type) {
  return type ? type[0].toUpperCase() + type.slice(1) : "Gear";
}

function sortItems(items, sortBy) {
  const copy = [...items];
  if (sortBy === "rarity") {
    copy.sort(
      (a, b) =>
        (RARITY_ORDER[b.rarity] || 0) - (RARITY_ORDER[a.rarity] || 0) ||
        a.name.localeCompare(b.name),
    );
  } else if (sortBy === "type") {
    copy.sort(
      (a, b) =>
        (TYPE_ORDER[a.type] || 99) - (TYPE_ORDER[b.type] || 99) ||
        a.name.localeCompare(b.name),
    );
  } else {
    copy.sort((a, b) => a.name.localeCompare(b.name));
  }
  return copy;
}

function renderItemCardHTML(item, extraClass = "") {
  const rarity = item.rarity || "common";
  return `
    <div class="invCard invCard--${rarity} ${extraClass}">
      <div class="invCard__top">
        <span class="invCard__title">${escapeHtml(item.name)}</span>
        <span class="invCard__rank">${formatRarity(rarity)}</span>
      </div>
      <div class="invCard__meta">${formatType(item.type)}</div>
      <p class="invCard__desc">${escapeHtml(item.description || "")}</p>
    </div>
  `;
}

function identityHTML(userId, label) {
  const color = getUserColor(userId);
  return `<span class="userIdentity" data-user-id="${escapeHtml(userId || "")}" style="--user-color:${color}">${escapeHtml(label)}</span>`;
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function mountInventory(root, modalHost) {
  let sortBy = "rarity";
  let selectedId = null;
  let activeOfferIndex = 0;
  let modalEscHandler = null;
  let activeSelectDestroy = null;

  root.innerHTML = `
    <section class="invView">
      <div class="invToolbar">
        <div class="invSorts" role="group" aria-label="Sort items">
          ${SORT_OPTIONS.map(
            (s) => `
            <button class="invSortBtn ${s.id === sortBy ? "invSortBtn--active" : ""}" type="button" data-sort="${s.id}">
              ${s.label}
            </button>
          `,
          ).join("")}
        </div>
        <button class="invTradeReqBtn" id="tradeReqBtn" type="button" hidden>
          Trade Request <span class="invTradeReqBtn__badge" id="tradeReqCount">0</span>
        </button>
      </div>

      <div class="invList" id="invList"></div>

      <div class="invStickyBar" id="invStickyBar" hidden>
        <div class="invStickyBar__name" id="invSelectedName">Select an item</div>
        <div class="invStickyBar__actions" id="invActions"></div>
      </div>
    </section>
  `;

  const listEl = root.querySelector("#invList");
  const stickyBar = root.querySelector("#invStickyBar");
  const selectedNameEl = root.querySelector("#invSelectedName");
  const actionsEl = root.querySelector("#invActions");
  const tradeReqBtn = root.querySelector("#tradeReqBtn");
  const tradeReqCountEl = root.querySelector("#tradeReqCount");

  function closeModal() {
    activeOfferIndex = 0;
    if (activeSelectDestroy) {
      activeSelectDestroy();
      activeSelectDestroy = null;
    }
    if (!modalHost) return;
    modalHost.hidden = true;
    modalHost.innerHTML = "";
    if (modalEscHandler) {
      document.removeEventListener("keydown", modalEscHandler);
      modalEscHandler = null;
    }
  }

  function openModal(html, wireFn) {
    if (!modalHost) return;
    modalHost.innerHTML = `<div class="modal__panel" role="dialog" aria-modal="true">${html}</div>`;
    modalHost.hidden = false;

    const onBackdrop = (e) => {
      if (e.target === modalHost) cleanup();
    };
    const cleanup = () => {
      modalHost.removeEventListener("click", onBackdrop);
      closeModal();
    };

    modalHost.addEventListener("click", onBackdrop);
    modalEscHandler = (e) => {
      if (e.key === "Escape") cleanup();
    };
    document.addEventListener("keydown", modalEscHandler);
    wireFn(cleanup);
  }

  function syncTradeRequestButton() {
    const incoming = repo.getIncomingTrades(store.userId);
    const count = incoming.length;
    tradeReqBtn.hidden = count === 0;
    if (tradeReqCountEl) tradeReqCountEl.textContent = String(count);
    store.setUnread("inventory", count > 0);
  }

  function openConsumeModal(item) {
    openModal(
      `
        <h2 class="modal__title">Consume Item?</h2>
        <p class="modal__copy">Permanently consume <strong>${escapeHtml(item.name)}</strong>?</p>
        <div class="modal__actions">
          <button class="modal__cancel" id="mCancel" type="button">Cancel</button>
          <button class="modal__confirm" id="mConfirm" type="button">Consume</button>
        </div>
      `,
      (cleanup) => {
        modalHost.querySelector("#mCancel").addEventListener("click", cleanup);
        modalHost.querySelector("#mConfirm").addEventListener("click", () => {
          const items = repo
            .loadInventory(store.userId)
            .filter((i) => i.id !== item.id);
          repo.saveInventory(store.userId, items);
          if (selectedId === item.id) selectedId = null;
          cleanup();
          render();
        });
      },
    );
  }

  function openGiftModal(item) {
    const targets = Object.entries(USERS)
      .filter(([id]) => id !== store.userId)
      .map(([id, cfg]) => ({
        id,
        label: cfg.defaults?.name || id,
        color: cfg.color || getUserColor(id),
      }));

    openModal(
      `
        <h2 class="modal__title">Gift Item</h2>
        <p class="modal__copy">Who should receive <strong>${escapeHtml(item.name)}</strong>?</p>
        <div id="giftTargetSlot"></div>
        <div class="modal__actions">
          <button class="modal__cancel" id="mCancel" type="button">Cancel</button>
          <button class="modal__confirm" id="mConfirm" type="button">Send Offer</button>
        </div>
      `,
      (cleanup) => {
        const giftSelect = createUserSelect({
          id: "giftTarget",
          className: "invGiftSelect",
          ariaLabel: "Gift recipient",
          options: targets,
          value: targets[0]?.id || "",
        });
        activeSelectDestroy = giftSelect.destroy;
        modalHost
          .querySelector("#giftTargetSlot")
          .replaceChildren(giftSelect.element);

        modalHost.querySelector("#mCancel").addEventListener("click", cleanup);
        modalHost.querySelector("#mConfirm").addEventListener("click", () => {
          const toUserId = giftSelect.getValue();
          if (!toUserId) return;
          repo.createTradeOffer({
            fromUserId: store.userId,
            toUserId,
            item,
          });
          cleanup();
          render();
        });
      },
    );
  }

  function openTradeRequestsModal() {
    const incoming = repo.getIncomingTrades(store.userId);
    if (!incoming.length) {
      activeOfferIndex = 0;
      syncTradeRequestButton();
      return;
    }
    if (activeOfferIndex >= incoming.length) activeOfferIndex = 0;
    const offer = incoming[activeOfferIndex];

    openModal(
      `
        <h2 class="modal__title">Trade Request</h2>
        <p class="modal__copy">${identityHTML(offer.fromUserId, offer.fromName)} is offering you:</p>
        ${renderItemCardHTML(offer.item, "invCard--modal")}
        <div class="modal__actions">
          <button class="modal__cancel" id="mRefuse" type="button">Refuse</button>
          <button class="modal__confirm" id="mConfirm" type="button">Confirm</button>
        </div>
      `,
      (cleanup) => {
        modalHost.querySelector("#mRefuse").addEventListener("click", () => {
          repo.resolveTradeOffer(offer.id, store.userId, false);
          cleanup();
          syncTradeRequestButton();
          render();
        });
        modalHost.querySelector("#mConfirm").addEventListener("click", () => {
          repo.resolveTradeOffer(offer.id, store.userId, true);
          cleanup();
          syncTradeRequestButton();
          render();
        });
      },
    );
  }

  function renderStickyBar(items) {
    const selected = items.find((i) => i.id === selectedId) || null;
    if (!selected) {
      stickyBar.hidden = true;
      actionsEl.innerHTML = "";
      return;
    }

    const pendingOffer = repo.getOutgoingPendingTradeForItem(
      store.userId,
      selected.id,
    );

    stickyBar.hidden = false;
    selectedNameEl.textContent = selected.name;

    if (pendingOffer) {
      actionsEl.innerHTML = `
        <span class="invPendingTag">Pending → ${identityHTML(pendingOffer.toUserId, pendingOffer.toName)}</span>
        <button class="invActionBtn invActionBtn--cancel" id="cancelTradeBtn" type="button">Cancel Trade</button>
      `;
      actionsEl
        .querySelector("#cancelTradeBtn")
        .addEventListener("click", () => {
          repo.cancelTradeOffer(pendingOffer.id, store.userId);
          render();
        });
    } else {
      actionsEl.innerHTML = `
        <button class="invActionBtn invActionBtn--consume" id="consumeBtn" type="button">Consume</button>
        <button class="invActionBtn invActionBtn--trade" id="tradeBtn" type="button">Trade</button>
      `;
      actionsEl.querySelector("#consumeBtn").addEventListener("click", () => {
        openConsumeModal(selected);
      });
      actionsEl.querySelector("#tradeBtn").addEventListener("click", () => {
        openGiftModal(selected);
      });
    }
  }

  function render() {
    const rawItems = repo.loadInventory(store.userId);
    const sorted = sortItems(rawItems, sortBy);

    if (selectedId && !sorted.some((i) => i.id === selectedId)) {
      selectedId = null;
    }

    if (!sorted.length) {
      listEl.innerHTML = `<p class="invEmpty">No items in inventory.</p>`;
    } else {
      listEl.innerHTML = sorted
        .map((item) => {
          const pending = Boolean(
            repo.getOutgoingPendingTradeForItem(store.userId, item.id),
          );
          const selected = item.id === selectedId;
          const classes = [
            "invCard",
            `invCard--${item.rarity || "common"}`,
            selected ? "invCard--selected" : "",
            pending ? "invCard--pending" : "",
          ]
            .filter(Boolean)
            .join(" ");

          return `
            <button class="${classes}" type="button" data-id="${escapeHtml(item.id)}">
              <div class="invCard__top">
                <span class="invCard__title">${escapeHtml(item.name)}</span>
                <span class="invCard__rank">${formatRarity(item.rarity)}${pending ? " · OFFERED" : ""}</span>
              </div>
              <div class="invCard__meta">${formatType(item.type)}</div>
              <p class="invCard__desc">${escapeHtml(item.description || "")}</p>
            </button>
          `;
        })
        .join("");

      listEl.querySelectorAll(".invCard").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = btn.dataset.id;
          selectedId = selectedId === id ? null : id;
          render();
        });
      });
    }

    renderStickyBar(sorted);
    syncTradeRequestButton();
  }

  root.querySelectorAll(".invSortBtn").forEach((btn) => {
    btn.addEventListener("click", () => {
      sortBy = btn.dataset.sort;
      root
        .querySelectorAll(".invSortBtn")
        .forEach((b) => b.classList.toggle("invSortBtn--active", b === btn));
      render();
    });
  });

  tradeReqBtn.addEventListener("click", openTradeRequestsModal);

  const unsubInv = repo.subscribeInventory(() => render());
  const unsubTrades = repo.subscribeTrades(() => render());

  render();

  return () => {
    unsubInv();
    unsubTrades();
    closeModal();
  };
}
