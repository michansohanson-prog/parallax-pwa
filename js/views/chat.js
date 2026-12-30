import { USERS, repo, getUserColor, getContactName } from "../repo.js";
import { store, isChatChannelUnread } from "../store.js";
import { createUserSelect } from "../ui/userSelect.js";

const CHANNELS = [
  { id: "party", label: "Party" },
  { id: "whispers", label: "Whispers" },
];

function getRecipientOptions(currentUserId) {
  const { party, npcs } = repo.getFriendsRoster(currentUserId);
  const all = [
    ...Object.entries(USERS)
      .filter(([id]) => id !== currentUserId)
      .map(([id, cfg]) => ({
        id,
        label: cfg.defaults?.name || id,
        color: cfg.color || getUserColor(id),
      })),
    ...party
      .filter((p) => p.id !== currentUserId)
      .map((p) => ({ id: p.id, label: p.name, color: p.color })),
    ...npcs
      .filter((n) => n.id !== currentUserId)
      .map((n) => ({ id: n.id, label: n.name, color: n.color })),
  ];
  const seen = new Set();
  return all.filter((opt) => {
    if (seen.has(opt.id)) return false;
    seen.add(opt.id);
    return true;
  });
}

function messageTimeMs(msg) {
  if (msg.createdAt) {
    const t = Date.parse(msg.createdAt);
    if (!Number.isNaN(t)) return t;
  }
  const match = /^(\d+)-/.exec(msg.id || "");
  return match ? Number(match[1]) : 0;
}

