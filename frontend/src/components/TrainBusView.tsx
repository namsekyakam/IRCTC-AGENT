import React, { useEffect, useState } from 'react';
import { AlertCircle, ArrowLeftRight, Bus, Calendar, Flag, Info, MapPin, Search, Siren, TrainFront, Check, Clock, Shuffle } from 'lucide-react';
import { StationInput } from './StationInput';
import { CalendarPopover } from './ui/CalendarPopover';
import { getTrainBus } from '../services/api';
import type { StationItem, TrainBusMode, TrainBusResponse } from '../types';
import { localIsoDate } from '../utils/time';
import { haptic } from '../utils/haptics';
import { loadResult, savedResult } from '../utils/navigation';
import type { Entry, Trip } from '../utils/navigation';
import { MixedResultsWorkspace } from './results/MixedResultsWorkspace';
import type { ResultCardHandlers } from './results/ResultCard';

/**
 * Train + Bus and Reach anyhow: a search card first, then a results page laid out like the
 * train results page.
 */

type Handlers = Pick<ResultCardHandlers, 'onOpenSchedule' | 'onOpenCoachLayout' | 'onOpenFareBreakdown' | 'onOpenWatchdog'>;

interface Props extends Handlers {
  mode: Exclude<TrainBusMode, 'trains'>;
  initialFrom?: StationItem | null;
  initialTo?: StationItem | null;
  initialDate?: string;
  /** The step in the browser's history this screen is for: its trip, if a search was made. */
  entry: Entry;
  /** Opens the results of a new search as the next step. */
  onSearch: (trip: Trip) => void;
}

function quickDate(offset: number) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return {
    iso: localIsoDate(d),
    label: offset === 0 ? 'Today' : offset === 1 ? 'Tomorrow' : d.toLocaleDateString('en-IN', { weekday: 'short' }),
    sub: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
  };
}

const COPY: Record<Exclude<TrainBusMode, 'trains'>, { eyebrow: string; title: string; text: string; button: string; points: [React.ElementType, string, string][] }> = {
  mixed: {
    eyebrow: 'Train + Bus',
    title: "Go where trains alone can't take you",
    text: 'Mix trains and government buses in any order, with up to 5 legs: a train then a bus, a bus then a train, or train, bus, train. Trains show live seats; buses come from published state transport timetables.',
    button: 'Find train + bus routes',
    points: [
      [Shuffle, 'Any order', 'Train → bus, bus → train, or longer mixes'],
      [TrainFront, 'Live train seats', 'Same live seats and fares as train search'],
      [Bus, '20+ state bus services', 'UPSRTC, MSRTC, KSRTC, TNSTC and more'],
    ],
  },
  emergency: {
    eyebrow: 'Reach anyhow',
    title: 'Need to travel urgently? Find any way there',
    text: 'For when you must reach today or tomorrow. We try every mix of trains and buses, up to 5 legs, and only use trains that have a confirmed seat right now.',
    button: 'Find a way now',
    points: [
      [Check, 'Confirmed train seats only', 'Waitlisted and RAC trains are left out'],
      [Clock, 'Fastest arrival first', 'Sorted by when you actually get there'],
      [Bus, 'Backup buses', 'Each bus shows later ones that still connect'],
    ],
  },
};

