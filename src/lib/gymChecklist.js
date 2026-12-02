// Pre-gym checklist: what to pack before leaving for the gym.
// Lives on this device only (localStorage). Checks belong to one calendar day and clear the next morning.
import { todayISO, uid } from './utils.js';

export const CHECKLIST_MODES = [
  { id: 'home', label: 'Gym then home' },
  { id: 'work', label: 'Gym then work' },
];

// `modes` lists which trips an item belongs to. Order here is the order on screen.
const both = ['home', 'work'];
export const DEFAULT_CHECKLIST_ITEMS = [
  { id: 'gc-medication', label: 'Morning medication', mustHave: true, modes: both },
  { id: 'gc-gym-shoes', label: 'Gym shoes', mustHave: true, modes: both },
  { id: 'gc-wallet', label: 'Wallet (work keycard inside)', mustHave: true, modes: both },
  { id: 'gc-headphones', label: 'Headphones', mustHave: true, modes: both },
  { id: 'gc-water', label: 'Water bottle', mustHave: true, modes: both },
  { id: 'gc-laptop', label: 'Work laptop', mustHave: true, modes: both },
  { id: 'gc-laptop-cord', label: 'Laptop power cord', mustHave: true, modes: both },
  { id: 'gc-notebook', label: 'Notebook and pen', mustHave: true, modes: both },
  { id: 'gc-work-clothes', label: 'Work clothes', mustHave: true, modes: ['work'] },
  { id: 'gc-belt', label: 'Belt', mustHave: true, modes: ['work'] },
  { id: 'gc-work-shoes', label: 'Work shoes', mustHave: true, modes: ['work'] },
  { id: 'gc-underwear-socks', label: 'Underwear and socks', mustHave: true, modes: ['work'] },
  { id: 'gc-toiletries', label: 'Toiletries', mustHave: true, modes: ['work'] },
  { id: 'gc-aminos', label: 'Amino acid post-workout supplement', mustHave: false, modes: both },
];

export const CHECKLIST_STORAGE_KEY = 'elevate-gym-checklist-v1';

const cleanItem = (item) => {
  const modes = Array.isArray(item?.modes) ? item.modes.filter((mode) => mode === 'home' || mode === 'work') : [];
  const label = String(item?.label || '').trim();
  if (!label || !modes.length) return null;
  return { id: String(item.id || uid('gc')), label, mustHave: Boolean(item.mustHave), modes: [...new Set(modes)] };
};

export const defaultChecklistState = (today = todayISO()) => ({
  items: DEFAULT_CHECKLIST_ITEMS.map((item) => ({ ...item, modes: [...item.modes] })),
  mode: 'home',
  checks: { date: today, ids: [] },
});

// Repairs whatever was saved and clears checks from an earlier day.
export const normalizeChecklistState = (saved, today = todayISO()) => {
  const base = defaultChecklistState(today);
  if (!saved || typeof saved !== 'object') return base;
  const items = Array.isArray(saved.items) ? saved.items.map(cleanItem).filter(Boolean) : base.items;
  const mode = CHECKLIST_MODES.some((option) => option.id === saved.mode) ? saved.mode : base.mode;
  const sameDay = saved.checks?.date === today;
  const ids = sameDay && Array.isArray(saved.checks.ids) ? saved.checks.ids.filter((id) => items.some((item) => item.id === id)) : [];
  return { items, mode, checks: { date: today, ids } };
};

export const loadChecklistState = (storage = globalThis.localStorage, today = todayISO()) => {
  try {
    const raw = storage?.getItem(CHECKLIST_STORAGE_KEY);
    return normalizeChecklistState(raw ? JSON.parse(raw) : null, today);
  } catch {
    return defaultChecklistState(today);
  }
};

export const saveChecklistState = (state, storage = globalThis.localStorage) => {
  try {
    storage?.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
};

// Must-haves first, then nice-to-haves, each keeping the saved order.
export const itemsForMode = (items, mode) => {
  const inMode = items.filter((item) => item.modes.includes(mode));
  return [...inMode.filter((item) => item.mustHave), ...inMode.filter((item) => !item.mustHave)];
};

export const checklistProgress = (state, today = todayISO()) => {
  const items = itemsForMode(state.items, state.mode);
  const checked = new Set(state.checks.date === today ? state.checks.ids : []);
  const must = items.filter((item) => item.mustHave);
  const mustDone = must.filter((item) => checked.has(item.id)).length;
  return { must: must.length, mustDone, total: items.length, done: items.filter((item) => checked.has(item.id)).length, ready: must.length > 0 && mustDone === must.length };
};

export const toggleCheck = (state, itemId, today = todayISO()) => {
  const ids = state.checks.date === today ? state.checks.ids : [];
  const next = ids.includes(itemId) ? ids.filter((id) => id !== itemId) : [...ids, itemId];
  return { ...state, checks: { date: today, ids: next } };
};

export const clearChecks = (state, today = todayISO()) => ({ ...state, checks: { date: today, ids: [] } });

export const setMode = (state, mode) => (CHECKLIST_MODES.some((option) => option.id === mode) ? { ...state, mode } : state);

export const addItem = (state, { label, mustHave = true, modes = ['home', 'work'] }) => {
  const item = cleanItem({ id: uid('gc'), label, mustHave, modes });
  return item ? { ...state, items: [...state.items, item] } : state;
};

export const updateItem = (state, itemId, changes) => {
  const items = state.items.map((item) => (item.id === itemId ? cleanItem({ ...item, ...changes, id: item.id }) || item : item));
  return { ...state, items };
};

export const removeItem = (state, itemId) => ({
  ...state,
  items: state.items.filter((item) => item.id !== itemId),
  checks: { ...state.checks, ids: state.checks.ids.filter((id) => id !== itemId) },
});

// Swaps with the neighbor the person can see (`visibleIds` in screen order), so a move always shows on screen.
export const moveItem = (state, itemId, direction, visibleIds = state.items.map((item) => item.id)) => {
  const position = visibleIds.indexOf(itemId);
  const neighborId = visibleIds[position + direction];
  if (position < 0 || !neighborId) return state;
  const items = [...state.items];
  const a = items.findIndex((item) => item.id === itemId);
  const b = items.findIndex((item) => item.id === neighborId);
  if (a < 0 || b < 0) return state;
  [items[a], items[b]] = [items[b], items[a]];
  return { ...state, items };
};

export const restoreDefaultItems = (state, today = todayISO()) => ({ ...defaultChecklistState(today), mode: state.mode });
