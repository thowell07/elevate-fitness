import { useEffect, useRef, useState } from 'react';
import ArrowLeft from 'lucide-react/dist/esm/icons/arrow-left.js';
import Check from 'lucide-react/dist/esm/icons/check.js';
import ChevronDown from 'lucide-react/dist/esm/icons/chevron-down.js';
import ChevronRight from 'lucide-react/dist/esm/icons/chevron-right.js';
import ChevronUp from 'lucide-react/dist/esm/icons/chevron-up.js';
import ListChecks from 'lucide-react/dist/esm/icons/list-checks.js';
import Plus from 'lucide-react/dist/esm/icons/plus.js';
import Trash2 from 'lucide-react/dist/esm/icons/trash-2.js';
import {
  addItem, CHECKLIST_MODES, checklistProgress, clearChecks, itemsForMode, loadChecklistState, moveItem,
  removeItem, restoreDefaultItems, saveChecklistState, setMode, toggleCheck, updateItem,
} from '../lib/gymChecklist.js';
import { todayISO } from '../lib/utils.js';

const TRIP_OPTIONS = [
  { value: 'both', label: 'Both trips', modes: ['home', 'work'] },
  { value: 'home', label: 'Gym then home only', modes: ['home'] },
  { value: 'work', label: 'Gym then work only', modes: ['work'] },
];
const tripValue = (modes) => (modes.length === 2 ? 'both' : modes[0]);
const tripModes = (value) => TRIP_OPTIONS.find((option) => option.value === value)?.modes || ['home', 'work'];

// Loads from this device, saves every change, and picks up a new day when the app comes back to the front.
export function useGymChecklist() {
  const [state, setState] = useState(() => loadChecklistState());
  const [today, setToday] = useState(todayISO);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    saveChecklistState(state);
  }, [state]);
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState !== 'visible') return;
      const now = todayISO();
      setToday(now);
      setState(loadChecklistState(undefined, now));
    };
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => { document.removeEventListener('visibilitychange', refresh); window.removeEventListener('focus', refresh); };
  }, []);
  return [state, setState, today];
}

const modeLabel = (mode) => CHECKLIST_MODES.find((option) => option.id === mode)?.label || '';

// The entry point at the top of Today.
export function GymChecklistCard({ open }) {
  const [state, , today] = useGymChecklist();
  const progress = checklistProgress(state, today);
  return (
    <button className={`checklist-card ${progress.ready ? 'ready' : ''}`} onClick={open}>
      <span className="checklist-card-icon" aria-hidden="true">{progress.ready ? <Check size={22} /> : <ListChecks size={22} />}</span>
      <span className="checklist-card-text">
        <strong>Pre-gym checklist</strong>
        <small>{progress.ready ? `All must-haves packed · ${modeLabel(state.mode)}` : `${progress.mustDone} of ${progress.must} must-haves packed · ${modeLabel(state.mode)}`}</small>
      </span>
      <ChevronRight size={20} aria-hidden="true" />
    </button>
  );
}

function ChecklistRow({ item, checked, onToggle }) {
  return (
    <li>
      <button className={`checklist-row ${checked ? 'done' : ''}`} role="checkbox" aria-checked={checked} onClick={onToggle}>
        <span className="checklist-box" aria-hidden="true">{checked && <Check size={18} strokeWidth={3} />}</span>
        <span className="checklist-label">{item.label}</span>
      </button>
    </li>
  );
}