export const TrainBusView: React.FC<Props> = ({ mode, initialFrom = null, initialTo = null, initialDate, entry, onSearch, ...handlers }) => {
  const emergency = mode === 'emergency';
  const copy = COPY[mode];
  const trip = entry.trip;
  const filled = trip || entry.draft;
  const [fromStation, setFromStation] = useState<StationItem | null>(filled ? filled.from : initialFrom);
  const [toStation, setToStation] = useState<StationItem | null>(filled ? filled.to : initialTo);
  const [date, setDate] = useState<string>(filled ? filled.date : emergency ? quickDate(0).iso : initialDate && initialDate >= localIsoDate() ? initialDate : quickDate(1).iso);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [result, setResult] = useState<TrainBusResponse | null>(() => (trip ? savedResult<TrainBusResponse>(entry.key) : null));
  const [loading, setLoading] = useState(!!trip && !result);
  const [error, setError] = useState<string | null>(null);
  const quickDates = [quickDate(0), quickDate(1), quickDate(2)];

  const run = (from: StationItem | null, to: StationItem | null, d: string) => {
    if (!from || !to) {
      setError('Pick where you are starting from and where you want to go.');
      haptic('warning');
      return;
    }
    if (from.code === to.code) {
      setError('Starting point and destination are the same.');
      haptic('warning');
      return;
    }
    haptic('tap');
    onSearch({ from, to, date: d, quota: 'GN', travelClass: 'ALL' });
  };

  // This screen is one search: load its results, unless they are still here from before.
  useEffect(() => {
    if (!trip || result) return;
    let gone = false;
    loadResult(entry.key, () => getTrainBus(trip.from.code, trip.to.code, trip.date, mode))
      .then((res) => {
        if (gone) return;
        setResult(res);
        haptic(res.journeys.length ? 'success' : 'warning');
      })
      .catch((e) => {
        if (gone) return;
        setError(e instanceof Error && e.message ? e.message : 'Could not search right now. Please try again.');
        haptic('error');
      })
      .finally(() => !gone && setLoading(false));
    return () => {
      gone = true;
    };
    // A new search is a new screen, so this runs once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (trip) {
    return (
      <MixedResultsWorkspace
        mode={mode}
        fromStation={trip.from}
        toStation={trip.to}
        journeyDate={trip.date}
        result={result}
        isSearching={loading}
        searchError={error}
        onSearch={run}
        {...handlers}
      />
    );
  }

  const accent = emergency ? 'var(--rw-red)' : 'var(--rw-primary)';

  return (
    <div className="max-w-5xl mx-auto px-3.5 sm:px-6 py-6 space-y-6">
      <div className="text-center space-y-2">
        <span
          className={`inline-flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wider rounded-full px-3 py-1 border ${
            emergency ? 'text-[var(--rw-red)] bg-[var(--rw-red-soft)] border-[var(--rw-red)]/30' : 'text-[var(--rw-primary)] bg-[var(--rw-primary-soft)] border-[var(--rw-line)]'
          }`}
        >
          {emergency ? (
            <Siren className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <>
              <TrainFront className="w-3.5 h-3.5" aria-hidden="true" /> + <Bus className="w-3.5 h-3.5" aria-hidden="true" />
            </>
          )}{' '}
          {copy.eyebrow}
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--rw-text)]">{copy.title}</h1>
        <p className="text-[15px] text-[var(--rw-muted)] max-w-2xl mx-auto">{copy.text}</p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(fromStation, toStation, date);
        }}
        className="bg-[var(--rw-card)] border border-[var(--rw-border)] rounded-2xl shadow-sm p-4 sm:p-6 space-y-5"
        aria-label={copy.button}
      >
        <div className="grid sm:grid-cols-[1fr_auto_1fr] gap-2 items-end">
          <div className="flex items-start gap-2">
            <MapPin className="w-4 h-4 text-red-500 mt-7 shrink-0" aria-hidden="true" />
            <div className="flex-1">
              <StationInput label="From" value={fromStation} onChange={setFromStation} />
            </div>
          </div>
          <button
            type="button"
            aria-label="Swap from and to"
            onClick={() => {
              haptic('select');
              setFromStation(toStation);
              setToStation(fromStation);
            }}
            className="m-press flex items-center justify-center w-9 h-9 rounded-full border border-[var(--rw-border)] bg-[var(--rw-bg)] hover:bg-[var(--rw-chip)] transition mb-1.5 self-center mx-auto"
          >
            <ArrowLeftRight className="w-4 h-4 text-[var(--rw-muted)]" aria-hidden="true" />
          </button>
          <div className="flex items-start gap-2">
            <Flag className="w-4 h-4 text-[var(--rw-green)] mt-7 shrink-0" aria-hidden="true" />
            <div className="flex-1">
              <StationInput label="To" value={toStation} onChange={setToStation} />
            </div>
          </div>
        </div>

        <div>
          <span className="text-[13px] font-semibold text-[var(--rw-muted)] flex items-center gap-1.5 mb-1.5">
            <Calendar className="w-3.5 h-3.5" aria-hidden="true" /> Journey date
          </span>
          <div className="relative grid grid-cols-4 gap-2">
            {quickDates.map((qd) => (
              <button
                key={qd.iso}
                type="button"
                onClick={() => {
                  haptic('select');
                  setDate(qd.iso);
                }}
                aria-pressed={date === qd.iso}
                className={`m-press rounded-xl border px-2 py-2.5 text-center transition ${
                  date === qd.iso ? 'border-2 bg-[var(--rw-primary-soft)]' : 'border-[var(--rw-border)] bg-[var(--rw-card)] hover:bg-[var(--rw-bg)]'
                }`}
                style={date === qd.iso ? { borderColor: accent } : undefined}
              >
                <span className="block text-[12px] text-[var(--rw-muted)]">{qd.label}</span>
                <span className="block text-[14px] font-bold text-[var(--rw-text)]">{qd.sub}</span>
              </button>
            ))}
            <button
              type="button"
              aria-haspopup="dialog"
              aria-expanded={calendarOpen}
              onClick={() => setCalendarOpen((o) => !o)}
              className={`m-press rounded-xl border px-2 py-2.5 text-center transition ${
                !quickDates.some((qd) => qd.iso === date) ? 'border-2 bg-[var(--rw-primary-soft)]' : 'border-[var(--rw-border)] bg-[var(--rw-card)] hover:bg-[var(--rw-bg)]'
              }`}
              style={!quickDates.some((qd) => qd.iso === date) ? { borderColor: accent } : undefined}
            >
              <span className="block text-[12px] text-[var(--rw-muted)]">Other date</span>
              <span className="block text-[14px] font-bold text-[var(--rw-text)]">
                {quickDates.some((qd) => qd.iso === date) ? 'Calendar' : new Date(date + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
              </span>
            </button>
            {calendarOpen && <CalendarPopover value={date} onSelect={setDate} onClose={() => setCalendarOpen(false)} align="left" />}
          </div>
        </div>

        {error && (
          <div role="alert" className="flex items-center gap-2 text-[14px] text-[var(--rw-red)] bg-[var(--rw-red-soft)] border border-[var(--rw-red)]/30 rounded-lg px-3 py-2">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="m-press m-shine w-full h-12 rounded-full text-white text-[16px] font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60 shadow-md"
          style={{
            background: emergency
              ? 'linear-gradient(90deg, #b91c1c, #e11d48)'
              : 'linear-gradient(90deg, var(--rw-primary), color-mix(in srgb, var(--rw-primary) 70%, #22d3ee))',
          }}
        >
          {emergency ? <Siren className="w-4 h-4" aria-hidden="true" /> : <Search className="w-4 h-4" aria-hidden="true" />}
          {copy.button}
        </button>

        <p className="text-[13px] text-[var(--rw-muted)] flex items-start gap-1.5">
          <Info className="w-4 h-4 mt-px shrink-0 text-[var(--rw-primary)]" aria-hidden="true" />
          <span>
            <strong className="text-[var(--rw-text)]">Important:</strong> every leg is a separate ticket and trains and buses don't wait for each other.
            Bus seats can't be checked live, so book the bus or reach the bus stand early.
          </span>
        </p>
      </form>

      <div className="grid sm:grid-cols-3 gap-3">
        {copy.points.map(([Icon, title, text], i) => (
          <div key={title} className="m-rise rounded-xl border border-[var(--rw-border)] bg-[var(--rw-card)] p-4 flex gap-3" style={{ '--i': i } as React.CSSProperties}>
            <span
              className={`w-9 h-9 shrink-0 rounded-lg flex items-center justify-center ${
                emergency ? 'bg-[var(--rw-red-soft)] text-[var(--rw-red)]' : 'bg-[var(--rw-primary-soft)] text-[var(--rw-primary)]'
              }`}
              aria-hidden="true"
            >
              <Icon className="w-4.5 h-4.5" />
            </span>
            <div>
              <p className="text-[14px] font-bold text-[var(--rw-text)]">{title}</p>
              <p className="text-[13px] text-[var(--rw-muted)]">{text}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default TrainBusView;
