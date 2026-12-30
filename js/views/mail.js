import {
  USERS,
  repo,
  getUserColor,
  getContactName,
  resolveUserIdByNameOrId,
  isAuthorizedMediaSender,
  sanitizeCssColor,
} from "../repo.js";
import { store } from "../store.js";

function escapeHtml(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function isSafeMediaUrl(raw) {
  const s = String(raw || "").trim();
  if (!s) return false;
  if (s.startsWith("https://") || s.startsWith("http://")) return true;
  if (s.startsWith("./") || s.startsWith("../") || s.startsWith("/")) {
    return !s.startsWith("//");
  }
  return false;
}

function formatDateTime(iso) {
  const ms = Date.parse(iso || "");
  if (Number.isNaN(ms)) return "";
  const d = new Date(ms);
  return d.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function identitySpanHTML(userId, label) {
  const color = getUserColor(userId);
  return `<span class="userIdentity" data-user-id="${escapeHtml(userId || "")}" style="--user-color:${color}">${escapeHtml(label)}</span>`;
}

export function mountMail(root, modalHost) {
  const isAdmin = store.role === "admin";
  let activeFolder = "inbox";
  let personaMenuOpen = false;
  let modalEscHandler = null;

  if (!isAdmin) {
    store.setMailPersona(store.userId);
  } else if (!store.mailPersonaId) {
    store.setMailPersona(store.userId);
  }

  function getActivePersonaId() {
    if (!store.userId) return null;
    return isAdmin ? store.mailPersonaId || store.userId : store.userId;
  }

  function getPersonaOptions() {
    if (!store.userId) return [];
    const npcs = repo.loadNpcs();
    return [
      {
        id: store.userId,
        label: `${getContactName(store.userId)} (Admin)`,
        color: getUserColor(store.userId),
        unreadCount: repo.getUnreadMailCount(store.userId),
      },
      ...npcs.map((n) => ({
        id: n.id,
        label: `${n.name} (NPC)`,
        color: sanitizeCssColor(n.color, getUserColor(n.id)),
        unreadCount: repo.getUnreadMailCount(n.id),
      })),
    ];
  }

  function ensureValidPersona() {
    if (!store.userId) return;
    if (!isAdmin) {
      store.setMailPersona(store.userId);
      return;
    }
    const currentId = getActivePersonaId();
    if (currentId === store.userId) return;
    const exists = repo.loadNpcs().some((n) => n.id === currentId);
    if (!exists) {
      store.setMailPersona(store.userId);
    }
  }

  function getFriendPickerContacts(personaId) {
    const contacts = [];
    Object.entries(USERS).forEach(([id, cfg]) => {
      if (id === personaId) return;
      contacts.push({
        id,
        label: cfg.defaults?.name || id,
        color: cfg.color || getUserColor(id),
      });
    });
    repo.loadNpcs().forEach((n) => {
      if (n.id === personaId) return;
      contacts.push({
        id: n.id,
        label: n.name,
        color: sanitizeCssColor(n.color, getUserColor(n.id)),
      });
    });
    return contacts;
  }

  root.innerHTML = `
    <section class="mailView">
      ${
        isAdmin
          ? `
        <div class="mailPersonaBar" id="mailPersonaBar">
          <span class="mailPersonaBar__label">Act As</span>
          <div class="mailPersonaDropdown" id="mailPersonaDropdown">
            <button type="button" class="mailPersonaTrigger" id="mailPersonaTrigger" aria-expanded="false">
              <span class="mailPersonaTrigger__left">
                <span class="userSelect__swatch" id="mailPersonaSwatch"></span>
                <span id="mailPersonaLabel"></span>
              </span>
              <span class="mailPersonaTrigger__right">
                <span class="chatMsg__badge mailPersonaBadge" id="mailPersonaTriggerBadge" hidden aria-hidden="true">!</span>
                <span class="userSelect__caret">▾</span>
              </span>
            </button>
            <div class="mailPersonaMenu" id="mailPersonaMenu" hidden role="listbox"></div>
          </div>
        </div>
      `
          : ""
      }
      <div class="mailTopBar">
        <div class="chatTabs chatTabs--two mailTabs" role="tablist">
          <button class="chatTab mailTab ${activeFolder === "inbox" ? "chatTab--active" : ""}" type="button" role="tab" data-folder="inbox">
            <span class="chatTab__label">Inbox</span>
            <span class="chatTab__badge" id="mailInboxBadge" hidden aria-hidden="true">!</span>
          </button>
          <button class="chatTab mailTab ${activeFolder === "sent" ? "chatTab--active" : ""}" type="button" role="tab" data-folder="sent">
            <span class="chatTab__label">Sent</span>
          </button>
        </div>
        <button class="mailComposeBtn" id="mailComposeBtn" type="button">Compose</button>
      </div>

      <div class="mailList" id="mailList" aria-live="polite"></div>
    </section>
  `;

  const listEl = root.querySelector("#mailList");
  const inboxBadge = root.querySelector("#mailInboxBadge");
  const composeBtn = root.querySelector("#mailComposeBtn");
  const tabs = Array.from(root.querySelectorAll(".mailTab"));

  const personaBar = root.querySelector("#mailPersonaBar");
  const personaDropdown = root.querySelector("#mailPersonaDropdown");
  const personaTrigger = root.querySelector("#mailPersonaTrigger");
  const personaSwatch = root.querySelector("#mailPersonaSwatch");
  const personaLabel = root.querySelector("#mailPersonaLabel");
  const personaTriggerBadge = root.querySelector("#mailPersonaTriggerBadge");
  const personaMenu = root.querySelector("#mailPersonaMenu");

  function renderPersonaDropdown() {
    if (!isAdmin || !personaDropdown) return;
    ensureValidPersona();
    const activeId = getActivePersonaId();
    const options = getPersonaOptions();
    const activeOpt =
      options.find((o) => o.id === activeId) || options[0] || null;
    const anyUnread = options.some((o) => o.unreadCount > 0);

    if (activeOpt) {
      personaLabel.textContent = activeOpt.label;
      personaSwatch.style.setProperty("--user-color", activeOpt.color);
      personaTrigger.style.setProperty("--user-color", activeOpt.color);
    }
    personaTriggerBadge.hidden = !anyUnread;
    personaBar.classList.toggle("mailPersonaBar--unread", anyUnread);
    personaTrigger.setAttribute("aria-expanded", String(personaMenuOpen));
    personaMenu.hidden = !personaMenuOpen;

    personaMenu.innerHTML = options
      .map((o) => {
        const isSelected = o.id === activeId;
        const hasUnread = o.unreadCount > 0;
        return `
          <button
            type="button"
            role="option"
            aria-selected="${isSelected}"
            class="mailPersonaOption ${isSelected ? "mailPersonaOption--selected" : ""} ${hasUnread ? "mailPersonaOption--unread" : ""}"
            data-persona-id="${escapeHtml(o.id)}"
            style="--user-color:${o.color}"
          >
            <span class="mailPersonaOption__left">
              <span class="userSelect__swatch" style="--user-color:${o.color}"></span>
              <span>${escapeHtml(o.label)}</span>
            </span>
            ${hasUnread ? `<span class="chatMsg__badge mailPersonaBadge" aria-label="Unread mail">!</span>` : ""}
          </button>
        `;
      })
      .join("");

    personaMenu.querySelectorAll(".mailPersonaOption").forEach((btn) => {
      btn.addEventListener("click", () => {
        store.setMailPersona(btn.dataset.personaId);
        personaMenuOpen = false;
        renderPersonaDropdown();
        renderList();
        syncFolderBadges();
      });
    });
  }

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

  function syncFolderBadges() {
    if (!store.userId) return;
    ensureValidPersona();
    const personaId = getActivePersonaId();
    const personaUnreadCount = repo.getUnreadMailCount(personaId);
    const totalUnreadCount = isAdmin
      ? repo.getAggregateUnreadMailCount(store.userId)
      : personaUnreadCount;

    inboxBadge.hidden = personaUnreadCount === 0;
    tabs.forEach((tab) => {
      const f = tab.dataset.folder;
      tab.classList.toggle("chatTab--active", f === activeFolder);
      tab.classList.toggle(
        "chatTab--unread",
        f === "inbox" && personaUnreadCount > 0,
      );
    });

    store.setUnread("mail", totalUnreadCount > 0);
    renderPersonaDropdown();
  }

  function openComposeModal(preset = {}) {
    ensureValidPersona();
    const personaId = getActivePersonaId();
    const currentName = getContactName(personaId);

    const initialRecipients = Array.isArray(preset.to)
      ? preset.to.map((x) => String(x).trim()).filter(Boolean)
      : [];

    const friendContacts = getFriendPickerContacts(personaId);

    openModal(
      `
        <h2 class="modal__title">Compose Mail</h2>
        <p class="mailComposeAs">Sending as ${identitySpanHTML(personaId, currentName)}</p>
        <div class="mailField">
          <div class="mailField__top">
            <label class="mailField__label" for="mailToInput">To</label>
            <button class="mailPlusBtn" id="mailFriendPickerBtn" type="button" aria-label="Add friend recipient">+</button>
          </div>
          <div class="mailChips" id="mailChips"></div>
          <input type="text" id="mailToInput" class="mailInput" placeholder="Names or IDs (comma-separated)…" autocomplete="off" />
          <div class="mailFriendMenu" id="mailFriendMenu" hidden>
            ${friendContacts
              .map(
                (c) =>
                  `<button type="button" class="mailFriendOption" data-name="${escapeHtml(c.label)}" style="--user-color:${sanitizeCssColor(c.color)}">${escapeHtml(c.label)}</button>`,
              )
              .join("")}
          </div>
        </div>
        <div class="mailField">
          <label class="mailField__label" for="mailSubjectInput">Subject</label>
          <input type="text" id="mailSubjectInput" class="mailInput" maxlength="100" value="${escapeHtml(preset.subject || "")}" placeholder="Subject line…" autocomplete="off" />
        </div>
        <div class="mailField">
          <label class="mailField__label" for="mailBodyInput">Message</label>
          <textarea id="mailBodyInput" class="mailTextarea" rows="6" maxlength="2000" placeholder="Write your message…">${escapeHtml(preset.body || "")}</textarea>
        </div>
        <p class="mailError" id="mailComposeError" hidden></p>
        <div class="modal__actions">
          <button class="modal__cancel" id="mailCancelBtn" type="button">Cancel</button>
          <button class="modal__confirm" id="mailSendBtn" type="button">Send</button>
        </div>
      `,
      (cleanup) => {
        const recipients = [...initialRecipients];
        const chipsEl = modalHost.querySelector("#mailChips");
        const toInput = modalHost.querySelector("#mailToInput");
        const pickerBtn = modalHost.querySelector("#mailFriendPickerBtn");
        const friendMenu = modalHost.querySelector("#mailFriendMenu");
        const errEl = modalHost.querySelector("#mailComposeError");

        function renderChips() {
          chipsEl.innerHTML = recipients
            .map((name, idx) => {
              const uid = resolveUserIdByNameOrId(name);
              const color = uid ? getUserColor(uid) : "#9ca3af";
              return `
                <span class="mailChip" style="--user-color:${color}">
                  <span>${escapeHtml(name)}</span>
                  <button type="button" class="mailChip__rm" data-idx="${idx}" aria-label="Remove recipient">×</button>
                </span>
              `;
            })
            .join("");
          chipsEl.querySelectorAll(".mailChip__rm").forEach((btn) => {
            btn.addEventListener("click", () => {
              recipients.splice(Number(btn.dataset.idx), 1);
              renderChips();
            });
          });
        }

        function addRecipient(raw) {
          raw
            .split(/[,;]+/)
            .map((s) => s.trim())
            .filter(Boolean)
            .forEach((token) => {
              if (
                !recipients.some((r) => r.toLowerCase() === token.toLowerCase())
              ) {
                recipients.push(token);
              }
            });
          renderChips();
        }

        pickerBtn.addEventListener("click", () => {
          friendMenu.hidden = !friendMenu.hidden;
        });

        friendMenu.querySelectorAll(".mailFriendOption").forEach((btn) => {
          btn.addEventListener("click", () => {
            addRecipient(btn.dataset.name);
            friendMenu.hidden = true;
          });
        });

        toInput.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            addRecipient(toInput.value);
            toInput.value = "";
          }
        });

        modalHost
          .querySelector("#mailCancelBtn")
          .addEventListener("click", cleanup);

        modalHost
          .querySelector("#mailSendBtn")
          .addEventListener("click", () => {
            if (toInput.value.trim()) {
              addRecipient(toInput.value);
              toInput.value = "";
            }
            if (!recipients.length) {
              errEl.textContent = "Add at least one recipient.";
              errEl.hidden = false;
              return;
            }

            const subject = modalHost.querySelector("#mailSubjectInput").value;
            const body = modalHost.querySelector("#mailBodyInput").value;

            repo.sendMail({
              fromUserId: personaId,
              fromName: currentName,
              toInputs: recipients,
              subject,
              body,
              replyToId: preset.replyToId || null,
            });

            cleanup();
            renderList();
            syncFolderBadges();
          });

        renderChips();
      },
    );
  }

  function openReaderModal(msg) {
    const personaId = getActivePersonaId();
    if (activeFolder === "inbox") {
      repo.markMailRead(msg.id, personaId);
      renderList();
      syncFolderBadges();
    }

    const toDisplay = (msg.toNames || []).length
      ? msg.toNames
          .map((name, i) =>
            identitySpanHTML(
              msg.toUserIds?.[i] || resolveUserIdByNameOrId(name),
              name,
            ),
          )
          .join(", ")
      : escapeHtml((msg.unknownRecipients || []).join(", ") || "Unknown");

    const allowMedia = isAuthorizedMediaSender(msg.fromUserId);
    const safeImg =
      allowMedia && isSafeMediaUrl(msg.imageUrl) ? msg.imageUrl : "";
    const safeVid =
      allowMedia && isSafeMediaUrl(msg.videoUrl) ? msg.videoUrl : "";
    const mediaHTML = `
      ${
        safeImg
          ? `<div class="mailMedia"><img class="mailMedia__img" src="${escapeHtml(safeImg)}" alt="Attached image" /></div>`
          : ""
      }
      ${
        safeVid
          ? `<div class="mailMedia"><video class="mailMedia__video" src="${escapeHtml(safeVid)}" controls playsinline preload="metadata"></video></div>`
          : ""
      }
    `;

    openModal(
      `
        <div class="mailReader__head">
          <h2 class="modal__title mailReader__subject">${escapeHtml(msg.subject)}</h2>
          <button class="mailCloseBtn" id="mailReaderClose" type="button" aria-label="Close mail">×</button>
        </div>
        <div class="mailReader__meta">
          <div><strong>From:</strong> ${identitySpanHTML(msg.fromUserId, msg.fromName)}</div>
          <div><strong>To:</strong> ${toDisplay}</div>
          <div><strong>Date:</strong> ${escapeHtml(formatDateTime(msg.createdAt))}</div>
        </div>
        <div class="mailReader__body">
          <p class="mailReader__text">${escapeHtml(msg.body || "")}</p>
          ${mediaHTML}
        </div>
        <div class="mailReader__actions">
          <button class="invActionBtn invActionBtn--trade" id="mailReplyBtn" type="button">Reply</button>
          <button class="invActionBtn invActionBtn--consume" id="mailReplyAllBtn" type="button">Reply All</button>
          <button class="invActionBtn invActionBtn--cancel" id="mailForwardBtn" type="button">Forward</button>
        </div>
      `,
      (cleanup) => {
        modalHost
          .querySelector("#mailReaderClose")
          .addEventListener("click", cleanup);

        const quoted = `\n\n--- Forwarded / Quoted from ${msg.fromName} (${formatDateTime(msg.createdAt)}) ---\n${msg.body || ""}`;
        const isUnknownSender =
          msg.isSystemBounce ||
          String(msg.fromUserId || "").startsWith("unknown:") ||
          String(msg.fromUserId || "").startsWith("mystery:") ||
          !resolveUserIdByNameOrId(msg.fromUserId);

        modalHost
          .querySelector("#mailReplyBtn")
          .addEventListener("click", () => {
            const replyTarget = isUnknownSender
              ? [msg.fromName || msg.fromUserId || "unknown"]
              : [msg.fromName || msg.fromUserId];

            cleanup();
            openComposeModal({
              to: replyTarget,
              subject: msg.subject?.startsWith("Re:")
                ? msg.subject
                : `Re: ${msg.subject || ""}`,
              body: quoted,
              replyToId: msg.id,
            });
          });

        modalHost
          .querySelector("#mailReplyAllBtn")
          .addEventListener("click", () => {
            const participants = new Set();
            if (isUnknownSender) {
              participants.add(msg.fromName || msg.fromUserId || "unknown");
            } else if (msg.fromUserId !== personaId) {
              participants.add(msg.fromName || msg.fromUserId);
            }
            (msg.toUserIds || []).forEach((uid, i) => {
              if (uid && uid !== personaId) {
                participants.add(msg.toNames?.[i] || uid);
              }
            });

            cleanup();
            openComposeModal({
              to: Array.from(participants),
              subject: msg.subject?.startsWith("Re:")
                ? msg.subject
                : `Re: ${msg.subject || ""}`,
              body: quoted,
              replyToId: msg.id,
            });
          });

        modalHost
          .querySelector("#mailForwardBtn")
          .addEventListener("click", () => {
            cleanup();
            openComposeModal({
              to: [],
              subject: msg.subject?.startsWith("Fwd:")
                ? msg.subject
                : `Fwd: ${msg.subject || ""}`,
              body: quoted,
            });
          });
      },
    );
  }

  function renderList() {
    ensureValidPersona();
    const personaId = getActivePersonaId();
    const msgs = repo.loadMail(activeFolder, personaId);
    if (!msgs.length) {
      listEl.innerHTML = `<p class="chatEmpty">No ${activeFolder} mail yet.</p>`;
      return;
    }

    listEl.innerHTML = msgs
      .map((m) => {
        const isUnread =
          activeFolder === "inbox" &&
          (!Array.isArray(m.readBy) || !m.readBy.includes(personaId));
        const partyId =
          activeFolder === "sent" ? m.toUserIds?.[0] || "" : m.fromUserId;
        const partyLabel =
          activeFolder === "sent"
            ? (m.toNames || []).join(", ") ||
              (m.unknownRecipients || []).join(", ") ||
              "Unknown"
            : m.fromName || m.fromUserId;
        const color = getUserColor(partyId);

        return `
          <button
            type="button"
            class="mailRow ${isUnread ? "mailRow--unread" : ""}"
            data-id="${escapeHtml(m.id)}"
            style="--user-color:${color}"
          >
            <div class="mailRow__left">
              <span class="mailRow__party userIdentity" style="--user-color:${color}">${escapeHtml(partyLabel)}</span>
              <span class="mailRow__date">${escapeHtml(formatDateTime(m.createdAt))}</span>
            </div>
            <div class="mailRow__right">
              <span class="mailRow__subject">${escapeHtml(m.subject)}</span>
              ${isUnread ? `<span class="chatMsg__badge mailRow__badge" aria-label="Unread mail">!</span>` : ""}
            </div>
          </button>
        `;
      })
      .join("");

    const byId = new Map(msgs.map((m) => [m.id, m]));
    listEl.querySelectorAll(".mailRow").forEach((btn) => {
      btn.addEventListener("click", () => {
        const msg = byId.get(btn.dataset.id);
        if (msg) openReaderModal(msg);
      });
    });
  }

  const onOutsideClick = (e) => {
    if (
      personaMenuOpen &&
      personaDropdown &&
      !personaDropdown.contains(e.target)
    ) {
      personaMenuOpen = false;
      renderPersonaDropdown();
    }
  };
  document.addEventListener("click", onOutsideClick);

  personaTrigger?.addEventListener("click", (e) => {
    e.stopPropagation();
    personaMenuOpen = !personaMenuOpen;
    renderPersonaDropdown();
  });

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      activeFolder = tab.dataset.folder;
      store.setMailActiveFolder(activeFolder);
      syncFolderBadges();
      renderList();
    });
  });

  composeBtn.addEventListener("click", () => openComposeModal());

  store.setMailActiveFolder(activeFolder);
  renderPersonaDropdown();
  renderList();
  syncFolderBadges();

  const unsubMail = repo.subscribeMail(() => {
    renderList();
    syncFolderBadges();
  });

  const unsubNpcs = repo.subscribeNpcs(() => {
    ensureValidPersona();
    renderPersonaDropdown();
    renderList();
    syncFolderBadges();
  });

  const unsubUnread = store.subscribe((ev) => {
    if (ev === "unread") syncFolderBadges();
  });

  return () => {
    document.removeEventListener("click", onOutsideClick);
    unsubMail();
    unsubNpcs();
    unsubUnread();
    closeModal();
    store.setMailActiveFolder(null);
  };
}
