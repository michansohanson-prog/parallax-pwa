import { USERS, repo } from "../repo.js";
import { store } from "../store.js";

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

export function mountChat(root) {
  let activeChannel = "party";
  const recipients = getRecipientOptions(store.userId);
  let selectedRecipient = recipients[0]?.id || "";

  root.innerHTML = `
    <section class="chatView">
      <div class="chatTabs chatTabs--two" role="tablist">
        ${CHANNELS.map(
          (c) => `
          <button class="chatTab ${c.id === activeChannel ? "chatTab--active" : ""}" type="button" role="tab" data-channel="${c.id}">
            ${c.label}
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

  if (whisperTarget && selectedRecipient) {
    whisperTarget.value = selectedRecipient;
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

  function renderFeed() {
    const msgs = repo.loadMessages(activeChannel, store.userId);
    if (!msgs.length) {
      feed.innerHTML = `<p class="chatEmpty">No ${activeChannel} messages yet.</p>`;
      return;
    }

    const frag = document.createDocumentFragment();
    msgs.forEach((m) => {
      const card = document.createElement("article");
      card.className = `chatMsg ${m.userId === store.userId ? "chatMsg--self" : ""} ${activeChannel === "whispers" ? "chatMsg--whisper" : ""}`;

      const meta = document.createElement("div");
      meta.className = "chatMsg__meta";

      const author = document.createElement("span");
      author.className = "chatMsg__author";
      author.textContent =
        activeChannel === "whispers"
          ? `${m.author} → ${m.toName || m.toUserId || "Unknown"}`
          : m.author;

      const time = document.createElement("span");
      time.textContent = m.time || "";
      meta.append(author, time);

      const body = document.createElement("p");
      body.className = "chatMsg__body";
      body.textContent = m.text;

      card.append(meta, body);
      frag.appendChild(card);
    });

    feed.replaceChildren(frag);
    feed.scrollTop = feed.scrollHeight;
  }

  root.querySelectorAll(".chatTab").forEach((tab) => {
    tab.addEventListener("click", () => {
      activeChannel = tab.dataset.channel;
      root
        .querySelectorAll(".chatTab")
        .forEach((t) => t.classList.toggle("chatTab--active", t === tab));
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

    repo.appendMessage(activeChannel, {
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
      time: new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
    });

    input.value = "";
    renderFeed();
  });

  const unsubscribeChat = repo.subscribeChat(() => {
    renderFeed();
  });

  syncComposerState();
  renderFeed();

  return () => {
    unsubscribeChat();
  };
}
