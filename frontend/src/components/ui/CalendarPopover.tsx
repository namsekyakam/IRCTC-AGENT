import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { localIsoDate, localIsoDateOffset } from '../../utils/time';
import { haptic } from '../../utils/haptics';

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
/** IRCTC opens bookings 60 days before the journey (excluding the travel day). */
const BOOKING_WINDOW_DAYS = 60;

const iso = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

interface CalendarPopoverProps {
  value: string;
  onSelect: (isoDate: string) => void;
  onClose: () => void;
  /** Earliest date that can be picked (YYYY-MM-DD). Defaults to today. */
  min?: string;
  /** Horizontal placement of the desktop popover relative to its positioned parent. */
  align?: 'left' | 'center' | 'right';
  /** Render in the page flow (for use inside scrolling dialogs) instead of as a floating popover. */
  inline?: boolean;
}

/** One month grid. */
const Month: React.FC<{ year: number; month: number; value: string; min: string; max: string; today: string; onPick: (d: string) => void }> = ({
  year,
  month,
  value,
  min,
  max,
  today,
  onPick,
}) => {
  const first = new Date(year, month, 1).getDay();
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  return (
    <div className="min-w-0">
      <p className="text-center text-[15px] font-bold text-[var(--rw-text)] mb-3">
        {MONTH_NAMES[month]} {year}
      </p>
      <div className="grid grid-cols-7 text-center text-[12px] font-semibold text-[var(--rw-muted)] mb-1">
        {WEEKDAYS.map((w, i) => (
          <span key={w} className={`py-1 ${i === 0 ? 'text-[#d14343]' : ''}`}>
            {w}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-y-1" role="grid" aria-label={`${MONTH_NAMES[month]} ${year}`}>
        {cells.map((d, i) => {
          if (d === null) return <span key={`b${i}`} />;
          const key = iso(year, month, d);
          const disabled = key < min || key > max;
          const selected = key === value;
          const isToday = key === today;
          const sunday = (first + d - 1) % 7 === 0;
          return (
            <button
              key={key}
              type="button"
              disabled={disabled}
              aria-pressed={selected}
              aria-label={new Date(year, month, d).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
              onClick={() => onPick(key)}
              className={`relative mx-auto w-10 h-10 sm:w-11 sm:h-11 rounded-full text-[14px] font-semibold flex flex-col items-center justify-center transition ${
                selected
                  ? 'text-white shadow-md'
                  : disabled
                    ? 'text-[var(--rw-border-strong,#c7cdd9)] cursor-not-allowed'
                    : `${sunday ? 'text-[#d14343]' : 'text-[var(--rw-text)]'} hover:bg-[var(--rw-primary-soft)]`
              }`}
              style={selected ? { background: 'var(--rw-primary)' } : undefined}
            >
              {d}
              {isToday && <span className={`absolute bottom-1 w-1 h-1 rounded-full ${selected ? 'bg-white' : 'bg-[var(--rw-primary)]'}`} aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </div>
  );
};

/**
 * A two-month travel-date calendar. On wide screens it drops down below its parent
 * (which must be `relative`); on phones it opens as a sheet from the bottom.
 */
export const CalendarPopover: React.FC<CalendarPopoverProps> = ({ value, onSelect, onClose, min, align = 'center', inline = false }) => {
  const today = localIsoDate();
  const minIso = min && min > today ? min : today;
  const maxIso = localIsoDateOffset(BOOKING_WINDOW_DAYS + 60);
  const bookingOpensTill = localIsoDateOffset(BOOKING_WINDOW_DAYS);
  const start = value && value >= minIso ? value : minIso;
  const [view, setView] = useState(() => ({ y: Number(start.slice(0, 4)), m: Number(start.slice(5, 7)) - 1 }));
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      // The parent holds the button that opened the calendar; that button toggles it itself.
      const scope = ref.current?.parentElement ?? ref.current;
      if (scope && !scope.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    // Defer so the click that opened the calendar doesn't close it again.
    const t = window.setTimeout(() => document.addEventListener('mousedown', onDown), 0);
    document.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const next = useMemo(() => (view.m === 11 ? { y: view.y + 1, m: 0 } : { y: view.y, m: view.m + 1 }), [view]);
  const minMonth = Number(minIso.slice(0, 4)) * 12 + Number(minIso.slice(5, 7)) - 1;
  const maxMonth = Number(maxIso.slice(0, 4)) * 12 + Number(maxIso.slice(5, 7)) - 1;
  const cur = view.y * 12 + view.m;
  const canPrev = cur > minMonth;
  const canNext = cur + 1 < maxMonth;
  const shift = (n: number) => setView(({ y, m }) => ({ y: y + Math.floor((m + n) / 12), m: (((m + n) % 12) + 12) % 12 }));

  const pick = (d: string) => {
    haptic('select');
    onSelect(d);
    onClose();
  };

  const quick: [string, string][] = [
    ['Today', today],
    ['Tomorrow', localIsoDateOffset(1)],
    ['Day after', localIsoDateOffset(2)],
  ];
  const alignCls = align === 'left' ? 'sm:left-0' : align === 'right' ? 'sm:right-0' : 'sm:left-1/2 sm:-translate-x-1/2';

  return (
    <>
      {!inline && <div className="animate-fade-in fixed inset-0 z-40 sm:hidden" style={{ background: 'rgba(11,18,32,0.45)' }} aria-hidden="true" />}
      <div
        ref={ref}
        role="dialog"
        aria-label="Choose travel date"
        className={inline ? 'animate-slide-up mt-2 rounded-2xl border border-[var(--rw-border)] p-4' : `m-sheet-sm fixed inset-x-0 bottom-0 z-50 max-h-[85vh] overflow-y-auto rounded-t-3xl sm:absolute sm:inset-x-auto sm:bottom-auto sm:top-full sm:mt-2 sm:w-[640px] sm:max-h-none sm:overflow-visible sm:rounded-2xl border border-[var(--rw-border)] shadow-[0_20px_60px_rgba(10,20,52,0.25)] p-4 sm:p-5 ${alignCls}`}
        style={{ background: 'var(--rw-card)' }}
      >
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex gap-2 overflow-x-auto no-scrollbar">
            {quick.map(([label, d]) => (
              <button
                key={label}
                type="button"
                onClick={() => pick(d)}
                className={`shrink-0 h-8 px-3 rounded-full border text-[13px] font-semibold transition ${
                  value === d ? 'border-[var(--rw-primary)] text-[var(--rw-primary)] bg-[var(--rw-primary-soft)]' : 'border-[var(--rw-border)] text-[var(--rw-text)] hover:border-[var(--rw-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button type="button" onClick={onClose} aria-label="Close calendar" className={`${inline ? 'hidden' : 'sm:hidden'} w-8 h-8 rounded-full flex items-center justify-center text-[var(--rw-muted)] hover:bg-[var(--rw-bg)]`}>
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => shift(-1)}
            disabled={!canPrev}
            aria-label="Previous month"
            className="absolute left-0 -top-1 w-8 h-8 rounded-full flex items-center justify-center text-[var(--rw-primary)] hover:bg-[var(--rw-primary-soft)] disabled:opacity-30 disabled:cursor-not-allowed"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => shift(1)}
            disabled={!canNext}
            aria-label="Next month"
            className="absolute right-0 -top-1 w-8 h-8 rounded-full flex items-center justify-center text-[var(--rw-primary)] hover:bg-[var(--rw-primary-soft)] disabled:opacity-30 disabled:cursor-not-allowed"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
          <div className={`grid grid-cols-1 ${inline ? 'md:grid-cols-2' : 'sm:grid-cols-2'} gap-6 sm:gap-8`}>
            <Month year={view.y} month={view.m} value={value} min={minIso} max={maxIso} today={today} onPick={pick} />
            <div className={inline ? 'hidden md:block' : 'hidden sm:block'}>
              <Month year={next.y} month={next.m} value={value} min={minIso} max={maxIso} today={today} onPick={pick} />
            </div>
          </div>
        </div>

        <p className="mt-4 pt-3 border-t border-[var(--rw-border)] text-[12px] text-[var(--rw-muted)] flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--rw-primary)]" aria-hidden="true" /> Today
          </span>
          <span>
            IRCTC booking is open up to{' '}
            <strong className="text-[var(--rw-text)]">
              {new Date(bookingOpensTill + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
            </strong>{' '}
            (60 days ahead)
          </span>
        </p>
      </div>
    </>
  );
};
