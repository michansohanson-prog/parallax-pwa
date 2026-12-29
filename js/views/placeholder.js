const META = {
  inventory: {
    icon: "🎒",
    title: "Inventory",
    copy: "Personal bags, party stash, and QR item scanner hook.",
  },
  mail: {
    icon: "✉️",
    title: "Mail",
    copy: "Async notes, quest scrolls, and trade offers.",
  },
  maps: { icon: "🗺️", title: "Maps", copy: "Region & dungeon pin overlays." },
  lore: {
    icon: "📖",
    title: "Lore",
    copy: "Campaign codex and session recaps.",
  },
  pets: {
    icon: "🐉",
    title: "Pets",
    copy: "Shared companion status and care.",
  },
  games: {
    icon: "🎮",
    title: "Games",
    copy: "Table mini-games and dice rollers.",
  },
  friends: {
    icon: "👥",
    title: "Friends",
    copy: "Party roster, live HP/AC, and admin controls.",
  },
};

export function mountPlaceholder(root, route) {
  const info = META[route] || {
    icon: "◆",
    title: route,
    copy: "Under construction.",
  };
  root.innerHTML = `
    <section class="stubView">
      <div class="stubView__icon">${info.icon}</div>
      <h2 class="stubView__title">${info.title}</h2>
      <p class="stubView__copy">${info.copy}</p>
    </section>
  `;
  return () => {};
}
