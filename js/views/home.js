import { store } from "../store.js";
import { getUserColor, repo } from "../repo.js";

const GOLD_OPTIONS = [1, 5, 10, 25, 100];

export function mountHome(root, modalHost) {
  root.innerHTML = `
    <section class="homeView">
      <section class="hero">
        <h1 class="hero__name" id="playerName"></h1>
        <span class="hero__line"></span>
        <span id="adminBadge" class="adminBadge" hidden>ADMIN</span>
      </section>
      <section class="stats">
        <article class="stat stat--level">
          <div class="stat__head"><span class="stat__icon stat__icon--level">⚡</span><span class="stat__label">Level</span></div>
          <div class="stat__row">
            <div class="stat__value" id="levelVal"></div>
            <button class="btnUpdate" id="levelUpdateBtn" type="button" hidden>Edit</button>
          </div>
        </article>
        <article class="stat stat--hp">
          <div class="stat__head"><span class="stat__icon stat__icon--hp">❤️</span><span class="stat__label">Max HP</span></div>
          <div class="stat__row">
            <div class="stat__value" id="hpVal"></div>
            <button class="btnUpdate" id="hpUpdateBtn" type="button">Update</button>
          </div>
        </article>
        <article class="stat stat--gold">
          <div class="stat__head"><span class="stat__icon">🪙</span><span class="stat__label">Gold</span></div>
          <div class="stat__row">
            <div class="stat__value" id="goldVal"></div>
            <div class="goldActions">
              <button class="goldBtn goldBtn--inc" id="goldIncBtn" type="button" aria-label="Increase gold">+</button>
              <button class="goldBtn goldBtn--dec" id="goldDecBtn" type="button" aria-label="Decrease gold">−</button>
            </div>
          </div>
        </article>
        <article class="stat stat--items">
          <div class="stat__head"><span class="stat__icon stat__icon--items">✨</span><span class="stat__label">Active Items</span></div>
          <ul class="items" id="itemsList"></ul>
          <div class="addItem">
            <input type="text" id="itemInput" class="addItem__input" placeholder="Equip an item…" maxlength="24" autocomplete="off" />
            <button class="addItem__btn" id="addItemBtn" type="button" aria-label="Add active item">+</button>
          </div>
        </article>
      </section>
    </section>
  `;

  let escHandler = null;
  let backdropHandler = null;

  function closeModal() {
    if (!modalHost) return;
    if (backdropHandler) {
      modalHost.removeEventListener("click", backdropHandler);
      backdropHandler = null;
    }
    modalHost.hidden = true;
    modalHost.innerHTML = "";
    if (escHandler) {
      document.removeEventListener("keydown", escHandler);
      escHandler = null;
    }
  }

  function attachModalLifecycle() {
    if (!modalHost) return;
    if (backdropHandler)
      modalHost.removeEventListener("click", backdropHandler);
    backdropHandler = (e) => {
      if (e.target === modalHost) closeModal();
    };
    modalHost.addEventListener("click", backdropHandler);
    if (escHandler) document.removeEventListener("keydown", escHandler);
    escHandler = (e) => {
      if (e.key === "Escape") closeModal();
    };
    document.addEventListener("keydown", escHandler);
  }

  function openNumberModal(title, currentVal, onSave) {
    if (!modalHost) return;
    modalHost.innerHTML = `
      <div class="modal__panel">
        <h2 class="modal__title">${title}</h2>
        <input type="number" id="numModalInput" class="modal__input" min="1" step="1" inputmode="numeric" value="${currentVal}" />
        <div class="modal__actions">
          <button class="modal__cancel" type="button">Cancel</button>
          <button class="modal__confirm" type="button">Save</button>
        </div>
      </div>
    `;
    modalHost.hidden = false;
    attachModalLifecycle();

    const input = modalHost.querySelector("#numModalInput");
    requestAnimationFrame(() => input.focus());
    const commit = () => {
      const next = parseInt(input.value.trim(), 10);
      if (!Number.isFinite(next) || next < 1) return;
      onSave(next);
      closeModal();
    };
    modalHost
      .querySelector(".modal__cancel")
      .addEventListener("click", closeModal);
    modalHost
      .querySelector(".modal__confirm")
      .addEventListener("click", commit);
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") commit();
    });
  }

  function openGoldModal(sign) {
    if (!modalHost || !store.player) return;
    let pending = store.player.gold;
    modalHost.innerHTML = `
      <div class="modal__panel ${sign < 0 ? "goldModal--dec" : ""}">
        <h2 class="modal__title">${sign > 0 ? "Add Gold" : "Spend Gold"}</h2>
        <div class="goldModal__total" id="goldTotal">${pending.toLocaleString()}</div>
        <div class="goldModal__values"></div>
        <div class="modal__actions">
          <button class="modal__cancel" type="button">Cancel</button>
          <button class="modal__confirm" type="button">Confirm</button>
        </div>
      </div>
    `;
    const valuesEl = modalHost.querySelector(".goldModal__values");
    const totalEl = modalHost.querySelector("#goldTotal");
    const signChar = sign > 0 ? "+" : "−";
    GOLD_OPTIONS.forEach((v) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "goldModal__btn";
      btn.innerHTML = `<span class="goldModal__sign">${signChar}</span><span class="goldModal__num">${v}</span>`;
      btn.addEventListener("click", () => {
        pending = Math.max(0, pending + sign * v);
        totalEl.textContent = pending.toLocaleString();
      });
      valuesEl.appendChild(btn);
    });
    modalHost.hidden = false;
    attachModalLifecycle();

    modalHost
      .querySelector(".modal__cancel")
      .addEventListener("click", closeModal);
    modalHost.querySelector(".modal__confirm").addEventListener("click", () => {
      store.updatePlayer({ gold: pending });
      closeModal();
    });
  }

  function render() {
    const p = store.player;
    if (!p) return;
    const isAdmin = store.role === "admin";
    const userColor = getUserColor(store.userId);
    const nameEl = root.querySelector("#playerName");
    nameEl.textContent = p.name;
    nameEl.style.setProperty("--user-color", userColor);

    const badgeEl = root.querySelector("#adminBadge");
    badgeEl.hidden = !isAdmin;
    badgeEl.style.setProperty("--user-color", userColor);

    root.querySelector("#levelUpdateBtn").hidden = !isAdmin;
    root.querySelector("#levelVal").textContent = p.level;
    root.querySelector("#hpVal").textContent = p.maxHp.toLocaleString();
    root.querySelector("#goldVal").textContent = p.gold.toLocaleString();

    const list = root.querySelector("#itemsList");
    const frag = document.createDocumentFragment();
    (p.items || []).forEach((name, idx) => {
      const li = document.createElement("li");
      li.className = "item";
      const span = document.createElement("span");
      span.className = "item__name";
      span.textContent = name;
      const rm = document.createElement("button");
      rm.type = "button";
      rm.className = "item__remove";
      rm.textContent = "×";
      rm.setAttribute("aria-label", "Unequip item");
      rm.addEventListener("click", () => {
        const inv = repo.loadInventory(store.userId);
        const match = inv.find(
          (it) => it.equipped && it.name.toLowerCase() === name.toLowerCase(),
        );
        if (match) {
          const equippedNames = repo.equipInventoryItem(
            store.userId,
            match.id,
            false,
          );
          store.updatePlayer({ items: equippedNames });
        } else {
          const next = p.items.filter((_, i) => i !== idx);
          store.updatePlayer({ items: next });
        }
      });
      li.append(span, rm);
      frag.appendChild(li);
    });
    list.replaceChildren(frag);
  }

  root
    .querySelector("#levelUpdateBtn")
    .addEventListener("click", () =>
      openNumberModal("Update Level", store.player?.level ?? 1, (level) =>
        store.updatePlayer({ level }),
      ),
    );
  root
    .querySelector("#hpUpdateBtn")
    .addEventListener("click", () =>
      openNumberModal("Update Max HP", store.player?.maxHp ?? 1, (maxHp) =>
        store.updatePlayer({ maxHp }),
      ),
    );
  root
    .querySelector("#goldIncBtn")
    .addEventListener("click", () => openGoldModal(1));
  root
    .querySelector("#goldDecBtn")
    .addEventListener("click", () => openGoldModal(-1));

  const addItem = () => {
    const input = root.querySelector("#itemInput");
    const val = input.value.trim();
    if (!val) return;
    const inv = repo.loadInventory(store.userId);
    const existing = inv.find(
      (it) => it.name.toLowerCase() === val.toLowerCase(),
    );
    if (existing) {
      const equippedNames = repo.equipInventoryItem(
        store.userId,
        existing.id,
        true,
      );
      store.updatePlayer({ items: equippedNames });
    } else {
      const created = {
        id: `inv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: val,
        rarity: "common",
        type: "gear",
        description: "Equipped from Home loadout.",
        equipped: true,
      };
      repo.saveInventory(store.userId, [...inv, created]);
      const equippedNames = repo
        .loadInventory(store.userId)
        .filter((it) => it.equipped)
        .map((it) => it.name);
      store.updatePlayer({ items: equippedNames });
    }
    input.value = "";
  };
  root.querySelector("#addItemBtn").addEventListener("click", addItem);
  root.querySelector("#itemInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      addItem();
    }
  });

  const unsub = store.subscribe((ev) => {
    if (ev === "player") render();
  });
  render();

  return () => {
    unsub();
    closeModal();
  };
}
