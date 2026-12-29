import {
  USERS,
  repo,
  getUserColor,
  resolveUserIdByNameOrId,
  isAuthorizedMediaSender,
} from "../repo.js";
import { store } from "../store.js";

function escapeHtml(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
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
  let activeFolder = "inbox";
  let modalEscHandler = null;

  root.innerHTML = `
    <section class="mailView">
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
    const unreadCount = repo.getUnreadMailCount(store.userId);
    const showInboxBadge = unreadCount > 0;
    inboxBadge.hidden = !showInboxBadge;
    tabs.forEach((tab) => {
      const f = tab.dataset.folder;
      tab.classList.toggle("chatTab--active", f === activeFolder);
      tab.classList.toggle("chatTab--unread", f === "inbox" && showInboxBadge);
    });
    store.setUnread("mail", unreadCount > 0);
  }

  function openComposeModal(preset = {}) {
    const currentName =
      store.player?.name || USERS[store.userId]?.defaults?.name || store.userId;

    const initialRecipients = Array.isArray(preset.to)
      ? preset.to.map((x) => String(x).trim()).filter(Boolean)
      : [];

    const friendEntries = Object.entries(USERS).filter(
      ([id]) => id !== store.userId,
    );

    openModal(
      `
        <h2 class="modal__title">Compose Mail</h2>
        <div class="mailField">
          <div class="mailField__top">
            <label class="mailField__label" for="mailToInput">To</label>
            <button class="mailPlusBtn" id="mailFriendPickerBtn" type="button" aria-label="Add friend recipient">+</button>
          </div>
          <div class="mailChips" id="mailChips"></div>
          <input type="text" id="mailToInput" class="mailInput" placeholder="Names or IDs (comma-separated)…" autocomplete="off" />
          <div class="mailFriendMenu" id="mailFriendMenu" hidden>
            ${friendEntries
              .map(([id, cfg]) => {
                const label = cfg.defaults?.name || id;
                const color = cfg.color || getUserColor(id);
                return `<button type="button" class="mailFriendOption" data-name="${escapeHtml(label)}" style="--user-color:${color}">${escapeHtml(label)}</button>`;
              })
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
              fromUserId: store.userId,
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
    if (activeFolder === "inbox") {
      repo.markMailRead(msg.id, store.userId);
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
    const mediaHTML = allowMedia
      ? `
        ${
          msg.imageUrl
            ? `<div class="mailMedia"><img class="mailMedia__img" src="${escapeHtml(msg.imageUrl)}" alt="Attached image" /></div>`
            : ""
        }
        ${
          msg.videoUrl
            ? `<div class="mailMedia"><video class="mailMedia__video" src="${escapeHtml(msg.videoUrl)}" controls playsinline preload="metadata"></video></div>`
            : ""
        }
      `
      : "";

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

        modalHost
          .querySelector("#mailReplyBtn")
          .addEventListener("click", () => {
            const isBounceOrUnknown =
              msg.isSystemBounce ||
              String(msg.fromUserId || "").startsWith("unknown:") ||
              String(msg.fromUserId || "").startsWith("mystery:") ||
              !USERS[msg.fromUserId];
            const replyTarget = isBounceOrUnknown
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
            const isUnknownSender =
              msg.isSystemBounce ||
              String(msg.fromUserId || "").startsWith("unknown:") ||
              String(msg.fromUserId || "").startsWith("mystery:") ||
              !USERS[msg.fromUserId];
            if (isUnknownSender) {
              participants.add(msg.fromName || msg.fromUserId || "unknown");
            } else if (msg.fromUserId !== store.userId) {
              participants.add(msg.fromName || msg.fromUserId);
            }
            (msg.toUserIds || []).forEach((uid, i) => {
              if (uid && uid !== store.userId) {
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
    const msgs = repo.loadMail(activeFolder, store.userId);
    if (!msgs.length) {
      listEl.innerHTML = `<p class="chatEmpty">No ${activeFolder} mail yet.</p>`;
      return;
    }

    listEl.innerHTML = msgs
      .map((m) => {
        const isUnread =
          activeFolder === "inbox" &&
          (!Array.isArray(m.readBy) || !m.readBy.includes(store.userId));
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
  syncFolderBadges();

  const unsubMail = repo.subscribeMail(() => {
    renderList();
    syncFolderBadges();
  });

  const unsubUnread = store.subscribe((ev) => {
    if (ev === "unread") syncFolderBadges();
  });

  renderList();
  syncFolderBadges();

  return () => {
    unsubMail();
    unsubUnread();
    closeModal();
    store.setMailActiveFolder(null);
  };
}
