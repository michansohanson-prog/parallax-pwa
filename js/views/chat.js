import { repo } from "../repo.js";
import { store } from "../store.js";

const CHANNELS = [
  { id: "party", label: "Party" },
  { id: "whispers", label: "Whispers" },
  { id: "trades", label: "Trade Log" },
];

export function mountChat(root) {
  let activeChannel = "party";

  root.innerHTML = `
    <section class="chatView">
      <div class="chatTabs" role="tablist">
        ${CHANNELS.map(
          (c) => `
          <button class="chatTab ${c.id === activeChannel ? "chatTab--active" : ""}" type="button" data-channel="${c.id}">
            ${c.label}
          </button>
        `,
        ).join("")}
      </div>
      <div class="chatFeed" id="chatFeed" aria-live="polite"></div>
      <form class="chatComposer" id="chatForm">
        <input type="text" id="chatInput" class="chatComposer__input" placeholder="Send a message…" maxlength="280" autocomplete="off" />
        <button class="chatComposer__send" type="submit">Send</button>
      </form>
    </section>
  `;

  const feed = root.querySelector("#chatFeed");

  function renderFeed() {
    const msgs = repo.loadMessages(activeChannel);
    if (!msgs.length) {
      feed.innerHTML = `<p class="chatEmpty">No messages in ${activeChannel} yet.</p>`;
      return;
    }
    const frag = document.createDocumentFragment();
    msgs.forEach((m) => {
      const card = document.createElement("article");
      card.className = `chatMsg ${m.userId === store.userId ? "chatMsg--self" : ""}`;
      const meta = document.createElement("div");
      meta.className = "chatMsg__meta";
      const author = document.createElement("span");
      author.className = "chatMsg__author";
      author.textContent = m.author;
      const time = document.createElement("span");
      time.textContent = m.time;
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
      renderFeed();
    });
  });

  root.querySelector("#chatForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = root.querySelector("#chatInput");
    const text = input.value.trim();
    if (!text) return;
    repo.appendMessage(activeChannel, {
      userId: store.userId,
      author: store.player?.name || store.userId,
      text,
      time: new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
    });
    input.value = "";
    renderFeed();
  });

  renderFeed();
  return () => {}; // Unsubscribe Supabase Realtime channel here later
}
