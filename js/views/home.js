import { USERS, repo, getUserColor } from "../repo.js";
import { store } from "../store.js";

const GOLD_STEPS = [1, 5, 10, 25, 100];

function escapeHtml(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function mountHome(root, modalHost) {
  const player = store.player || repo.loadPlayerState(store.userId);
  const isAdmin = store.role === "admin";
  const userColor = getUserColor(store.userId);

  let modalEscHandler = null;

  root.innerHTML = `
    <section class="homeView">
      <header class="hero" style="--user-color:${userColor}">
        <h1 class="hero__name">${escapeHtml(player?.name || store.userId)}</h1>
        <span class="hero__line"></span>
        ${isAdmin ? `<span class="adminBadge">GM OVERSIGHT</span>` : ""}
      </header>

      <section class="stats" aria-label="Character stats">
        <article class="stat stat--level">
          <div class="stat__head">
            <span class="stat__icon stat__icon--level">◆</span>
            <h2 class="stat__label">Level</h2>
          </div>
          <div class="stat__row">
            <span class="stat__value" id="statLevel">${Number(player?.level ?? 1)}</span>
            <button class="btnUpdate" id="editLevelBtn" type="button">Update</button>
          </div>
        </article>

        <article class="stat stat--hp">
          <div class="stat__head">
            <span class="stat__icon stat__icon--hp">♥</span>
            <h2 class="stat__label">Max HP</h2>
          </div>
          <div class="stat__row">
            <span class="stat__value" id="statHp">${Number(player?.maxHp ?? 10)}</span>
            <button class="btnUpdate" id="editHpBtn" type="button">Update</button>
          </div>
        </article>

        <article class="stat stat--gold">
          <div class="stat__head">
            <span class="stat__icon">🪙</span>
            <h2 class="stat__label">Gold</h2>
          </div>
          <div class="stat__row">
            <span class="stat__value" id="statGold">${Number(player?.gold ?? 0)}</span>
            <div class="goldActions">
              <button class="goldBtn goldBtn--inc" id="goldIncBtn" type="button" aria-label="Add gold">+</button>
              <button class="goldBtn goldBtn--dec" id="goldDecBtn" type="button" aria-label="Subtract gold">−</button>
            </div>
          </div>
        </article>

        <article class="stat stat--items">
          <div class="stat__head">
            <span class="stat__icon stat__icon--items">❖</span>
            <h2 class="stat__label">Active Items</h2>
          </div>
          <ul class="items" id="homeItemsList"></ul>
          <form class="addItem" id="addItemForm">
            <input class="addItem__input" id="addItemInput" type="text" maxlength="60" placeholder="Equip or add item…" autocomplete="off" />
            <button class="addItem__btn" type="submit" aria-label="Add item">+</button>
          </form>
        </article>
      </section>
    </section>
  `;

  function closeModal() {
    if (!modalHost) return;
    modalHost.hidden = true;
    modalHost.innerHTML = "";
    if (modalEscHandler) {
      document.removeEventListener("keydown", modalEscHandler);
      modalEscHandler = null;
    }
  }

  function openModal(html, wireFn, panelExtraClass = "") {
    if (!modalHost) return;
    modalHost.innerHTML = `<div class="modal__panel ${panelExtraClass}" role="dialog" aria-modal="true">${html}</div>`;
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

  function openNumberModal({ title, label, initial, min = 0, onSave }) {
    openModal(
      `
        <h2 class="modal__title">${escapeHtml(title)}</h2>
        <label class="modal__copy" for="numModalInput">${escapeHtml(label)}</label>
        <input id="numModalInput" class="modal__input" type="number" min="${min}" value="${Number(initial ?? min)}" />
        <div class="modal__actions">
          <button class="modal__cancel" id="mCancel" type="button">Cancel</button>
          <button class="modal__confirm" id="mConfirm" type="button">Save</button>
        </div>
      `,
      (cleanup) => {
        const input = modalHost.querySelector("#numModalInput");
        input.focus();
        input.select();
        modalHost.querySelector("#mCancel").addEventListener("click", cleanup);
        modalHost.querySelector("#mConfirm").addEventListener("click", () => {
          const parsed = Number.parseInt(input.value, 10);
          if (Number.isNaN(parsed) || parsed < min) return;
          onSave(parsed);
          cleanup();
          renderStats();
        });
      },
    );
  }

  function openGoldDeltaModal(direction) {
    const isInc = direction === "inc";
    const signChar = isInc ? "+" : "−";
    const currentGold = Number(store.player?.gold ?? 0);
    let delta = 0;

    openModal(
      `
        <h2 class="modal__title">${isInc ? "Add Gold" : "Subtract Gold"}</h2>
        <div class="goldModal__total" id="goldRunningTotal">
          <span class="goldModal__sign"></span><span class="goldModal__num">0</span>
        </div>
        <div class="goldModal__values">
          ${GOLD_STEPS.map(
            (n) =>
              `<button class="goldModal__btn" type="button" data-step="${n}">${signChar}${n}</button>`,
          ).join("")}
        </div>
        <p class="goldModal__error" id="goldModalError" role="alert" hidden></p>
        <div class="modal__actions">
          <button class="modal__cancel" id="mCancel" type="button">Cancel</button>
          <button class="modal__confirm" id="mConfirm" type="button">Apply</button>
        </div>
      `,
      (cleanup) => {
        const totalEl = modalHost.querySelector("#goldRunningTotal");
        const signEl = totalEl.querySelector(".goldModal__sign");
        const numEl = totalEl.querySelector(".goldModal__num");
        const errorEl = modalHost.querySelector("#goldModalError");
        const confirmBtn = modalHost.querySelector("#mConfirm");

        function wouldOverdraw(nextDelta = delta) {
          return currentGold + nextDelta < 0;
        }

        function setError(msg = "") {
          if (!errorEl) return;
          errorEl.textContent = msg;
          errorEl.hidden = !msg;
        }

        function renderTotal() {
          totalEl.classList.remove(
            "goldModal__total--inc",
            "goldModal__total--dec",
          );
          if (delta > 0) {
            totalEl.classList.add("goldModal__total--inc");
            signEl.textContent = "+";
            numEl.textContent = String(delta);
          } else if (delta < 0) {
            totalEl.classList.add("goldModal__total--dec");
            signEl.textContent = "-";
            numEl.textContent = String(Math.abs(delta));
          } else {
            signEl.textContent = "";
            numEl.textContent = "0";
          }

          const overdrawn = wouldOverdraw();
          confirmBtn.disabled = overdrawn;
          if (!overdrawn) setError("");
        }

        modalHost.querySelectorAll(".goldModal__btn").forEach((btn) => {
          btn.addEventListener("click", () => {
            const step = Number(btn.dataset.step) || 0;
            const nextDelta = delta + (isInc ? step : -step);

            if (!isInc && wouldOverdraw(nextDelta)) {
              setError("You are too broke for that.");
              return;
            }

            delta = nextDelta;
            renderTotal();
          });
        });

        modalHost.querySelector("#mCancel").addEventListener("click", cleanup);
        confirmBtn.addEventListener("click", () => {
          if (wouldOverdraw()) {
            setError("You are too broke for that.");
            return;
          }
          const nextGold = currentGold + delta;
          store.updatePlayer({ gold: nextGold });
          repo.savePlayerState(store.userId, {
            ...repo.loadPlayerState(store.userId),
            ...store.player,
            gold: nextGold,
          });
          cleanup();
          renderStats();
        });

        renderTotal();
      },
      isInc ? "goldModal--inc" : "goldModal--dec",
    );
  }
  function renderItems() {
    const listEl = root.querySelector("#homeItemsList");
    const items = Array.isArray(store.player?.items) ? store.player.items : [];
    listEl.innerHTML = items
      .map(
        (name, idx) => `
          <li class="item">
            <span class="item__name">${escapeHtml(name)}</span>
            <button class="item__remove" type="button" data-idx="${idx}" aria-label="Remove ${escapeHtml(name)}">×</button>
          </li>
        `,
      )
      .join("");

    listEl.querySelectorAll(".item__remove").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.idx);
        const nextItems = items.filter((_, i) => i !== idx);
        store.updatePlayer({ items: nextItems });
        repo.savePlayerState(store.userId, {
          ...repo.loadPlayerState(store.userId),
          ...store.player,
          items: nextItems,
        });
        renderItems();
      });
    });
  }

  function renderStats() {
    const p = store.player || USERS[store.userId]?.defaults || {};
    root.querySelector("#statLevel").textContent = String(Number(p.level ?? 1));
    root.querySelector("#statHp").textContent = String(Number(p.maxHp ?? 10));
    root.querySelector("#statGold").textContent = String(Number(p.gold ?? 0));
    renderItems();
  }

  root.querySelector("#editLevelBtn").addEventListener("click", () => {
    openNumberModal({
      title: "Update Level",
      label: "Set character level",
      initial: store.player?.level ?? 1,
      min: 1,
      onSave: (level) => {
        store.updatePlayer({ level });
        repo.savePlayerState(store.userId, {
          ...repo.loadPlayerState(store.userId),
          ...store.player,
          level,
        });
      },
    });
  });

  root.querySelector("#editHpBtn").addEventListener("click", () => {
    openNumberModal({
      title: "Update Max HP",
      label: "Set maximum HP",
      initial: store.player?.maxHp ?? 10,
      min: 1,
      onSave: (maxHp) => {
        store.updatePlayer({ maxHp });
        repo.savePlayerState(store.userId, {
          ...repo.loadPlayerState(store.userId),
          ...store.player,
          maxHp,
        });
      },
    });
  });

  root.querySelector("#goldIncBtn").addEventListener("click", () => {
    openGoldDeltaModal("inc");
  });
  root.querySelector("#goldDecBtn").addEventListener("click", () => {
    openGoldDeltaModal("dec");
  });

  root.querySelector("#addItemForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = root.querySelector("#addItemInput");
    const name = input.value.trim();
    if (!name) return;
    const currentItems = Array.isArray(store.player?.items)
      ? store.player.items
      : [];
    const nextItems = [...currentItems, name];
    repo.reconcileHomeItemsWithInventory(store.userId, nextItems);
    store.updatePlayer({ items: nextItems });
    repo.savePlayerState(store.userId, {
      ...repo.loadPlayerState(store.userId),
      ...store.player,
      items: nextItems,
    });
    input.value = "";
    renderItems();
  });

  renderStats();

  const unsubStore = store.subscribe((event) => {
    if (event === "player") renderStats();
  });

  return () => {
    unsubStore();
    closeModal();
  };
}
