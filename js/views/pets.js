const VIDEO_SRC = "assets/animations/owl_baby_lvl1.mp4";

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
        <video
          id="petVideo"
          class="petVideo"
          src="${VIDEO_SRC}"
          autoplay
          loop
          muted
          playsinline
          preload="auto"
          aria-label="Baby Owl idling"
        ></video>
      </div>

      <div class="petsActions">
        <button class="petActionBtn" type="button" data-action="pet">Pet</button>
        <button class="petActionBtn" type="button" data-action="feed">Feed</button>
        <button class="petActionBtn" type="button" data-action="sleep">Sleep</button>
      </div>
    </section>
  `;

  const video = root.querySelector("#petVideo");
  video?.play().catch(() => {});

  const onActionClick = (e) => {
    const btn = e.target.closest(".petActionBtn");
    if (!btn) return;
  };

  root.addEventListener("click", onActionClick);

  return () => {
    root.removeEventListener("click", onActionClick);
    if (video) {
      video.pause();
      video.removeAttribute("src");
      video.load();
    }
  };
}
