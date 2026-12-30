const META = {
  lore: {
    icon: "📖",
    title: "Lore",
    copy: "Campaign codex and session notes coming soon.",
  },
  pets: {
    icon: "🐉",
    title: "Pets",
    copy: "Companions, familiars, and mounts coming soon.",
  },
  games: {
    icon: "🎮",
    title: "Games",
    copy: "Tabletop dice rollers and mini-games coming soon.",
  },
};

export function mountPlaceholder(root, route) {
  const m = META[route] || {
    icon: "◆",
    title: route.toUpperCase(),
    copy: "Module coming soon.",
  };
  root.innerHTML = `
    <section class="stubView">
      <div class="stubView__icon">${m.icon}</div>
      <h1 class="stubView__title">${m.title}</h1>
      <p class="stubView__copy">${m.copy}</p>
    </section>
  `;
  return () => {};
}
