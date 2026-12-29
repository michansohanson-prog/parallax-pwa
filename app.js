// ===== Parallax — Home controller =====
// Player profile + editable stats. Persists to localStorage so changes survive
// reloads/closes. This is the current persistence layer; the project goal is
// live, real-time Supabase sync (see .clinerules/ParallaxApp.md). The
// loadState()/saveState() seam is where that swap-in happens.
const STORAGE_KEY = 'parallax.home.v1';

const DEFAULT_STATE = {
  name: 'Aetherion',
  level: 12,
  maxHp: 340,
  gold: 1250,
  items: ['Emberfang Blade', 'Voidweave Cloak', 'Starforge Charm']
};

let state = loadState();

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...DEFAULT_STATE, ...JSON.parse(raw) };
  } catch (e) {
    console.warn('State load failed — using defaults:', e);
  }
  return { ...DEFAULT_STATE };
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    console.warn('State save failed:', e);
  }
}

const $ = (sel) => document.querySelector(sel);

function render() {
  $('#playerName').textContent = state.name;
  $('#levelVal').textContent = state.level;
  $('#hpVal').textContent = state.maxHp.toLocaleString();
  $('#goldVal').textContent = state.gold.toLocaleString();
  renderItems();
}

function renderItems() {
  const list = $('#itemsList');
  list.innerHTML = '';
  state.items.forEach((name, i) => {
    const li = document.createElement('li');
    li.className = 'item';
    li.innerHTML =
      '<span class="item__name"></span>' +
      '<button class="item__remove" aria-label="Remove item" type="button">&times;</button>';
    li.querySelector('.item__name').textContent = name;
    li.querySelector('.item__remove').addEventListener('click', () => {
      state.items.splice(i, 1);
      saveState();
      renderItems();
    });
    list.appendChild(li);
  });
}

function addItem() {
  const val = $('#itemInput').value.trim();
  if (!val) return;
  state.items.push(val);
  $('#itemInput').value = '';
  saveState();
  renderItems();
}

// ===== Max HP update modal =====
const hpModal = $('#hpModal');
const hpInput = $('#hpInput');

function openHpModal() {
  hpInput.value = state.maxHp;
  hpModal.hidden = false;
  requestAnimationFrame(() => hpInput.focus());
}

function closeHpModal() {
  hpModal.hidden = true;
  hpInput.value = '';
}

function saveHp() {
  const next = parseInt(hpInput.value.trim(), 10);
  if (!Number.isFinite(next) || next < 1) return;
  state.maxHp = next;
  saveState();
  render();
  closeHpModal();
}

$('#hpUpdateBtn').addEventListener('click', openHpModal);
$('#hpConfirm').addEventListener('click', saveHp);
$('#hpCancel').addEventListener('click', closeHpModal);
hpInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') saveHp(); });
hpModal.addEventListener('click', (e) => { if (e.target === hpModal) closeHpModal(); });

// ===== Gold adjust modal =====
const goldModal = $('#goldModal');
const goldModalTotal = $('#goldModalTotal');
const GOLD_OPTIONS = [1, 5, 10, 25, 100];
let goldSign = 1; // +1 to add, -1 to subtract
let goldPending = state.gold; // live running total while the modal is open

function renderGoldPending() {
  goldModalTotal.textContent = goldPending.toLocaleString();
  const sign = goldSign > 0 ? '+' : '−';
  goldModal.querySelectorAll('.goldModal__sign').forEach((s) => { s.textContent = sign; });
}

function openGoldModal(sign) {
  goldSign = sign;
  goldPending = state.gold;
  goldModal.hidden = false;
  goldModal.classList.toggle('goldModal--inc', sign > 0);
  goldModal.classList.toggle('goldModal--dec', sign < 0);
  renderGoldPending();
}

function closeGoldModal() {
  goldModal.hidden = true;
}

function applyGold(amount) {
  goldPending = Math.max(0, goldPending + goldSign * amount);
  renderGoldPending();
}

function confirmGold() {
  state.gold = goldPending;
  saveState();
  render();
  closeGoldModal();
}

$('#goldIncBtn').addEventListener('click', () => openGoldModal(1));
$('#goldDecBtn').addEventListener('click', () => openGoldModal(-1));
goldModal.querySelectorAll('.goldModal__btn').forEach((btn) => {
  btn.addEventListener('click', () => applyGold(Number(btn.dataset.value)));
});
$('#goldModalCancel').addEventListener('click', closeGoldModal);
$('#goldModalConfirm').addEventListener('click', confirmGold);
goldModal.addEventListener('click', (e) => { if (e.target === goldModal) closeGoldModal(); });

// ===== Wire up =====

$('#addItemBtn').addEventListener('click', addItem);
$('#itemInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    addItem();
  }
});

const navOverlay = $('#navOverlay');
$('#navBtn').addEventListener('click', () => { navOverlay.hidden = false; });
$('#navClose').addEventListener('click', () => { navOverlay.hidden = true; });
navOverlay.addEventListener('click', (e) => {
  if (e.target === navOverlay) navOverlay.hidden = true; // click backdrop
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !navOverlay.hidden) navOverlay.hidden = true;
});
document.querySelectorAll('.navCard').forEach((card) => {
  card.addEventListener('click', () => {
    const label = card.querySelector('.navCard__label').textContent;
    console.log('Navigate to:', label);
    navOverlay.hidden = true;
  });
});

render();
