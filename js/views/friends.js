import { repo, getUserColor, sanitizeCssColor } from "../repo.js";
import { store } from "../store.js";

function escapeHtml(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function mountFriends(root, modalHost) {
  const isAdmin = store.role === "admin";
  let modalEscHandler = null;

  root.innerHTML = `
    <section class="friendsView">
      <div class="friendsTopBar">
        <span class="friendsTopBar__label">Contacts</span>
        ${
          isAdmin
            ? `<button class="mailComposeBtn friendsAddBtn" id="addNpcBtn" type="button">+ Add NPC</button>`
            : ""
        }
      </div>
      <div class="friendsList" id="friendsList" aria-live="polite"></div>
    </section>
  `;

  const listEl = root.querySelector("#friendsList");

  function closeModal() {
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
    modalHost.innerHTML = `<div class="modal__panel mailModal__panel" role="dialog" aria-modal="true">${html}</div>`;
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

  function openAddNpcModal() {
    if (!isAdmin) return;
    openModal(
      `
        <h2 class="modal__title">Introduce NPC</h2>
        <div class="mailField">
          <label class="mailField__label" for="npcNameInput">Name</label>
          <input type="text" id="npcNameInput" class="mailInput" maxlength="40" placeholder="NPC name…" autocomplete="off" />
        </div>
        <div class="mailField">
          <label class="mailField__label" for="npcAffilInput">Affiliation</label>
          <input type="text" id="npcAffilInput" class="mailInput" maxlength="60" placeholder="Guild, faction, or order…" autocomplete="off" />
        </div>
        <div class="mailField">
          <label class="mailField__label" for="npcLocInput">Location</label>
          <input type="text" id="npcLocInput" class="mailInput" maxlength="60" placeholder="District, tavern, sector…" autocomplete="off" />
        </div>
        <div class="mailField">
          <label class="mailField__label" for="npcNotesInput">Brief Notes</label>
          <textarea id="npcNotesInput" class="mailTextarea" rows="3" maxlength="240" placeholder="Short dossier notes…"></textarea>
        </div>
        <p class="mailError" id="npcError" hidden></p>
        <div class="modal__actions">
          <button class="modal__cancel" id="npcCancel" type="button">Cancel</button>
          <button class="modal__confirm" id="npcSave" type="button">Add Friend</button>
        </div>
      `,
      (cleanup) => {
        const errEl = modalHost.querySelector("#npcError");
        modalHost
          .querySelector("#npcCancel")
          .addEventListener("click", cleanup);
        modalHost.querySelector("#npcSave").addEventListener("click", () => {
          const name = modalHost.querySelector("#npcNameInput").value.trim();
          if (!name) {
            errEl.textContent = "NPC name is required.";
            errEl.hidden = false;
            return;
          }
          repo.addNpc(
            {
              name,
              affiliation: modalHost
                .querySelector("#npcAffilInput")
                .value.trim(),
              location: modalHost.querySelector("#npcLocInput").value.trim(),
              notes: modalHost.querySelector("#npcNotesInput").value.trim(),
            },
            store.userId,
          );
          cleanup();
          render();
        });
      },
    );
  }

  function openEditNpcModal(npc) {
    if (!isAdmin) return;
    openModal(
      `
        <h2 class="modal__title">Edit ${escapeHtml(npc.name)}</h2>
        <div class="mailField">
          <label class="mailField__label" for="editNpcAffil">Affiliation</label>
          <input type="text" id="editNpcAffil" class="mailInput" maxlength="60" value="${escapeHtml(npc.affiliation)}" />
        </div>
        <div class="mailField">
          <label class="mailField__label" for="editNpcLoc">Location</label>
          <input type="text" id="editNpcLoc" class="mailInput" maxlength="60" value="${escapeHtml(npc.location)}" />
        </div>
        <div class="mailField">
          <label class="mailField__label" for="editNpcNotes">Brief Notes</label>
          <textarea id="editNpcNotes" class="mailTextarea" rows="3" maxlength="240">${escapeHtml(npc.notes)}</textarea>
        </div>
        <div class="modal__actions">
          <button class="modal__cancel" id="editNpcCancel" type="button">Cancel</button>
          <button class="modal__confirm" id="editNpcSave" type="button">Save</button>
        </div>
      `,
      (cleanup) => {
        modalHost
          .querySelector("#editNpcCancel")
          .addEventListener("click", cleanup);
        modalHost
          .querySelector("#editNpcSave")
          .addEventListener("click", () => {
            repo.updateNpc(
              npc.id,
              {
                affiliation:
                  modalHost.querySelector("#editNpcAffil").value.trim() ||
                  "Independent",
                location:
                  modalHost.querySelector("#editNpcLoc").value.trim() ||
                  "Unknown",
                notes: modalHost.querySelector("#editNpcNotes").value.trim(),
              },
              store.userId,
            );
            cleanup();
            render();
          });
      },
    );
  }

  function openRemoveNpcModal(npc) {
    if (!isAdmin) return;
    openModal(
      `
        <h2 class="modal__title">Remove Friend</h2>
        <p class="modal__copy">Remove <strong>${escapeHtml(npc.name)}</strong> from the friends list?</p>
        <div class="modal__actions">
          <button class="modal__cancel" id="removeNpcCancel" type="button">Cancel</button>
          <button class="invActionBtn invActionBtn--consume" id="removeNpcConfirm" type="button">Remove</button>
        </div>
      `,
      (cleanup) => {
        modalHost
          .querySelector("#removeNpcCancel")
          .addEventListener("click", cleanup);
        modalHost
          .querySelector("#removeNpcConfirm")
          .addEventListener("click", () => {
            const removed = repo.removeNpc(npc.id, store.userId);
            if (removed && store.mailPersonaId === npc.id) {
              store.setMailPersona(store.userId);
              store.syncMailUnreadFromRepo();
            }
            cleanup();
            render();
          });
      },
    );
  }

  function renderCard(contact) {
    const color = sanitizeCssColor(contact.color || getUserColor(contact.id));
    const adminActions =
      isAdmin && contact.kind === "npc"
        ? `
          <div class="friendCard__actions">
            <button type="button" class="friendCard__edit" data-npc-id="${escapeHtml(contact.id)}">Edit</button>
            <button type="button" class="friendCard__remove" data-npc-id="${escapeHtml(contact.id)}">Remove</button>
          </div>
        `
        : "";
    return `
      <article class="friendCard" style="--user-color:${color}">
        <div class="friendCard__top">
          <h3 class="friendCard__name userIdentity" style="--user-color:${color}">${escapeHtml(contact.name)}</h3>
          ${adminActions}
        </div>
        <div class="friendCard__meta">
          <span><strong>Affiliation:</strong> ${escapeHtml(contact.affiliation)}</span>
          <span><strong>Location:</strong> ${escapeHtml(contact.location)}</span>
        </div>
        <p class="friendCard__notes">${escapeHtml(contact.notes || "No notes yet.")}</p>
      </article>
    `;
  }

  function render() {
    const { party, npcs } = repo.getFriendsRoster(store.userId);
    const npcById = new Map(npcs.map((n) => [n.id, n]));

    listEl.innerHTML = `
      <div class="friendsSection">
        <div class="friendsSection__title">Party</div>
        ${party.map(renderCard).join("")}
      </div>
      <div class="friendsSection">
        <div class="friendsSection__title">NPCs</div>
        ${
          npcs.length
            ? npcs.map(renderCard).join("")
            : `<p class="chatEmpty">No NPC friends yet.</p>`
        }
      </div>
    `;

    if (isAdmin) {
      listEl.querySelectorAll(".friendCard__edit").forEach((btn) => {
        btn.addEventListener("click", () => {
          const npc = npcById.get(btn.dataset.npcId);
          if (npc) openEditNpcModal(npc);
        });
      });
      listEl.querySelectorAll(".friendCard__remove").forEach((btn) => {
        btn.addEventListener("click", () => {
          const npc = npcById.get(btn.dataset.npcId);
          if (npc) openRemoveNpcModal(npc);
        });
      });
    }
  }

  root.querySelector("#addNpcBtn")?.addEventListener("click", openAddNpcModal);

  const unsubNpcs = repo.subscribeNpcs(() => render());
  render();

  return () => {
    unsubNpcs();
    closeModal();
  };
}
