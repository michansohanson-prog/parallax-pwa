import { repo, getUserColor } from "../repo.js";
import { store } from "../store.js";
import { gameAudio, GAME_OVER_AUDIO_DURATION_MS } from "../gameAudio.js";

const GLYPH_SYMBOLS = ["◆", "◈", "⬡", "✦", "⟁", "◇", "⬢", "✧", "⟐"];
const PAD_FLASH_CLASSES = [
  "glyphPad--active",
  "glyphPad--hit",
  "glyphPad--decoy",
  "glyphPad--miss",
];
const GAME_OVER_LOCK_MS = GAME_OVER_AUDIO_DURATION_MS + 1000;

const GAMES_CATALOG = [
  {
    id: "glyph-breach",
    title: "Glyph Breach",
    tag: "Memory • Speed",
    summary: "Mirror the neon relay sequence before the signal decays.",
    icon: "◆",
  },
];

function escapeHtml(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function mountGames(root, modalHost) {
  let activeGameId = null;
  let unsubDestroy = null;
  let modalEscHandler = null;
  let modalUnlockTimer = null;

  function clearModalUnlockTimer() {
    if (modalUnlockTimer) {
      clearTimeout(modalUnlockTimer);
      modalUnlockTimer = null;
    }
  }

  function closeModal() {
    clearModalUnlockTimer();
    if (!modalHost) return;
    modalHost.hidden = true;
    modalHost.innerHTML = "";
    if (modalEscHandler) {
      document.removeEventListener("keydown", modalEscHandler);
      modalEscHandler = null;
    }
  }

  function openModal(html, wireFn, lockMs = 0) {
    if (!modalHost) return;
    clearModalUnlockTimer();
    modalHost.innerHTML = `<div class="modal__panel" role="dialog" aria-modal="true">${html}</div>`;
    modalHost.hidden = false;

    const panel = modalHost.querySelector(".modal__panel");
    const actionsEl = modalHost.querySelector(".modal__actions");
    const actionButtons = Array.from(
      modalHost.querySelectorAll(".modal__actions button"),
    );

    let locked = lockMs > 0;
    if (locked) {
      actionsEl?.classList.add("modal__actions--locked");
      actionButtons.forEach((btn) => {
        btn.disabled = true;
      });
      modalUnlockTimer = setTimeout(() => {
        locked = false;
        modalUnlockTimer = null;
        actionsEl?.classList.remove("modal__actions--locked");
        actionButtons.forEach((btn) => {
          btn.disabled = false;
        });
      }, lockMs);
    }

    const onBackdrop = (e) => {
      if (locked) return;
      if (e.target === modalHost) cleanup();
    };
    const onPanelPointerDown = (e) => {
      if (locked) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    const cleanup = () => {
      clearModalUnlockTimer();
      modalHost.removeEventListener("click", onBackdrop);
      panel?.removeEventListener("pointerdown", onPanelPointerDown);
      closeModal();
    };

    modalHost.addEventListener("click", onBackdrop);
    panel?.addEventListener("pointerdown", onPanelPointerDown);
    modalEscHandler = (e) => {
      if (locked) return;
      if (e.key === "Escape") cleanup();
    };
    document.addEventListener("keydown", modalEscHandler);
    wireFn(cleanup);
  }

  function renderHub() {
    if (unsubDestroy) {
      unsubDestroy();
      unsubDestroy = null;
    }
    const scores = repo.loadGameScores(store.userId);
    const userColor = getUserColor(store.userId);
    const muted = gameAudio.isMuted();

    root.innerHTML = `
      <section class="gamesHub">
        <div class="gamesTopBar">
          <span class="gamesTopBar__label">Arcade</span>
          <button
            type="button"
            class="friendCard__edit gameSoundBtn"
            id="hubSoundBtn"
            aria-pressed="${muted}"
          >
            ${muted ? "🔇 Muted" : "🔊 Sound On"}
          </button>
        </div>
        <div class="gamesGrid">
          ${GAMES_CATALOG.map((g) => {
            const best = Number(scores[g.id] || 0);
            return `
              <button
                type="button"
                class="gameCard"
                data-game-id="${escapeHtml(g.id)}"
                style="--user-color:${userColor}"
              >
                <div class="gameCard__icon" aria-hidden="true">${g.icon}</div>
                <div class="gameCard__body">
                  <span class="gameCard__tag">${escapeHtml(g.tag)}</span>
                  <h2 class="gameCard__title">${escapeHtml(g.title)}</h2>
                  <p class="gameCard__summary">${escapeHtml(g.summary)}</p>
                  <span class="gameCard__best">Best: ${best}</span>
                </div>
              </button>
            `;
          }).join("")}
        </div>
      </section>
    `;

    root.querySelector("#hubSoundBtn")?.addEventListener("click", () => {
      gameAudio.toggleMute();
      renderHub();
    });

    root.querySelectorAll(".gameCard").forEach((btn) => {
      btn.addEventListener("click", () => {
        gameAudio.unlock();
        gameAudio.playUiTap();
        activeGameId = btn.dataset.gameId;
        renderGlyphBreach();
      });
    });
  }

  function renderGlyphBreach() {
    if (unsubDestroy) {
      unsubDestroy();
      unsubDestroy = null;
    }

    const userColor = getUserColor(store.userId);
    let bestScore = Number(
      repo.loadGameScores(store.userId)["glyph-breach"] || 0,
    );

    let wave = 1;
    let score = 0;
    let strikes = 0;
    const maxStrikes = 2;

    let phase = "idle"; // "idle" | "showing" | "input" | "over"
    let sequence = [];
    let playerIndex = 0;
    let timerId = null;
    let roundDeadline = 0;
    let roundDuration = 0;
    let rafId = null;
    const timeouts = new Set();
    const padFlashTimers = new Map();

    function schedule(fn, ms) {
      const id = setTimeout(() => {
        timeouts.delete(id);
        fn();
      }, ms);
      timeouts.add(id);
      return id;
    }

    function clearPadHighlights() {
      padFlashTimers.forEach((id) => {
        clearTimeout(id);
        timeouts.delete(id);
      });
      padFlashTimers.clear();
      pads.forEach((pad) => {
        pad.classList.remove(...PAD_FLASH_CLASSES);
      });
    }

    function clearTimers() {
      timeouts.forEach((id) => clearTimeout(id));
      timeouts.clear();
      padFlashTimers.clear();
      if (timerId) {
        clearTimeout(timerId);
        timerId = null;
      }
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      clearPadHighlights();
    }

    const initialMuted = gameAudio.isMuted();

    root.innerHTML = `
      <section class="gameStage" style="--user-color:${userColor}">
        <div class="gameTopBar">
          <button type="button" class="friendCard__edit" id="gameBackBtn">← Games</button>
          <span class="gameTopBar__title">Glyph Breach</span>
          <div class="gameTopBar__right">
            <button
              type="button"
              class="friendCard__edit gameSoundBtn"
              id="stageSoundBtn"
              aria-pressed="${initialMuted}"
            >
              ${initialMuted ? "🔇" : "🔊"}
            </button>
            <span class="gameTopBar__best" id="gameBest">Best ${bestScore}</span>
          </div>
        </div>

        <div class="gameHud">
          <div class="gameHud__stat">
            <span class="gameHud__label">Wave</span>
            <span class="gameHud__val" id="gameWave">1</span>
          </div>
          <div class="gameHud__stat">
            <span class="gameHud__label">Score</span>
            <span class="gameHud__val" id="gameScore">0</span>
          </div>
          <div class="gameHud__stat">
            <span class="gameHud__label">Strikes</span>
            <span class="gameHud__val gameHud__strikes" id="gameStrikes">0 / ${maxStrikes}</span>
          </div>
        </div>

        <div class="gameTimerTrack" aria-hidden="true">
          <div class="gameTimerFill" id="gameTimerFill"></div>
        </div>

        <p class="gameStatus" id="gameStatus" aria-live="polite">Tap Start to initiate breach.</p>

        <div class="glyphGrid" id="glyphGrid" role="group" aria-label="Glyph pad">
          ${GLYPH_SYMBOLS.map(
            (sym, i) => `
            <button
              type="button"
              class="glyphPad"
              data-idx="${i}"
              aria-label="Glyph ${i + 1}"
              disabled
            >
              <span class="glyphPad__sym">${sym}</span>
            </button>
          `,
          ).join("")}
        </div>

        <div class="gameFooter">
          <button type="button" class="modal__confirm gameStartBtn" id="gameStartBtn">Start Breach</button>
        </div>
      </section>
    `;

    const pads = Array.from(root.querySelectorAll(".glyphPad"));
    const statusEl = root.querySelector("#gameStatus");
    const waveEl = root.querySelector("#gameWave");
    const scoreEl = root.querySelector("#gameScore");
    const strikesEl = root.querySelector("#gameStrikes");
    const bestEl = root.querySelector("#gameBest");
    const timerFill = root.querySelector("#gameTimerFill");
    const startBtn = root.querySelector("#gameStartBtn");
    const soundBtn = root.querySelector("#stageSoundBtn");

    function syncSoundBtn() {
      const muted = gameAudio.isMuted();
      soundBtn.textContent = muted ? "🔇" : "🔊";
      soundBtn.setAttribute("aria-pressed", String(muted));
    }

    soundBtn?.addEventListener("click", () => {
      gameAudio.toggleMute();
      syncSoundBtn();
    });

    function updateHud() {
      waveEl.textContent = String(wave);
      scoreEl.textContent = String(score);
      strikesEl.textContent = `${strikes} / ${maxStrikes}`;
      bestEl.textContent = `Best ${bestScore}`;
    }

    function setPadsDisabled(disabled) {
      pads.forEach((p) => {
        p.disabled = disabled;
      });
    }

    function flashPad(idx, cls = "glyphPad--active", ms = 320) {
      const pad = pads[idx];
      if (!pad) return;

      const prevTimer = padFlashTimers.get(idx);
      if (prevTimer) {
        clearTimeout(prevTimer);
        timeouts.delete(prevTimer);
        padFlashTimers.delete(idx);
      }

      pad.classList.remove(...PAD_FLASH_CLASSES);
      void pad.offsetWidth;
      pad.classList.add(cls);

      const timer = setTimeout(() => {
        pad.classList.remove(...PAD_FLASH_CLASSES);
        padFlashTimers.delete(idx);
        timeouts.delete(timer);
      }, ms);

      padFlashTimers.set(idx, timer);
      timeouts.add(timer);
    }

    function tickTimerBar() {
      if (phase !== "input") return;
      const remaining = Math.max(0, roundDeadline - performance.now());
      const pct = roundDuration > 0 ? (remaining / roundDuration) * 100 : 0;
      timerFill.style.transform = `scaleX(${pct / 100})`;
      if (remaining > 0) {
        rafId = requestAnimationFrame(tickTimerBar);
      }
    }

    function handleGameOver(reason) {
      clearTimers();
      phase = "over";
      setPadsDisabled(true);
      timerFill.style.transform = "scaleX(0)";
      gameAudio.playGameOver();

      const isNewBest = score > bestScore;
      if (isNewBest) {
        bestScore = score;
        repo.saveGameHighScore(store.userId, "glyph-breach", bestScore);
      }
      updateHud();
      statusEl.textContent = reason;
      startBtn.textContent = "Retry";
      startBtn.hidden = false;
      startBtn.disabled = true;

      schedule(() => {
        if (phase === "over") startBtn.disabled = false;
      }, GAME_OVER_LOCK_MS);

      openModal(
        `
          <h2 class="modal__title">Breach Failed</h2>
          <p class="modal__copy">${escapeHtml(reason)}</p>
          <p class="modal__copy">
            <strong>Wave:</strong> ${wave} &nbsp;•&nbsp;
            <strong>Score:</strong> ${score}
            ${isNewBest ? `<br><span class="gameNewBest">NEW PERSONAL BEST</span>` : ""}
          </p>
          <div class="modal__actions">
            <button class="modal__cancel" id="goHubBtn" type="button">Games</button>
            <button class="modal__confirm" id="goRetryBtn" type="button">Play Again</button>
          </div>
        `,
        (cleanup) => {
          modalHost.querySelector("#goHubBtn").addEventListener("click", () => {
            gameAudio.playUiTap();
            cleanup();
            activeGameId = null;
            renderHub();
          });
          modalHost
            .querySelector("#goRetryBtn")
            .addEventListener("click", () => {
              gameAudio.unlock();
              cleanup();
              startNewRun();
            });
        },
        GAME_OVER_LOCK_MS,
      );
    }

    function startInputTimer() {
      roundDuration = Math.max(2600, 6500 + sequence.length * 450 - wave * 280);
      roundDeadline = performance.now() + roundDuration;
      timerFill.style.transform = "scaleX(1)";
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(tickTimerBar);

      timerId = schedule(() => {
        if (phase !== "input") return;
        strikes += 1;
        updateHud();
        gameAudio.playStrike();
        if (strikes >= maxStrikes) {
          handleGameOver("Signal decayed — out of time.");
        } else {
          statusEl.textContent = "Timeout! 1 strike remaining — replaying…";
          playSequence();
        }
      }, roundDuration);
    }

    function playSequence() {
      clearTimers();
      phase = "showing";
      setPadsDisabled(true);
      playerIndex = 0;
      timerFill.style.transform = "scaleX(1)";
      statusEl.textContent = `Watch sequence (${sequence.length})…`;

      const stepMs = Math.max(260, 620 - wave * 32);
      const flashMs = Math.max(170, Math.round(stepMs * 0.62));
      const hasDecoy = wave >= 4;

      let cursor = 380;
      sequence.forEach((padIdx, i) => {
        if (hasDecoy && i === Math.floor(sequence.length / 2)) {
          const decoyIdx = (padIdx + 1 + Math.floor(Math.random() * 7)) % 9;
          schedule(() => {
            flashPad(decoyIdx, "glyphPad--decoy", flashMs);
            gameAudio.playDecoyPulse(decoyIdx);
          }, cursor);
          cursor += stepMs;
        }
        schedule(() => {
          flashPad(padIdx, "glyphPad--active", flashMs);
          gameAudio.playSequenceCue(padIdx, flashMs);
        }, cursor);
        cursor += stepMs;
      });

      schedule(() => {
        clearPadHighlights();
        phase = "input";
        setPadsDisabled(false);
        statusEl.textContent = hasDecoy
          ? "Repeat sequence (ignore pink decoys)"
          : "Repeat the sequence";
        startInputTimer();
      }, cursor + 80);
    }

    function nextWave() {
      wave += 1;
      sequence.push(Math.floor(Math.random() * 9));
      updateHud();
      schedule(() => playSequence(), 450);
    }

    function startNewRun() {
      gameAudio.unlock();
      clearTimers();
      wave = 1;
      score = 0;
      strikes = 0;
      sequence = [
        Math.floor(Math.random() * 9),
        Math.floor(Math.random() * 9),
        Math.floor(Math.random() * 9),
      ];
      startBtn.disabled = false;
      startBtn.hidden = true;
      updateHud();
      playSequence();
    }

    pads.forEach((pad) => {
      pad.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        gameAudio.unlock();
        if (phase !== "input") return;
        const idx = Number(pad.dataset.idx);
        const expected = sequence[playerIndex];

        if (idx === expected) {
          flashPad(idx, "glyphPad--hit", 180);
          gameAudio.playHit(idx, playerIndex);
          playerIndex += 1;
          score += 10 * wave;
          updateHud();

          if (playerIndex >= sequence.length) {
            if (timerId) {
              clearTimeout(timerId);
              timerId = null;
            }
            if (rafId) {
              cancelAnimationFrame(rafId);
              rafId = null;
            }
            phase = "showing";
            setPadsDisabled(true);
            score += 50 * wave;
            if (score > bestScore) {
              bestScore = score;
              repo.saveGameHighScore(store.userId, "glyph-breach", bestScore);
            }
            updateHud();
            gameAudio.playWaveClear(wave);
            statusEl.textContent = `Wave ${wave} cleared!`;
            nextWave();
          }
        } else {
          flashPad(idx, "glyphPad--miss", 260);
          gameAudio.playStrike();
          if (timerId) {
            clearTimeout(timerId);
            timerId = null;
          }
          if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = null;
          }
          strikes += 1;
          updateHud();
          if (strikes >= maxStrikes) {
            handleGameOver("Corrupted input — relay locked out.");
          } else {
            phase = "showing";
            setPadsDisabled(true);
            statusEl.textContent = "Wrong glyph! 1 strike left — replaying…";
            schedule(() => playSequence(), 650);
          }
        }
      });
    });

    startBtn.addEventListener("click", startNewRun);
    root.querySelector("#gameBackBtn").addEventListener("click", () => {
      gameAudio.playUiTap();
      clearTimers();
      activeGameId = null;
      renderHub();
    });

    unsubDestroy = () => {
      clearTimers();
      clearModalUnlockTimer();
    };
  }

  renderHub();

  return () => {
    if (unsubDestroy) unsubDestroy();
    closeModal();
  };
}
