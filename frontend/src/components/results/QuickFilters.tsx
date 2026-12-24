import React from 'react';
import { Check, Moon, Sun, Sunrise, SlidersHorizontal } from 'lucide-react';
import type { ResultFilters } from './FiltersPanel';
import { CLASS_NAMES } from './resultUtils';

interface QuickFiltersProps {
  value: ResultFilters;
  onChange: (f: ResultFilters) => void;
  onMore: () => void;
  onReset: () => void;
  activeCount: number;
  /** Classes that appear in the current results. */
  classes: string[];
  /** Via station search always has two trains, so the choice of how many is left out. */
  hideMaxTrains?: boolean;
}

const TIMES: { id: ResultFilters['departure']; label: string; icon: React.ElementType; title: string }[] = [
  { id: 'MORNING', label: 'Morning', icon: Sunrise, title: 'Leaves 4 AM – 12 PM' },
  { id: 'AFTERNOON', label: 'Afternoon', icon: Sun, title: 'Leaves 12 PM – 5 PM' },
  { id: 'NIGHT', label: 'Night', icon: Moon, title: 'Leaves 5 PM – 4 AM' },
];

const chip = (on: boolean) =>
  `shrink-0 inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border text-[13px] transition ${
    on
      ? 'border-[var(--rw-primary)] bg-[var(--rw-primary-soft)] text-[var(--rw-primary)] font-semibold'
      : 'border-[var(--rw-border)] bg-[var(--rw-card)] text-[var(--rw-text)] hover:border-[var(--rw-primary)]'
  }`;

const Divider = () => <span className="shrink-0 w-px h-6 bg-[var(--rw-border)]" aria-hidden="true" />;

/** One-tap filters in a row above the results, travel-site style. "All filters" opens the full panel. */
export const QuickFilters: React.FC<QuickFiltersProps> = ({ value, onChange, onMore, onReset, activeCount, classes, hideMaxTrains = false }) => {
  const set = <K extends keyof ResultFilters>(k: K, v: ResultFilters[K]) => onChange({ ...value, [k]: v });

  return (
    <div className="flex items-center gap-2 overflow-x-auto no-scrollbar lg:flex-wrap lg:overflow-visible rounded-2xl border border-[var(--rw-border)] bg-[var(--rw-card)] px-3 py-2.5" role="group" aria-label="Quick filters">
      <button type="button" onClick={onMore} aria-haspopup="dialog" className={chip(false) + ' font-semibold'}>
        <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
        All filters
        {activeCount > 0 && (
          <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-[var(--rw-primary)] text-white text-[11px]">{activeCount}</span>
        )}
      </button>
      <Divider />
      {/* "Confirmed seats" lives in the Confirmed tab below, so it is not repeated here. */}
      <button type="button" aria-pressed={value.sameStationOnly} onClick={() => set('sameStationOnly', !value.sameStationOnly)} className={chip(value.sameStationOnly)}>
        {value.sameStationOnly && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
        No station change
      </button>
      <Divider />
      {TIMES.map(({ id, label, icon: Icon, title }) => {
        const on = value.departure === id;
        return (
          <button key={id} type="button" title={title} aria-pressed={on} onClick={() => set('departure', on ? 'ALL' : id)} className={chip(on)}>
            <Icon className="w-4 h-4" aria-hidden="true" />
            {label}
          </button>
        );
      })}
      {!hideMaxTrains && (
        <>
          <Divider />
          <span className="shrink-0 text-[13px] font-semibold text-[var(--rw-muted)]">Max trains</span>
        </>
      )}
      {(hideMaxTrains ? [] : [1, 2, 3, 4, 5]).map((n) => {
        const on = value.maxLegs === n;
        return (
          <button
            key={n}
            type="button"
            aria-pressed={on}
            title={n === 1 ? 'Direct trains only' : n === 2 ? 'Direct trains and one change' : `Up to ${n} trains, confirmed seats only`}
            onClick={() => set('maxLegs', n)}
            className={chip(on)}
          >
            {n}
          </button>
        );
      })}
      {classes.length > 0 && <Divider />}
      {classes.map((c) => {
        const on = value.travelClass === c;
        return (
          <button key={c} type="button" title={CLASS_NAMES[c] || c} aria-pressed={on} onClick={() => set('travelClass', on ? 'ALL' : c)} className={chip(on)}>
            {c}
          </button>
        );
      })}
      {activeCount > 0 && (
        <>
          <Divider />
          <button type="button" onClick={onReset} className="shrink-0 h-9 px-2 text-[13px] font-semibold text-[var(--rw-primary)] hover:underline">
            Clear all
          </button>
        </>
      )}
    </div>
  );
};
