const FRAME_COUNT = 10;
const FRAME_W = 768;
const FRAME_H = 1344;
const LOOP_MS = 2000;
const FRAME_MS = LOOP_MS / FRAME_COUNT;
const SPRITE_SRC = "assets/animations/owl_lvl1_idle_00001_.webp";

export function mountPets(root) {
  root.innerHTML = `
    <section class="petsView">
      <header class="petsTopBar">
        <span class="petsTopBar__label">Companion</span>
        <div class="petsSelectWrap">
          <select id="petSelect" class="petsSelect" aria-label="Select pet">
            <option value="baby-owl">Baby Owl</option>
          </select>
        </div>
      </header>

      <div class="petsHero">
        <h1 class="petsHero__title">Baby Owl</h1>
        <p class="petsHero__level">Lvl 1</p>
      </div>

      <div class="petsStage" aria-label="Baby Owl idle animation">
        <canvas
          id="petCanvas"
          class="petCanvas"
          width="${FRAME_W}"
          height="${FRAME_H}"
          role="img"
          aria-label="Baby Owl idling"
        ></canvas>
      </div>

      <div class="petsActions">
        <button class="petActionBtn" type="button" data-action="pet">Pet</button>
        <button class="petActionBtn" type="button" data-action="feed">Feed</button>
        <button class="petActionBtn" type="button" data-action="sleep">Sleep</button>
      </div>
    </section>
  `;

  const canvas = root.querySelector("#petCanvas");
  const ctx = canvas?.getContext("2d");
  const sheet = new Image();
  sheet.src = SPRITE_SRC;

  let rafId = 0;
  let destroyed = false;
  let startTime = 0;
  let lastFrame = -1;

  const drawFrame = (frameIndex) => {
    if (!ctx || !sheet.complete || sheet.naturalWidth === 0) return;
    const sheetFrameW = sheet.naturalWidth / FRAME_COUNT;
    const sheetFrameH = sheet.naturalHeight;
    const sx = frameIndex * sheetFrameW;
    ctx.clearRect(0, 0, FRAME_W, FRAME_H);
    ctx.drawImage(
      sheet,
      sx,
      0,
      sheetFrameW,
      sheetFrameH,
      0,
      0,
      FRAME_W,
      FRAME_H,
    );
  };

  const tick = (now) => {
    if (destroyed) return;
    if (!startTime) startTime = now;
    const elapsed = (now - startTime) % LOOP_MS;
    const frameIndex = Math.floor(elapsed / FRAME_MS) % FRAME_COUNT;
    if (frameIndex !== lastFrame) {
      lastFrame = frameIndex;
      drawFrame(frameIndex);
    }
    rafId = requestAnimationFrame(tick);
  };

  sheet.addEventListener("load", () => {
    if (destroyed) return;
    lastFrame = -1;
    startTime = performance.now();
    drawFrame(0);
  });

  rafId = requestAnimationFrame(tick);

  const onActionClick = (e) => {
    const btn = e.target.closest(".petActionBtn");
    if (!btn) return;
  };

  root.addEventListener("click", onActionClick);

  return () => {
    destroyed = true;
    cancelAnimationFrame(rafId);
    root.removeEventListener("click", onActionClick);
  };
}
