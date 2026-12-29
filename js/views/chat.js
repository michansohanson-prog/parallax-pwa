import { USERS, repo } from "../repo.js";
import { store, isChatChannelUnread } from "../store.js";

const CHANNELS = [
  { id: "party", label: "Party" },
  { id: "whispers", label: "Whispers" },
];

function getRecipientOptions(currentUserId) {
  return Object.entries(USERS)
    .filter(([id]) => id !== currentUserId)
    .map(([id, cfg]) => ({
      id,
      label: cfg.defaults?.name || id,
    }));
}

function messageTimeMs(msg) {
  if (msg.createdAt) {
    const t = Date.parse(msg.createdAt);
    if (!Number.isNaN(t)) return t;
  }
  const match = /^(\d+)-/.exec(msg.id || "");
  return match ? Number(match[1]) : 0;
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
        <label class="chatWhisperBar__label" for="whisperTarget">Whisper to</label>
        <select id="whisperTarget" class="chatSelect">
          ${recipients.map((r) => `<option value="${r.id}">${r.label}</option>`).join("")}
        </select>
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
  const whisperTarget = root.querySelector("#whisperTarget");
  const input = root.querySelector("#chatInput");
  const tabs = Array.from(root.querySelectorAll(".chatTab"));

  if (whisperTarget && selectedRecipient) {
    whisperTarget.value = selectedRecipient;
  }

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
    const targetName =
      USERS[selectedRecipient]?.defaults?.name || selectedRecipient;
    input.placeholder = isWhisper
      ? `Whisper to ${targetName}…`
      : "Message the party…";
  }

  function markChannelSeenNow(channel) {
    const maxMs = latestMsForChannel(channel);
    const current = repo.loadChatSeen(store.userId);
    if (maxMs > (current[channel] || 0)) {
      const nextSeen = { ...current, [channel]: maxMs };
      repo.saveChatSeen(store.userId, nextSeen);
      seenAtMount = nextSeen;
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
    msgs.forEach((m) => {
      const isNew = isMessageNew(m);
      const card = document.createElement("article");
      card.className = [
        "chatMsg",
        m.userId === store.userId ? "chatMsg--self" : "",
        activeChannel === "whispers" ? "chatMsg--whisper" : "",
        isNew ? "chatMsg--new" : "",
      ]
        .filter(Boolean)
        .join(" ");

      const meta = document.createElement("div");
      meta.className = "chatMsg__meta";

      const author = document.createElement("span");
      author.className = "chatMsg__author";
      author.textContent =
        activeChannel === "whispers"
          ? `${m.author} → ${m.toName || m.toUserId || "Unknown"}`
          : m.author;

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
      // Mark the channel being left as seen
      markChannelSeenNow(activeChannel);

      activeChannel = tab.dataset.channel;
      viewedChannels.add(activeChannel);
      store.setChatActiveChannel(activeChannel);
      // Entering this tab clears its tab badge (and nav badge if nothing else unread)
      store.clearChatChannelUnread(activeChannel);

      syncTabBadges();
      syncComposerState();
      renderFeed();
    });
  });

  whisperTarget?.addEventListener("change", () => {
    selectedRecipient = whisperTarget.value;
    syncComposerState();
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
        activeChannel === "whispers"
          ? USERS[selectedRecipient]?.defaults?.name || selectedRecipient
          : null,
      text,
      time: now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      createdAt: now.toISOString(),
    };

    repo.appendMessage(activeChannel, record);
    markChannelSeenNow(activeChannel);

    input.value = "";
    renderFeed();
  });

  // Entering Chat clears the nav button badge, while keeping any other-channel tab badge
  // until that tab is actually opened.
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
      // Same channel while viewing Chat: keep nav button & tab clean; message gets `!`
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
    viewedChannels.forEach((ch) => markChannelSeenNow(ch));
    store.setChatActiveChannel(null);
  };
}
