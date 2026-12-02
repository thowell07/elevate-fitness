import test from 'node:test';
import assert from 'node:assert/strict';
process.env.TZ = 'America/New_York';
const {
  addItem, checklistProgress, clearChecks, defaultChecklistState, itemsForMode, loadChecklistState, moveItem,
  normalizeChecklistState, removeItem, restoreDefaultItems, saveChecklistState, setMode, toggleCheck, updateItem,
} = await import('../src/lib/gymChecklist.js');

const memoryStorage = () => {
  const data = new Map();
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)) };
};
const labels = (items) => items.map((item) => item.label);

test('gym then home has the shared list with must-haves first and medication on top', () => {
  const state = defaultChecklistState('2026-12-02');
  const items = itemsForMode(state.items, 'home');
  assert.equal(items[0].label, 'Morning medication');
  assert.deepEqual(labels(items.filter((item) => item.mustHave)), ['Morning medication', 'Gym shoes', 'Wallet (work keycard inside)', 'Headphones', 'Water bottle', 'Work laptop', 'Laptop power cord', 'Notebook and pen']);
  assert.deepEqual(labels(items.filter((item) => !item.mustHave)), ['Amino acid post-workout supplement']);
  assert.equal(items.at(-1).mustHave, false);
});

test('gym then work adds work clothes, belt, work shoes, underwear and socks, and toiletries as separate must-haves', () => {
  const state = defaultChecklistState('2026-12-02');
  const items = itemsForMode(state.items, 'work');
  const must = labels(items.filter((item) => item.mustHave));
  for (const label of ['Work clothes', 'Belt', 'Work shoes', 'Underwear and socks', 'Toiletries']) assert.ok(must.includes(label), label);
  assert.equal(must.length, 13);
  assert.equal(items.at(-1).label, 'Amino acid post-workout supplement');
  assert.ok(!labels(itemsForMode(state.items, 'home')).includes('Belt'));
});

test('no gym clothes are on either list', () => {
  const all = labels(defaultChecklistState().items).join(' ').toLowerCase();
  assert.ok(!all.includes('gym clothes'));
});

test('checks clear the next morning but items and mode stay', () => {
  let state = defaultChecklistState('2026-12-02');
  state = setMode(state, 'work');
  state = toggleCheck(state, 'gc-medication', '2026-12-02');
  assert.deepEqual(state.checks, { date: '2026-12-02', ids: ['gc-medication'] });
  const storage = memoryStorage();
  saveChecklistState(state, storage);
  const sameDay = loadChecklistState(storage, '2026-12-02');
  assert.deepEqual(sameDay.checks.ids, ['gc-medication']);
  const nextDay = loadChecklistState(storage, '2026-12-03');
  assert.deepEqual(nextDay.checks, { date: '2026-12-03', ids: [] });
  assert.equal(nextDay.mode, 'work');
});

test('toggling on a new day starts from an empty list of checks', () => {
  const stale = { ...defaultChecklistState('2026-12-01'), checks: { date: '2026-12-01', ids: ['gc-wallet'] } };
  const next = toggleCheck(stale, 'gc-medication', '2026-12-02');
  assert.deepEqual(next.checks, { date: '2026-12-02', ids: ['gc-medication'] });
});

test('progress counts must-haves for the chosen mode only', () => {
  let state = defaultChecklistState('2026-12-02');
  for (const item of itemsForMode(state.items, 'home').filter((entry) => entry.mustHave)) state = toggleCheck(state, item.id, '2026-12-02');
  assert.equal(checklistProgress(state, '2026-12-02').ready, true);
  state = setMode(state, 'work');
  const progress = checklistProgress(state, '2026-12-02');
  assert.equal(progress.ready, false);
  assert.equal(progress.mustDone, 8);
  assert.equal(progress.must, 13);
  assert.equal(clearChecks(state, '2026-12-02').checks.ids.length, 0);
});

test('items can be added, edited, moved and removed', () => {
  let state = defaultChecklistState('2026-12-02');
  state = addItem(state, { label: '  Umbrella ', mustHave: false, modes: ['work'] });
  const umbrella = state.items.at(-1);
  assert.equal(umbrella.label, 'Umbrella');
  assert.deepEqual(umbrella.modes, ['work']);
  assert.equal(addItem(state, { label: '   ' }), state);
  state = updateItem(state, umbrella.id, { label: 'Rain jacket', mustHave: true, modes: ['home', 'work'] });
  assert.equal(state.items.find((item) => item.id === umbrella.id).label, 'Rain jacket');
  assert.equal(updateItem(state, umbrella.id, { label: '' }).items.find((item) => item.id === umbrella.id).label, 'Rain jacket');
  const visible = itemsForMode(state.items, 'home').filter((item) => item.mustHave).map((item) => item.id);
  state = moveItem(state, 'gc-gym-shoes', -1, visible);
  assert.equal(itemsForMode(state.items, 'home')[0].id, 'gc-gym-shoes');
  assert.equal(moveItem(state, 'gc-gym-shoes', -1, [state.items[0].id]), state);
  state = toggleCheck(state, umbrella.id, '2026-12-02');
  state = removeItem(state, umbrella.id);
  assert.ok(!state.items.some((item) => item.id === umbrella.id));
  assert.deepEqual(state.checks.ids, []);
});

test('restoring defaults keeps the chosen mode', () => {
  const state = restoreDefaultItems(setMode(removeItem(defaultChecklistState(), 'gc-belt'), 'work'));
  assert.equal(state.mode, 'work');
  assert.ok(state.items.some((item) => item.id === 'gc-belt'));
});

test('damaged or missing storage falls back to the defaults', () => {
  assert.equal(normalizeChecklistState(null, '2026-12-02').items.length, 14);
  const broken = { getItem: () => '{not json', setItem: () => { throw new Error('full'); } };
  assert.equal(loadChecklistState(broken, '2026-12-02').items.length, 14);
  assert.equal(saveChecklistState(defaultChecklistState(), broken), false);
  const repaired = normalizeChecklistState({ items: [{ id: 'x', label: 'Keys', modes: ['gym'] }, { id: 'y', label: 'Phone', modes: ['home'] }], mode: 'bogus' }, '2026-12-02');
  assert.deepEqual(labels(repaired.items), ['Phone']);
  assert.equal(repaired.mode, 'home');
});
