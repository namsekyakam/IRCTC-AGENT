import React from 'react';
import { ChevronRight, X } from 'lucide-react';
import { groups, name } from './core/catalog.ts';
import type { Train } from './core/catalog.ts';
import { fresh, nextStopIndex, recentEvent } from './core/motion.ts';
import type { Run } from './core/motion.ts';
import { duration, MIN, fmt, IST } from './core/time.ts';
import { formatDisplayTime } from '../utils/time';

export type Clock = (minutes: number) => string;
/** Minutes since midnight in India, as a clock time in the format chosen in Settings. */
export const clockFor = (use12Hour: boolean): Clock => (m) => formatDisplayTime(fmt(m), use12Hour);
/** A moment as minutes on the clock in India. */
export const momentMinutes = (ts: number) => (ts + IST) / MIN;

export const TrainBadge: React.FC<{ train: Train }> = ({ train }) => (
  <span
    className="shrink-0 inline-flex items-center justify-center min-w-[52px] h-6 px-1.5 rounded-md text-white text-[12px] font-bold tabular-nums"
    style={{ backgroundColor: `color-mix(in srgb, ${groups[train.group].color} 82%, black)` }}
  >
    {train.num}
  </span>
);

export const Row: React.FC<{ onClick: () => void; left?: React.ReactNode; title: string; sub: React.ReactNode; right?: React.ReactNode }> = ({
  onClick,
  left,
  title,
  sub,
  right,
}) => (
  <button type="button" onClick={onClick} className="w-full text-left flex items-center gap-3 px-2.5 py-2.5 rounded-xl hover:bg-[var(--rw-bg)] transition-colors">
    {left}
    <span className="flex-1 min-w-0">
      <span className="block text-[14px] font-semibold leading-snug">{title}</span>
      <span className="block text-[12.5px] text-[var(--rw-muted)] leading-snug">{sub}</span>
    </span>
    {right ?? <ChevronRight className="w-4 h-4 text-[var(--rw-muted)] shrink-0" aria-hidden="true" />}
  </button>
);

export const Chips = <T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (v: T) => void;
}) => (
  <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
    {options.map(([v, text]) => (
      <button
        key={v}
        type="button"
        aria-pressed={value === v}
        onClick={() => onChange(v)}
        className={`m-press h-8 px-3 rounded-full border text-[13px] ${
          value === v
            ? 'border-[var(--rw-primary)] bg-[var(--rw-primary-soft)] text-[var(--rw-primary)] font-semibold'
            : 'border-[var(--rw-border)] hover:border-[var(--rw-primary)]'
        }`}
      >
        {text}
      </button>
    ))}
  </div>
);

export const PanelHead: React.FC<{ title: string; sub?: React.ReactNode; badge?: React.ReactNode; onClose: () => void }> = ({ title, sub, badge, onClose }) => (
  <div className="flex items-start gap-3">
    <div className="flex-1 min-w-0">
      <h1 className="text-[18px] font-bold leading-tight flex flex-wrap items-center gap-x-2 gap-y-1">
        {badge}
        {title}
      </h1>
      {sub && <p className="mt-1 text-[13px] text-[var(--rw-muted)]">{sub}</p>}
    </div>
    <button type="button" onClick={onClose} aria-label="Close" className="rw-btn-ghost !h-9 !w-9 !p-0 justify-center shrink-0">
      <X className="w-4 h-4" />
    </button>
  </div>
);

export const Note: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="text-[13px] leading-relaxed text-[var(--rw-muted)]">{children}</p>
);

const lateText = (mins: number) => (Math.abs(mins) < 3 ? 'On time' : `${duration(Math.abs(mins))} ${mins < 0 ? 'early' : 'late'}`);

/** How the train is doing, and whether that comes from a report or only from the timetable. */
export function describe(r: Run, now: number, clock: Clock): { headline: string; status: string; tone: 'good' | 'late' | 'plain'; source: string } {
  const { train: t, fix } = r;
  const next = nextStopIndex(r);
  const at = (i: number) => clock(r.times[2 * i]);
  const reported = fresh(fix, now) || recentEvent(fix, now);
  let headline: string;
  if (r.phase === 'cancelled') headline = 'Cancelled for this date';
  else if (r.phase === 'changed') headline = fix?.changedRoute === 'diverted' ? 'Running on a changed route' : 'Running only part of its route';
  else if (r.phase === 'unlisted') headline = 'Does not run on this date';
  else if (r.phase === 'arrived') headline = `Reached ${name(t.stops[fix?.last ?? t.stops.length - 1][0])}`;
  else if (fix?.held) headline = `Waiting at ${name(t.stops[0][0])}`;
  else if (r.phase === 'waiting') headline = `Leaves ${name(t.stops[fix?.first ?? 0][0])} at ${clock(r.times[2 * (fix?.first ?? 0) + 1])}`;
  else if (r.phase === 'stopped') headline = `At ${name(t.stops[r.index][0])}`;
  else headline = `Next stop ${name(t.stops[next][0])}, about ${at(next)}`;
  const running = r.phase === 'running' || r.phase === 'stopped';
  if (reported && fix?.delay !== undefined && running) {
    const age = Math.max(0, Math.round((now - fix.stamp) / MIN));
    return { headline, status: lateText(fix.delay), tone: fix.delay >= 10 ? 'late' : 'good', source: age < 1 ? 'Reported just now' : `Reported ${duration(age)} ago` };
  }
  if (r.phase === 'cancelled' || r.phase === 'changed') return { headline, status: 'Reported', tone: 'late', source: 'Check with the railway before you travel' };
  return { headline, status: 'Estimated', tone: 'plain', source: running ? 'From the timetable and its usual delays, no live report yet' : 'From the timetable' };
}