function EditRow({ item, isFirst, isLast, onChange, onMove, onRemove }) {
  const [label, setLabel] = useState(item.label);
  useEffect(() => setLabel(item.label), [item.label]);
  return (
    <li className="checklist-edit-row">
      <input aria-label="Item name" value={label} onChange={(event) => setLabel(event.target.value)} onBlur={() => (label.trim() ? onChange({ label }) : setLabel(item.label))} />
      <div className="checklist-edit-controls">
        <select aria-label={`${item.label} priority`} value={item.mustHave ? 'must' : 'nice'} onChange={(event) => onChange({ mustHave: event.target.value === 'must' })}>
          <option value="must">Must-have</option>
          <option value="nice">Nice to have</option>
        </select>
        <select aria-label={`${item.label} trips`} value={tripValue(item.modes)} onChange={(event) => onChange({ modes: tripModes(event.target.value) })}>
          {TRIP_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </div>
      <div className="checklist-edit-actions">
        <button className="icon-button" aria-label={`Move ${item.label} up`} disabled={isFirst} onClick={() => onMove(-1)}><ChevronUp size={18} /></button>
        <button className="icon-button" aria-label={`Move ${item.label} down`} disabled={isLast} onClick={() => onMove(1)}><ChevronDown size={18} /></button>
        <button className="text-button danger" onClick={onRemove}><Trash2 size={16} /> Remove</button>
      </div>
    </li>
  );
}

export default function GymChecklist({ onBack }) {
  const [state, setState, today] = useGymChecklist();
  const [editing, setEditing] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newPriority, setNewPriority] = useState('must');
  const [newTrips, setNewTrips] = useState('both');
  const items = itemsForMode(state.items, state.mode);
  const must = items.filter((item) => item.mustHave);
  const nice = items.filter((item) => !item.mustHave);
  const checked = new Set(state.checks.date === today ? state.checks.ids : []);
  const progress = checklistProgress(state, today);

  const add = (event) => {
    event.preventDefault();
    if (!newLabel.trim()) return;
    setState((current) => addItem(current, { label: newLabel, mustHave: newPriority === 'must', modes: tripModes(newTrips) }));
    setNewLabel('');
  };
  const restore = () => {
    if (window.confirm('Put the checklist back to the original items? Items you added or changed will be replaced.')) setState((current) => restoreDefaultItems(current));
  };

  const editSection = (title, list) => list.length > 0 && (
    <section className="ledger-section">
      <div className="section-heading"><h2>{title}</h2></div>
      <ul className="checklist-list">
        {list.map((item, index) => (
          <EditRow
            key={item.id}
            item={item}
            isFirst={index === 0}
            isLast={index === list.length - 1}
            onChange={(changes) => setState((current) => updateItem(current, item.id, changes))}
            onMove={(direction) => setState((current) => moveItem(current, item.id, direction, list.map((entry) => entry.id)))}
            onRemove={() => setState((current) => removeItem(current, item.id))}
          />
        ))}
      </ul>
    </section>
  );

  return (
    <div className="screen checklist-screen">
      <button className="text-button checklist-back" onClick={onBack}><ArrowLeft size={18} /> Today</button>
      <header className="checklist-header">
        <p className="label">Before you leave</p>
        <h1 className="display-title">Pre-gym checklist</h1>
      </header>
      <div className="chip-row checklist-modes" role="radiogroup" aria-label="Where you go after the gym">
        {CHECKLIST_MODES.map((option) => (
          <button key={option.id} role="radio" aria-checked={state.mode === option.id} className={`chip ${state.mode === option.id ? 'active' : ''}`} onClick={() => setState((current) => setMode(current, option.id))}>
            {option.label}
          </button>
        ))}
      </div>

      {editing ? (
        <>
          <p className="muted">Changes save as you go. This list lives on this phone.</p>
          {editSection('Must-haves', must)}
          {editSection('Nice to have', nice)}
          {!items.length && <p className="muted">Nothing on this list yet. Add an item below.</p>}
          <form className="ledger-section checklist-add" onSubmit={add}>
            <div className="section-heading"><h2>Add an item</h2></div>
            <input aria-label="New item name" placeholder="e.g. Umbrella" value={newLabel} onChange={(event) => setNewLabel(event.target.value)} />
            <div className="checklist-edit-controls">
              <select aria-label="New item priority" value={newPriority} onChange={(event) => setNewPriority(event.target.value)}>
                <option value="must">Must-have</option>
                <option value="nice">Nice to have</option>
              </select>
              <select aria-label="New item trips" value={newTrips} onChange={(event) => setNewTrips(event.target.value)}>
                {TRIP_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </div>
            <button className="secondary-button" type="submit" disabled={!newLabel.trim()}><Plus size={18} /> Add item</button>
          </form>
          <div className="button-row checklist-footer">
            <button className="primary-button" onClick={() => setEditing(false)}><Check size={18} /> Done editing</button>
          </div>
          <button className="text-button danger checklist-restore" onClick={restore}>Restore the original list</button>
        </>
      ) : (
        <>
          <p className={`checklist-status ${progress.ready ? 'ready' : ''}`} role="status">
            {progress.ready ? 'All must-haves packed. You’re good to go.' : `${progress.mustDone} of ${progress.must} must-haves packed`}
          </p>
          <section className="ledger-section" aria-label="Must-haves">
            <div className="section-heading"><h2>Must-haves</h2><span><b>{progress.mustDone}</b> of {progress.must}</span></div>
            <ul className="checklist-list">
              {must.map((item) => <ChecklistRow key={item.id} item={item} checked={checked.has(item.id)} onToggle={() => setState((current) => toggleCheck(current, item.id, todayISO()))} />)}
            </ul>
          </section>
          {nice.length > 0 && (
            <section className="ledger-section" aria-label="Nice to have">
              <div className="section-heading"><h2>Nice to have</h2></div>
              <ul className="checklist-list nice">
                {nice.map((item) => <ChecklistRow key={item.id} item={item} checked={checked.has(item.id)} onToggle={() => setState((current) => toggleCheck(current, item.id, todayISO()))} />)}
              </ul>
            </section>
          )}
          <p className="muted checklist-note">Checks clear on their own each morning.</p>
          <div className="button-row checklist-footer">
            <button className="secondary-button" onClick={() => setEditing(true)}>Edit list</button>
            <button className="ghost-button" disabled={!checked.size} onClick={() => setState((current) => clearChecks(current, todayISO()))}>Clear checks</button>
          </div>
        </>
      )}
    </div>
  );
}
