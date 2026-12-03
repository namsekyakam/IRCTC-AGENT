import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { RouteItinerary } from '../../types';
import { CLASS_NAMES, isChange, legDep } from './resultUtils';

export type JourneyType = 'ALL' | 'DIRECT' | 'CHANGE';

export interface ResultFilters {
  journeyType: JourneyType;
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
}

export const DEFAULT_FILTERS: ResultFilters = {
  journeyType: 'ALL',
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
};

export const JOURNEY_TYPES: { id: JourneyType; label: string; short: string }[] = [
  { id: 'ALL', label: 'All journeys', short: 'All' },
  { id: 'DIRECT', label: 'Direct (one train)', short: 'Direct' },
  { id: 'CHANGE', label: 'Train + train (1 change)', short: 'Train + train' },
];

/** Panel filters only. The journey type has its own toggle on the page, so it isn't counted here. */
export function countActiveFilters(f: ResultFilters): number {
  let n = 0;
  if (f.category !== 'ALL') n++;
  if (f.travelClass !== 'ALL') n++;
  if (f.departure !== 'ALL') n++;
  if (f.maxDurationHours) n++;
  if (f.onlyAvailable) n++;
  if (!f.includeTicketTricks) n++;
  if (f.sameStationOnly) n++;
  if (f.minLayoverMinutes) n++;
  if (f.hub !== 'ALL') n++;
  if (f.maxFare) n++;
  if (f.trainText.trim()) n++;
  return n;
}

const DEPARTURE_LABEL: Record<ResultFilters['departure'], string> = {
  ALL: 'Any time',
  MORNING: 'Morning departures',
  AFTERNOON: 'Afternoon departures',
  NIGHT: 'Evening and night departures',
};

/** Each active panel filter as a short label plus the change that removes it. */
export function activeFilterChips(f: ResultFilters, hubs: { code: string; name?: string | null }[]): { key: string; label: string; clear: Partial<ResultFilters> }[] {
  const out: { key: string; label: string; clear: Partial<ResultFilters> }[] = [];
  if (f.category !== 'ALL') out.push({ key: 'category', label: TRAIN_CATEGORIES.find((c) => c.id === f.category)?.label || f.category, clear: { category: 'ALL' } });
  if (f.travelClass !== 'ALL') out.push({ key: 'class', label: `${CLASS_NAMES[f.travelClass] || f.travelClass} (${f.travelClass})`, clear: { travelClass: 'ALL' } });
  if (f.departure !== 'ALL') out.push({ key: 'departure', label: DEPARTURE_LABEL[f.departure], clear: { departure: 'ALL' } });
  if (f.maxDurationHours) out.push({ key: 'duration', label: `Up to ${f.maxDurationHours} hours`, clear: { maxDurationHours: 0 } });
  if (f.onlyAvailable) out.push({ key: 'available', label: 'Seats available only', clear: { onlyAvailable: false } });
  if (!f.includeTicketTricks) out.push({ key: 'tricks', label: 'No split tickets', clear: { includeTicketTricks: true } });
  if (f.sameStationOnly) out.push({ key: 'same', label: 'Same station change', clear: { sameStationOnly: false } });
  if (f.minLayoverMinutes) out.push({ key: 'layover', label: `Layover ${f.minLayoverMinutes / 60}h or more`, clear: { minLayoverMinutes: 0 } });
  if (f.hub !== 'ALL') {
    const h = hubs.find((x) => x.code === f.hub);
    out.push({ key: 'hub', label: `Via ${h?.name || f.hub}`, clear: { hub: 'ALL' } });
  }
  if (f.maxFare) out.push({ key: 'fare', label: `Up to ₹${f.maxFare.toLocaleString('en-IN')}`, clear: { maxFare: 0 } });
  if (f.trainText.trim()) out.push({ key: 'text', label: `“${f.trainText.trim()}”`, clear: { trainText: '' } });
  return out;
}

