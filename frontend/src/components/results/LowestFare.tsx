import React from 'react';
import { ArrowDown, IndianRupee } from 'lucide-react';
import type { RouteItinerary, TrainBusJourney } from '../../types';
import { haptic } from '../../utils/haptics';
import { hasConfirmedSeats, legDep } from './resultUtils';

/** The cheapest journey whose seats are confirmed right now. */
export interface Lowest {
  id: string;
  fare: number;
  minutes: number;
  duration: string;
  trains: string[];
  /** Bus fares aren't in our data, so the price covers the trains only. */
  hasBus: boolean;
}

const gone = (date: string | undefined, time: string): boolean => {
  const t = Date.parse(`${date}T${time}:00+05:30`); // trains run on Indian time
  return !Number.isNaN(t) && t < Date.now();
};

const cheaper = (a: Lowest | null, b: Lowest): Lowest => (!a || b.fare < a.fare || (b.fare === a.fare && b.minutes < a.minutes) ? b : a);

export function lowestRoute(list: RouteItinerary[]): Lowest | null {
  return list.reduce<Lowest | null>((best, r) => {
    const first = r.legs[0];
    if (!hasConfirmedSeats(r) || !(r.best_fare > 0) || !first || gone(first.dep_date, legDep(first))) return best;
    return cheaper(best, {
      id: r.id,
      fare: r.best_fare,
      minutes: r.total_duration_minutes || 1e9,
      duration: r.total_duration_str,
      trains: [...new Set(r.legs.map((l) => l.train_no))],
      hasBus: false,
    });
  }, null);
}

export function lowestJourney(list: TrainBusJourney[]): Lowest | null {
  return list.reduce<Lowest | null>((best, j) => {
    if (!j.all_trains_confirmed || !(j.train_fare > 0) || gone(j.dep.slice(0, 10), j.dep.slice(11, 16))) return best;
    return cheaper(best, {
      id: j.id,
      fare: j.train_fare,
      minutes: j.total_minutes,
      duration: j.total_str,
      trains: j.legs.flatMap((l) => (l.mode === 'train' ? [l.train_no] : [])),
      hasBus: j.has_bus,
    });
  }, null);
}

/** Brings the highlighted card into view. False when it isn't on the page. */
export function showLowestCard(): boolean {
  const el = document.querySelector<HTMLElement>('[data-lowest-fare]');
  if (!el) return false;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // A card taller than the screen (phones) starts at its top, where the badge is.
  const tall = el.offsetHeight > window.innerHeight - 200;
  el.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: tall ? 'start' : 'center' });
  return true;
}

/** A light that keeps travelling around the edge of whatever is inside. */
export const LowestFareRing: React.FC<{ on: boolean; children: React.ReactNode }> = ({ on, children }) =>
  on ? (
    <div className="lf-ring" data-lowest-fare="">
      {children}
    </div>
  ) : (
    <>{children}</>
  );

export const LowestFareBadge: React.FC<{ hasBus?: boolean }> = ({ hasBus }) => (
  <span className="lf-shine inline-flex items-center gap-1 h-6 px-2.5 rounded-md bg-[var(--rw-primary)] text-white text-[11px] font-bold tracking-wide">
    <IndianRupee className="w-3.5 h-3.5" aria-hidden="true" /> {hasBus ? 'LOWEST TRAIN FARE' : 'LOWEST FARE'}
  </span>
);

/** Pinned above every results list, whichever tab is open. */
export const LowestFareBanner: React.FC<{ lowest: Lowest | null; className?: string; onShow: () => void }> = ({ lowest, className, onShow }) => {
  if (!lowest) return null;
  const n = lowest.trains.length;
  return (
    <div className="lf-ring mb-4">
      <button
        type="button"
        onClick={() => {
          haptic('select');
          onShow();
        }}
        className="relative w-full text-left rounded-[18px] bg-[var(--rw-card)] px-4 sm:px-5 py-3 flex items-center gap-3 sm:gap-4"
      >
        <span className="min-w-0 flex-1 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-4">
          <span className="flex items-center gap-3">
            <LowestFareBadge hasBus={lowest.hasBus} />
            <span className="text-[22px] font-extrabold text-[var(--rw-text)] tabular-nums leading-none">₹{lowest.fare.toLocaleString('en-IN')}</span>
          </span>
          <span className="text-[13px] text-[var(--rw-muted)]">
            {n === 1 ? 'Train' : `${n} trains:`} {lowest.trains.join(' + ')} · {lowest.duration} · confirmed seats{className ? ` in ${className}` : ''}
            {lowest.hasBus ? ' · bus fare is extra' : ''}
          </span>
        </span>
        <span className="shrink-0 inline-flex items-center gap-1 text-[14px] font-semibold text-[var(--rw-primary)]">
          Show <ArrowDown className="w-4 h-4" aria-hidden="true" />
        </span>
      </button>
    </div>
  );
};