function getLocalDayKey(ms) {
  if (!ms) return "";
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatDayHeader(ms) {
  if (!ms) return "";
  const d = new Date(ms);
  const now = new Date();
  const todayKey = getLocalDayKey(now.getTime());
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayKey = getLocalDayKey(yesterday.getTime());
  const msgKey = getLocalDayKey(ms);

  if (msgKey === todayKey) return "Today";
  if (msgKey === yesterdayKey) return "Yesterday";

  const sameYear = d.getFullYear() === now.getFullYear();
  return d.toLocaleDateString([], {
    weekday: "short",
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

function createIdentitySpan(userId, label) {
  const span = document.createElement("span");
  span.className = "userIdentity";
  span.dataset.userId = userId || "";
  span.style.setProperty("--user-color", getUserColor(userId));
  span.textContent = label;
  return span;
}

export function mountChat(root) {
  let activeChannel = "party";
  const recipients = getRecipientOptions(store.userId);
  let selectedRecipient = recipients[0]?.id || "";

  let seenAtMount = { ...repo.loadChatSeen(store.userId) };
  const viewedChannels = new Set([activeChannel]);

  root.innerHTML = `
    <section class="chatView">
      <div class="chatTabs chatTabs--two" role="tablist">
        ${CHANNELS.map(
          (c) => `
          <button class="chatTab ${c.id === activeChannel ? "chatTab--active" : ""}" type="button" role="tab" data-channel="${c.id}">
            <span class="chatTab__label">${c.label}</span>
            <span class="chatTab__badge" data-badge="${c.id}" hidden aria-hidden="true">!</span>
          </button>
        `,
        ).join("")}
      </div>

      <div class="chatWhisperBar" id="whisperBar" hidden>
        <span class="chatWhisperBar__label" id="whisperLabel">Whisper to</span>
        <div id="whisperTargetSlot" class="chatWhisperBar__slot"></div>
      </div>

      <div class="chatFeed" id="chatFeed" aria-live="polite"></div>

      <form class="chatComposer" id="chatForm">
        <input type="text" id="chatInput" class="chatComposer__input" placeholder="Send a message…" maxlength="280" autocomplete="off" />
        <button class="chatComposer__send" type="submit">Send</button>
      </form>
    </section>
  `;

  const feed = root.querySelector("#chatFeed");
  const whisperBar = root.querySelector("#whisperBar");
  const whisperSlot = root.querySelector("#whisperTargetSlot");
  const input = root.querySelector("#chatInput");
  const tabs = Array.from(root.querySelectorAll(".chatTab"));

  const whisperSelect = createUserSelect({
    id: "whisperTarget",
    className: "chatSelect--compact",
    ariaLabel: "Whisper to",
    options: recipients,
    value: selectedRecipient,
    onChange: (nextId) => {
      selectedRecipient = nextId;
      syncComposerState();
    },
  });
  whisperSlot.replaceChildren(whisperSelect.element);

  function latestMsForChannel(channel) {
    const msgs = repo.loadMessages(channel, store.userId);
    let maxMs = 0;
    msgs.forEach((m) => {
      const ms = messageTimeMs(m);
      if (ms > maxMs) maxMs = ms;
    });
    return maxMs;
  }

  function syncTabBadges() {
    tabs.forEach((tab) => {
      const ch = tab.dataset.channel;
      const isActive = ch === activeChannel;
      const flagged = !isActive && isChatChannelUnread(store.unread, ch);
      tab.classList.toggle("chatTab--active", isActive);
      tab.classList.toggle("chatTab--unread", flagged);
      const badge = tab.querySelector(".chatTab__badge");
      if (badge) badge.hidden = !flagged;
    });
  }

  function syncComposerState() {
    const isWhisper = activeChannel === "whispers";
    whisperBar.hidden = !isWhisper;
    const targetName = getContactName(selectedRecipient);
    input.placeholder = isWhisper
      ? `Whisper to ${targetName}…`
      : "Message the party…";
  }

  function markChannelSeenNow(channel, updateBaseline = false) {
    if (!store.userId) return;
    const maxMs = latestMsForChannel(channel);
    const current = repo.loadChatSeen(store.userId);
    if (maxMs > (current[channel] || 0)) {
      const nextSeen = { ...current, [channel]: maxMs };
      repo.saveChatSeen(store.userId, nextSeen);
      if (updateBaseline) seenAtMount = nextSeen;
    }
    store.clearChatChannelUnread(channel);
  }

  function isMessageNew(msg) {
    if (msg.userId === store.userId) return false;
    const baseline = seenAtMount[activeChannel] || 0;
    return messageTimeMs(msg) > baseline;
  }

  function renderFeed() {
    const msgs = repo.loadMessages(activeChannel, store.userId);
    if (!msgs.length) {
      feed.innerHTML = `<p class="chatEmpty">No ${activeChannel} messages yet.</p>`;
      return;
    }

    const frag = document.createDocumentFragment();
    let lastDayKey = "";

    msgs.forEach((m) => {
      const ms = messageTimeMs(m);
      const dayKey = getLocalDayKey(ms);

      if (dayKey && dayKey !== lastDayKey) {
        const divider = document.createElement("div");
        divider.className = "chatDateDivider";
        const label = document.createElement("span");
        label.className = "chatDateDivider__label";
        label.textContent = formatDayHeader(ms);
        divider.appendChild(label);
        frag.appendChild(divider);
        lastDayKey = dayKey;
      }

      const isNew = isMessageNew(m);
      const senderColor = getUserColor(m.userId);
      const card = document.createElement("article");
      card.className = [
        "chatMsg",
        m.userId === store.userId ? "chatMsg--self" : "",
        activeChannel === "whispers" ? "chatMsg--whisper" : "",
        isNew ? "chatMsg--new" : "",
      ]
        .filter(Boolean)
        .join(" ");
      card.style.setProperty("--user-color", senderColor);

      const meta = document.createElement("div");
      meta.className = "chatMsg__meta";

      const author = document.createElement("span");
      author.className = "chatMsg__author";
      author.style.setProperty("--user-color", senderColor);

      if (activeChannel === "whispers") {
        author.append(createIdentitySpan(m.userId, m.author));
        const arrow = document.createElement("span");
        arrow.className = "chatMsg__arrow";
        arrow.textContent = " → ";
        author.append(
          arrow,
          createIdentitySpan(m.toUserId, m.toName || m.toUserId || "Unknown"),
        );
      } else {
        author.append(createIdentitySpan(m.userId, m.author));
      }

      const rightMeta = document.createElement("span");
      rightMeta.className = "chatMsg__metaRight";

      const time = document.createElement("span");
      time.textContent = m.time || "";
      rightMeta.appendChild(time);

      if (isNew) {
        const badge = document.createElement("span");
        badge.className = "chatMsg__badge";
        badge.textContent = "!";
        badge.title = "New message";
        badge.setAttribute("aria-label", "New message");
        rightMeta.appendChild(badge);
      }

      meta.append(author, rightMeta);

      const body = document.createElement("p");
      body.className = "chatMsg__body";
      body.textContent = m.text;

      card.append(meta, body);
      frag.appendChild(card);
    });

    feed.replaceChildren(frag);
    feed.scrollTop = feed.scrollHeight;
  }

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      markChannelSeenNow(activeChannel, false);

      activeChannel = tab.dataset.channel;
      viewedChannels.add(activeChannel);
      store.setChatActiveChannel(activeChannel);
      store.clearChatChannelUnread(activeChannel);

      syncTabBadges();
      syncComposerState();
      renderFeed();
    });
  });

  root.querySelector("#chatForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    if (activeChannel === "whispers" && !selectedRecipient) return;

    const now = new Date();
    const record = {
      userId: store.userId,
      author:
        store.player?.name ||
        USERS[store.userId]?.defaults?.name ||
        store.userId,
      toUserId: activeChannel === "whispers" ? selectedRecipient : null,
      toName:
        activeChannel === "whispers" ? getContactName(selectedRecipient) : null,
      text,
      time: now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      createdAt: now.toISOString(),
    };

    repo.appendMessage(activeChannel, record);
    markChannelSeenNow(activeChannel, true);

    input.value = "";
    renderFeed();
  });

  store.setChatActiveChannel(activeChannel);
  store.clearChatChannelUnread(activeChannel);

  const unsubscribeStore = store.subscribe((event) => {
    if (event === "unread") syncTabBadges();
  });

  const unsubscribeChat = repo.subscribeChat((payload) => {
    const incomingChannel = payload?.record?.channel;
    const fromSelf = payload?.record?.userId === store.userId;

    if (
      !fromSelf &&
      store.route === "chat" &&
      document.visibilityState === "visible" &&
      incomingChannel === activeChannel
    ) {
      store.clearChatChannelUnread(activeChannel);
    }

    renderFeed();
    syncTabBadges();
  });

  const unsubscribeSeen = repo.subscribeChatSeen((payload) => {
    if (payload?.userId === store.userId) {
      seenAtMount = { ...payload.seen };
      renderFeed();
    }
  });

  syncTabBadges();
  syncComposerState();
  renderFeed();

  return () => {
    unsubscribeStore();
    unsubscribeChat();
    unsubscribeSeen();
    whisperSelect.destroy();
    viewedChannels.forEach((ch) => markChannelSeenNow(ch, false));
    store.setChatActiveChannel(null);
  };
}
