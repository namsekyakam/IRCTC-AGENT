import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { CLASS_NAMES } from './resultUtils';

export interface ResultFilters {
  category: string;
  travelClass: string;
  departure: 'ALL' | 'MORNING' | 'AFTERNOON' | 'NIGHT';
  maxDurationHours: number; // 0 = any
  onlyAvailable: boolean;
  includeTicketTricks: boolean;
  sameStationOnly: boolean;
  minLayoverMinutes: number;
  hub: string;
  maxFare: number; // 0 = any
  trainText: string;
  /** Most trains in one journey. 1 = direct only, 2 = the normal search, 3 to 5 add
   * journeys with more changes where every train has a confirmed seat. */
  maxLegs: number;
}

export const DEFAULT_FILTERS: ResultFilters = {
  category: 'ALL',
  travelClass: 'ALL',
  departure: 'ALL',
  maxDurationHours: 0,
  onlyAvailable: false,
  includeTicketTricks: true,
  sameStationOnly: false,
  minLayoverMinutes: 0,
  hub: 'ALL',
  maxFare: 0,
  trainText: '',
  maxLegs: 2,
};

export function countActiveFilters(f: ResultFilters, baseClass: string): number {
  let n = 0;
  if (f.category !== 'ALL') n++;
  if (f.travelClass !== baseClass) n++;
  if (f.departure !== 'ALL') n++;
  if (f.maxDurationHours) n++;
  if (f.onlyAvailable) n++;
  if (!f.includeTicketTricks) n++;
  if (f.sameStationOnly) n++;
  if (f.minLayoverMinutes) n++;
  if (f.hub !== 'ALL') n++;
  if (f.maxFare) n++;
  if (f.trainText.trim()) n++;
  if (f.maxLegs !== 2) n++;
  return n;
}

export const LEG_OPTIONS = [
  { n: 1, label: 'Direct only' },
  { n: 2, label: 'Up to 2 trains' },
  { n: 3, label: '3 trains' },
  { n: 4, label: '4 trains' },
  { n: 5, label: '5 trains' },
];

export const TRAIN_CATEGORIES = [
  { id: 'ALL', label: 'All trains' },
  { id: 'VANDE_BHARAT', label: 'Vande Bharat' },
  { id: 'RAJDHANI', label: 'Rajdhani' },
  { id: 'SHATABDI', label: 'Shatabdi' },
  { id: 'TEJAS', label: 'Tejas' },
  { id: 'DURONTO', label: 'Duronto' },
  { id: 'AMRIT_BHARAT', label: 'Amrit Bharat' },
  { id: 'GARIB_RATH', label: 'Garib Rath / Humsafar' },
  { id: 'SUPERFAST', label: 'Superfast / Mail' },
];

interface FiltersPanelProps {
  open: boolean;
  value: ResultFilters;
  baseClass: string;
  hubs: { code: string; name?: string | null }[];
  onApply: (f: ResultFilters) => void;
  onClose: () => void;
  /** Via station search: the change station is already chosen, and a change needs two trains. */
  viaSearch?: boolean;
}

const Group: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <fieldset className="py-4 border-b border-[var(--rw-border)] last:border-b-0">
    <legend className="float-left w-full text-[13px] font-semibold text-[var(--rw-text)] mb-2.5">{title}</legend>
    <div className="clear-both">{children}</div>
  </fieldset>
);

const selectCls =
  'w-full h-10 px-3 rounded-xl border border-[var(--rw-border)] bg-[var(--rw-card)] text-[14px] text-[var(--rw-text)]';