/** Applies every filter, including the journey type, to a list of options. */
export function applyFilters(routes: RouteItinerary[], f: ResultFilters): RouteItinerary[] {
  const q = f.trainText.toLowerCase().trim();
  return routes.filter((it) => {
    if (f.journeyType === 'DIRECT' && isChange(it)) return false;
    if (f.journeyType === 'CHANGE' && !isChange(it)) return false;
    if (!f.includeTicketTricks && (it.lifehack_type || it.type === 'SAME_TRAIN_SPLIT' || it.type === 'POINT_BEYOND')) return false;
    if (f.onlyAvailable && it.booking_confidence !== 'CONFIRMED') return false;
    if (f.category !== 'ALL') {
      const ok = it.primary_category === f.category || it.legs.some((l) => l.category?.category === f.category);
      if (!ok) return false;
    }
    if (f.hub !== 'ALL' && it.hub !== f.hub) return false;
    if (f.sameStationOnly && isChange(it) && it.inter_station_transfer) return false;
    if (f.minLayoverMinutes > 0 && isChange(it) && (it.layover_minutes || 0) < f.minLayoverMinutes) return false;
    if (f.travelClass !== 'ALL' && !it.legs.every((l) => f.travelClass in (l.seats || {}) || f.travelClass in (l.fares || {}))) return false;
    if (f.maxDurationHours > 0 && (!it.total_duration_minutes || it.total_duration_minutes > f.maxDurationHours * 60)) return false;
    if (f.maxFare > 0 && (!(it.best_fare > 0) || it.best_fare > f.maxFare)) return false;
    if (f.departure !== 'ALL' && it.legs[0]) {
      const hour = parseInt(legDep(it.legs[0]).split(':')[0], 10);
      if (!Number.isNaN(hour)) {
        if (f.departure === 'MORNING' && (hour < 4 || hour >= 12)) return false;
        if (f.departure === 'AFTERNOON' && (hour < 12 || hour >= 17)) return false;
        if (f.departure === 'NIGHT' && hour < 17 && hour >= 4) return false;
      }
    }
    if (q && !it.legs.some((l) => String(l.train_no).toLowerCase().includes(q) || (l.train_name || '').toLowerCase().includes(q))) return false;
    return true;
  });
}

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
  routes: RouteItinerary[];
  hubs: { code: string; name?: string | null }[];
  onApply: (f: ResultFilters) => void;
  onClose: () => void;
}

const Group: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <fieldset className="py-4 border-b border-[var(--rw-border)] last:border-b-0">
    <legend className="float-left w-full text-[13px] font-semibold text-[var(--rw-text)] mb-2.5">{title}</legend>
    <div className="clear-both">{children}</div>
  </fieldset>
);

const selectCls =
  'w-full h-10 px-3 rounded-xl border border-[var(--rw-border)] bg-[var(--rw-card)] text-[14px] text-[var(--rw-text)]';

export const FiltersPanel: React.FC<FiltersPanelProps> = ({ open, value, routes, hubs, onApply, onClose }) => {
  const [draft, setDraft] = useState<ResultFilters>(value);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  // Start from the applied filters each time the panel opens (not on every parent render).
  useEffect(() => {
    if (!open) return;
    setDraft(value);
    const t = setTimeout(() => panelRef.current?.querySelector<HTMLElement>('button, input, select')?.focus(), 0);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current();
    };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const matchCount = useMemo(() => (open ? applyFilters(routes, draft).length : 0), [open, routes, draft]);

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
        className="relative w-full sm:w-[420px] max-h-[88dvh] sm:max-h-none sm:h-full min-h-0 bg-[var(--rw-card)] text-[var(--rw-text)] rounded-t-[20px] sm:rounded-none sm:rounded-l-[20px] shadow-2xl flex flex-col"
      >
        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-[var(--rw-border)]">
          <h2 id="rw-filters-title" className="text-[18px] font-semibold">
            Filters
          </h2>
          <button type="button" onClick={onClose} className="p-2 rounded-lg text-[var(--rw-muted)] hover:bg-[var(--rw-bg)]" aria-label="Close filters">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5">
          <Group title="Journey type">
            <div className="flex flex-wrap gap-2">
              {JOURNEY_TYPES.map((j) => (
                <button
                  key={j.id}
                  type="button"
                  aria-pressed={draft.journeyType === j.id}
                  onClick={() => set('journeyType', j.id)}
                  className={`h-9 px-3 rounded-full border text-[13px] ${
                    draft.journeyType === j.id
                      ? 'border-[var(--rw-primary)] bg-[var(--rw-primary-soft)] text-[var(--rw-primary)] font-semibold'
                      : 'border-[var(--rw-border)] text-[var(--rw-text)]'
                  }`}
                >
                  {j.label}
                </button>
              ))}
            </div>
          </Group>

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
            <p className="text-[12px] text-[var(--rw-muted)] mt-1.5">Shows options where every train runs this class.</p>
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
              <select aria-label="Transfer station" className={selectCls} value={draft.hub} onChange={(e) => set('hub', e.target.value)} disabled={hubs.length === 0}>
                <option value="ALL">{hubs.length ? 'Any transfer station' : 'No transfer stations'}</option>
                {hubs.map((h) => (
                  <option key={h.code} value={h.code}>
                    Via {h.name ? `${h.name} (${h.code})` : h.code}
                  </option>
                ))}
              </select>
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
            onClick={() => setDraft({ ...DEFAULT_FILTERS })}
          >
            Reset all
          </button>
          <button
            type="button"
            className="flex-[1.4] h-11 rounded-xl text-[14px] font-semibold bg-[var(--rw-primary)] text-white hover:opacity-95 disabled:opacity-60"
            onClick={() => {
              onApply(draft);
              onClose();
            }}
          >
            {matchCount === 0 ? 'No matches, apply anyway' : `Show ${matchCount} ${matchCount === 1 ? 'option' : 'options'}`}
          </button>
        </div>
      </div>
    </div>
  );
};
