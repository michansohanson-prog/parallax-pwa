import { getUserColor, sanitizeCssColor } from "../repo.js";

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/**
 * Reusable identity-colored dropdown control.
 * options: Array<{ id: string, label: string, color?: string }>
 */
export function createUserSelect({
  id = "",
  className = "",
  ariaLabel = "Select recipient",
  options = [],
  value = "",
  onChange = () => {},
}) {
  const list = options.map((opt) => ({
    id: opt.id,
    label: opt.label,
    color: sanitizeCssColor(opt.color || getUserColor(opt.id)),
  }));

  let selectedId = list.some((o) => o.id === value)
    ? value
    : (list[0]?.id ?? "");
  let isOpen = false;

  const root = document.createElement("div");
  root.className = `userSelect ${className}`.trim();
  if (id) root.id = id;

  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "userSelect__trigger";
  trigger.setAttribute("aria-haspopup", "listbox");
  trigger.setAttribute("aria-expanded", "false");
  trigger.setAttribute("aria-label", ariaLabel);

  const menu = document.createElement("div");
  menu.className = "userSelect__menu";
  menu.setAttribute("role", "listbox");
  menu.hidden = true;

  function currentOption() {
    return list.find((o) => o.id === selectedId) || null;
  }

  function renderTrigger() {
    const opt = currentOption();
    if (!opt) {
      trigger.style.removeProperty("--user-color");
      trigger.innerHTML = `<span class="userSelect__label">None</span><span class="userSelect__caret" aria-hidden="true">▾</span>`;
      return;
    }
    trigger.style.setProperty("--user-color", opt.color);
    trigger.innerHTML = `
      <span class="userSelect__value">
        <span class="userSelect__swatch" aria-hidden="true"></span>
        <span class="userSelect__label userIdentity">${escapeHtml(opt.label)}</span>
      </span>
      <span class="userSelect__caret" aria-hidden="true">▾</span>
    `;
  }

  function renderMenu() {
    menu.innerHTML = list
      .map((opt) => {
        const active = opt.id === selectedId;
        return `
          <button
            type="button"
            role="option"
            class="userSelect__option ${active ? "userSelect__option--selected" : ""}"
            data-value="${escapeHtml(opt.id)}"
            aria-selected="${active}"
            style="--user-color:${opt.color}"
          >
            <span class="userSelect__swatch" aria-hidden="true"></span>
            <span class="userSelect__label userIdentity">${escapeHtml(opt.label)}</span>
          </button>
        `;
      })
      .join("");

    menu.querySelectorAll(".userSelect__option").forEach((btn) => {
      btn.addEventListener("click", () => {
        setValue(btn.dataset.value, true);
        close();
        trigger.focus();
      });
    });
  }

  function open() {
    if (isOpen || !list.length) return;
    isOpen = true;
    renderMenu();
    menu.hidden = false;
    root.classList.add("userSelect--open");
    trigger.setAttribute("aria-expanded", "true");
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    menu.hidden = true;
    root.classList.remove("userSelect--open");
    trigger.setAttribute("aria-expanded", "false");
  }

  function setValue(nextId, emit = false) {
    if (!list.some((o) => o.id === nextId)) return;
    const changed = nextId !== selectedId;
    selectedId = nextId;
    renderTrigger();
    if (isOpen) renderMenu();
    if (emit && changed) onChange(selectedId);
  }

  function stepSelection(delta) {
    if (!list.length) return;
    const idx = Math.max(
      0,
      list.findIndex((o) => o.id === selectedId),
    );
    const nextIdx = (idx + delta + list.length) % list.length;
    setValue(list[nextIdx].id, true);
  }

  trigger.addEventListener("click", () => {
    if (isOpen) close();
    else open();
  });

  trigger.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!isOpen) open();
      else stepSelection(1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!isOpen) open();
      else stepSelection(-1);
    } else if (e.key === "Escape") {
      close();
    }
  });

  menu.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
      trigger.focus();
    }
  });

  const onDocClick = (e) => {
    if (!root.contains(e.target)) close();
  };
  document.addEventListener("click", onDocClick);

  root.append(trigger, menu);
  renderTrigger();

  return {
    element: root,
    getValue: () => selectedId,
    setValue: (nextId) => setValue(nextId, false),
    close,
    destroy: () => {
      close();
      document.removeEventListener("click", onDocClick);
    },
  };
}