export const FiltersPanel: React.FC<FiltersPanelProps> = ({ open, value, baseClass, hubs, onApply, onClose, viaSearch = false }) => {
  const [draft, setDraft] = useState<ResultFilters>(value);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setDraft(value);
      // Move focus into the dialog for keyboard and screen-reader users.
      setTimeout(() => panelRef.current?.querySelector<HTMLElement>('button, input, select')?.focus(), 0);
    }
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const set = <K extends keyof ResultFilters>(k: K, v: ResultFilters[K]) => setDraft((d) => ({ ...d, [k]: v }));

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-start sm:justify-end" role="presentation">
      <div className="absolute inset-0 bg-[rgba(27,41,66,0.35)]" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="rw-filters-title"
        className="relative w-full sm:w-[420px] max-h-[88vh] sm:max-h-none sm:h-full bg-[var(--rw-card)] text-[var(--rw-text)] rounded-t-[20px] sm:rounded-none sm:rounded-l-[20px] shadow-2xl flex flex-col"
      >
        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-[var(--rw-border)]">
          <h2 id="rw-filters-title" className="text-[18px] font-semibold">
            Filters
          </h2>
          <button type="button" onClick={onClose} className="p-2 rounded-lg text-[var(--rw-muted)] hover:bg-[var(--rw-bg)]" aria-label="Close filters">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5">
          <Group title="Train type">
            <div className="flex flex-wrap gap-2">
              {TRAIN_CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={draft.category === c.id}
                  onClick={() => set('category', c.id)}
                  className={`h-9 px-3 rounded-full border text-[13px] ${
                    draft.category === c.id
                      ? 'border-[var(--rw-primary)] bg-[var(--rw-primary-soft)] text-[var(--rw-primary)] font-semibold'
                      : 'border-[var(--rw-border)] text-[var(--rw-text)]'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </Group>

          <Group title="Most trains in one journey">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Most trains in one journey">
              {LEG_OPTIONS.filter((o) => !viaSearch || o.n > 1).map((o) => (
                <button
                  key={o.n}
                  type="button"
                  aria-pressed={draft.maxLegs === o.n}
                  onClick={() => set('maxLegs', o.n)}
                  className={`h-9 px-3 rounded-full border text-[13px] ${
                    draft.maxLegs === o.n
                      ? 'border-[var(--rw-primary)] bg-[var(--rw-primary-soft)] text-[var(--rw-primary)] font-semibold'
                      : 'border-[var(--rw-border)] text-[var(--rw-text)]'
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </div>
            <p className="text-[12px] text-[var(--rw-muted)] mt-1.5">
              3 or more trains: we also look for journeys with more changes, and only show them when every train has a confirmed seat.
              {viaSearch && ' One change is always at your station; the others can be anywhere on the way.'}
            </p>
          </Group>

          <Group title="Class">
            <label className="sr-only" htmlFor="rw-f-class">
              Only show options that offer this class
            </label>
            <select id="rw-f-class" className={selectCls} value={draft.travelClass} onChange={(e) => set('travelClass', e.target.value)}>
              <option value="ALL">Any class</option>
              {Object.entries(CLASS_NAMES).map(([code, name]) => (
                <option key={code} value={code}>
                  {name} ({code})
                </option>
              ))}
            </select>
            <p className="text-[12px] text-[var(--rw-muted)] mt-1.5">Shows options where every train offers this class.</p>
          </Group>

          <Group title="Departure time">
            <select
              aria-label="Departure time"
              className={selectCls}
              value={draft.departure}
              onChange={(e) => set('departure', e.target.value as ResultFilters['departure'])}
            >
              <option value="ALL">Any time</option>
              <option value="MORNING">Morning (04:00 to 12:00)</option>
              <option value="AFTERNOON">Afternoon (12:00 to 17:00)</option>
              <option value="NIGHT">Evening and night (17:00 to 04:00)</option>
            </select>
          </Group>

          <Group title="Duration">
            <select aria-label="Maximum journey time" className={selectCls} value={draft.maxDurationHours} onChange={(e) => set('maxDurationHours', +e.target.value)}>
              <option value={0}>Any length</option>
              <option value={8}>Up to 8 hours</option>
              <option value={12}>Up to 12 hours</option>
              <option value={18}>Up to 18 hours</option>
              <option value={24}>Up to 24 hours</option>
              <option value={36}>Up to 36 hours</option>
            </select>
          </Group>

          <Group title="Availability">
            <label className="flex items-center gap-2.5 text-[14px] cursor-pointer py-1">
              <input type="checkbox" className="w-4 h-4 accent-[var(--rw-primary)]" checked={draft.onlyAvailable} onChange={(e) => set('onlyAvailable', e.target.checked)} />
              Only options with seats shown as Available
            </label>
            <label className="flex items-center gap-2.5 text-[14px] cursor-pointer py-1">
              <input
                type="checkbox"
                className="w-4 h-4 accent-[var(--rw-primary)]"
                checked={draft.includeTicketTricks}
                onChange={(e) => set('includeTicketTricks', e.target.checked)}
              />
              Include split tickets and booking from an earlier station
            </label>
          </Group>

          <Group title="Transfer">
            <label className="flex items-center gap-2.5 text-[14px] cursor-pointer py-1 mb-2">
              <input type="checkbox" className="w-4 h-4 accent-[var(--rw-primary)]" checked={draft.sameStationOnly} onChange={(e) => set('sameStationOnly', e.target.checked)} />
              Same station only (no station change)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select aria-label="Minimum layover" className={selectCls} value={draft.minLayoverMinutes} onChange={(e) => set('minLayoverMinutes', +e.target.value)}>
                <option value={0}>Any layover</option>
                <option value={120}>At least 2 hours</option>
                <option value={180}>At least 3 hours</option>
                <option value={240}>At least 4 hours</option>
              </select>
              {!viaSearch && <select aria-label="Transfer station" className={selectCls} value={draft.hub} onChange={(e) => set('hub', e.target.value)} disabled={hubs.length === 0}>
                <option value="ALL">{hubs.length ? 'Any transfer station' : 'No transfer stations'}</option>
                {hubs.map((h) => (
                  <option key={h.code} value={h.code}>
                    Via {h.name ? `${h.name} (${h.code})` : h.code}
                  </option>
                ))}
              </select>}
            </div>
          </Group>

          <Group title="Price">
            <select aria-label="Maximum fare" className={selectCls} value={draft.maxFare} onChange={(e) => set('maxFare', +e.target.value)}>
              <option value={0}>Any price</option>
              <option value={500}>Up to ₹500</option>
              <option value={1000}>Up to ₹1,000</option>
              <option value={2000}>Up to ₹2,000</option>
              <option value={3000}>Up to ₹3,000</option>
              <option value={5000}>Up to ₹5,000</option>
            </select>
            <p className="text-[12px] text-[var(--rw-muted)] mt-1.5">Options without a fare are hidden when a price limit is set.</p>
          </Group>

          <Group title="Train name or number">
            <input
              type="text"
              aria-label="Train name or number"
              placeholder="For example 12951 or Rajdhani"
              value={draft.trainText}
              onChange={(e) => set('trainText', e.target.value)}
              className={selectCls}
            />
          </Group>
        </div>

        <div className="flex gap-2 px-5 py-4 border-t border-[var(--rw-border)]">
          <button
            type="button"
            className="rw-btn-secondary flex-1 h-11 rounded-xl text-[14px] font-semibold"
            onClick={() => setDraft({ ...DEFAULT_FILTERS, travelClass: baseClass })}
          >
            Reset
          </button>
          <button
            type="button"
            className="flex-1 h-11 rounded-xl text-[14px] font-semibold bg-[var(--rw-primary)] text-white hover:opacity-95"
            onClick={() => {
              onApply(draft);
              onClose();
            }}
          >
            Apply
          </button>
        </div>
      </div>
    </div>
  );
};
