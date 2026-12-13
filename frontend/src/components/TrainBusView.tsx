import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  Bus,
  Calendar,
  Check,
  Clock,
  ExternalLink,
  Flag,
  Info,
  MapPin,
  Search,
  TrainFront,
  Footprints,
} from 'lucide-react';
import { StationInput } from './StationInput';
import { CalendarPopover } from './ui/CalendarPopover';
import { getTrainBus } from '../services/api';
import type { StationItem, TrainBusBusLeg, TrainBusJourney, TrainBusLeg, TrainBusResponse, TrainBusTrainLeg } from '../types';
import { formatDisplayTime, localIsoDate } from '../utils/time';
import { useTheme } from '../context/ThemeContext';
import { classifySeat, prettyStation, shortSeatStatus } from './results/resultUtils';
import { haptic } from '../utils/haptics';

type Filter = 'ALL' | 'TRAIN_BUS' | 'BUS_TRAIN' | 'BUS_ONLY';

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'ALL', label: 'All' },
  { key: 'TRAIN_BUS', label: 'Train → Bus' },
  { key: 'BUS_TRAIN', label: 'Bus → Train' },
  { key: 'BUS_ONLY', label: 'Bus only' },
];

const SEAT_TEXT: Record<string, string> = {
  available: 'text-[var(--rw-green)]',
  rac: 'text-[var(--rw-amber)]',
  waitlist: 'text-[#c2410c]',
  closed: 'text-[var(--rw-red)]',
  unknown: 'text-[var(--rw-muted)]',
};

function dayOffset(base: string, iso: string): number {
  const a = new Date(base.slice(0, 10) + 'T00:00');
  const b = new Date(iso.slice(0, 10) + 'T00:00');
  return Math.round((b.getTime() - a.getTime()) / 86400000);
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

const LegIcon: React.FC<{ mode: 'train' | 'bus' }> = ({ mode }) => (
  <span
    className={`w-9 h-9 shrink-0 rounded-full flex items-center justify-center ${
      mode === 'train' ? 'bg-[var(--rw-primary-soft)] text-[var(--rw-primary)]' : 'bg-[var(--rw-amber-soft)] text-[var(--rw-amber)]'
    }`}
    aria-hidden="true"
  >
    {mode === 'train' ? <TrainFront className="w-4.5 h-4.5" /> : <Bus className="w-4.5 h-4.5" />}
  </span>
);

interface CardProps {
  j: TrainBusJourney;
  index: number;
  fmt: (iso: string) => string;
}

const TrainLegBody: React.FC<{ leg: TrainBusTrainLeg; fmt: (iso: string) => string }> = ({ leg, fmt }) => {
  const seats = Object.entries(leg.seats || {});
  seats.sort(([, a], [, b]) => (classifySeat(a) === 'available' ? 0 : 1) - (classifySeat(b) === 'available' ? 0 : 1));
  return (
    <div className="min-w-0 flex-1">
      <p className="text-[15px] font-bold text-[var(--rw-text)] truncate">
        {leg.train_name} <span className="font-semibold text-[var(--rw-muted)]">· {leg.train_no}</span>
      </p>
      <p className="text-[14px] text-[var(--rw-text)] mt-0.5">
        <span className="font-semibold tabular-nums">{fmt(leg.dep)}</span> {prettyStation(leg.from_name)} ({leg.from})
        <span className="text-[var(--rw-muted)]"> → </span>
        <span className="font-semibold tabular-nums">{fmt(leg.arr)}</span> {prettyStation(leg.to_name)} ({leg.to})
      </p>
      <p className="text-[13px] text-[var(--rw-muted)] mt-0.5">
        {leg.duration}
        {leg.category?.label ? ` · ${leg.category.label}` : ''} · Live seats
      </p>
      {seats.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-2">
          {seats.slice(0, 4).map(([cls, st]) => {
            const kind = classifySeat(st);
            const fare = leg.fares?.[cls];
            return (
              <span
                key={cls}
                className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border text-[12px] font-bold ${
                  kind === 'available' ? 'border-[var(--rw-green-border)] bg-[var(--rw-green-soft)]' : 'border-[var(--rw-border)] bg-[var(--rw-card)]'
                }`}
              >
                <span className="text-[var(--rw-text)]">{cls}</span>
                <span className={`uppercase ${SEAT_TEXT[kind]}`}>
                  {kind === 'available' && <Check className="inline w-3 h-3 -mt-0.5" aria-hidden="true" />} {shortSeatStatus(st)}
                </span>
                {fare ? <span className="font-semibold text-[var(--rw-muted)] tabular-nums">₹{fare.toLocaleString('en-IN')}</span> : null}
              </span>
            );
          })}
        </div>
      )}
      <a
        href={leg.booking_link}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => haptic('tap')}
        className="m-press inline-flex items-center gap-1.5 mt-2.5 h-9 px-3.5 rounded-full text-[13px] font-semibold text-white bg-[var(--rw-primary)] hover:opacity-90"
      >
        Book train on IRCTC <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
      </a>
    </div>
  );
};

const BusLegBody: React.FC<{ leg: TrainBusBusLeg; fmt: (iso: string) => string }> = ({ leg, fmt }) => (
  <div className="min-w-0 flex-1">
    <p className="text-[15px] font-bold text-[var(--rw-text)]">
      {leg.operator} bus
      {leg.bus_class ? <span className="font-semibold text-[var(--rw-muted)]"> · {leg.bus_class}</span> : null}
    </p>
    <p className="text-[14px] text-[var(--rw-text)] mt-0.5">
      <span className="font-semibold tabular-nums">{fmt(leg.dep)}</span> {leg.from_stop}
      <span className="text-[var(--rw-muted)]"> → </span>
      <span className="font-semibold tabular-nums">{fmt(leg.arr)}</span> {leg.to_stop}
    </p>
    <p className="text-[13px] text-[var(--rw-muted)] mt-0.5 break-words">
      {leg.duration}
      {leg.route_name ? ` · Route: ${leg.route_name}` : ''}
    </p>
    <div className="flex flex-wrap gap-1.5 mt-2">
      <span className="inline-flex items-center h-6 px-2.5 rounded-full bg-[var(--rw-amber-soft)] text-[var(--rw-amber)] text-[12px] font-semibold">
        Published timetable{leg.estimated_times ? ' · some times estimated' : ''}
      </span>
      <span className="inline-flex items-center h-6 px-2.5 rounded-full bg-[var(--rw-chip)] text-[var(--rw-muted)] text-[12px] font-medium">
        Government bus{leg.state ? ` · ${leg.state}` : ''}
      </span>
    </div>
    <div className="flex flex-wrap gap-2 mt-2.5">
      {leg.book_url && (
        <a
          href={leg.book_url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => haptic('tap')}
          className="m-press inline-flex items-center gap-1.5 min-h-9 py-1.5 px-3.5 rounded-full text-[13px] font-semibold text-left border border-[var(--rw-primary)] text-[var(--rw-primary)] hover:bg-[var(--rw-primary-soft)]"
        >
          Book on {leg.operator} <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
        </a>
      )}
      <a
        href={leg.private_link}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => haptic('tap')}
        className="m-press inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full text-[13px] font-semibold border border-[var(--rw-border)] text-[var(--rw-text)] hover:border-[var(--rw-primary)]"
      >
        Private buses on redBus <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
      </a>
    </div>
  </div>
);

const LegRow: React.FC<{ leg: TrainBusLeg; fmt: (iso: string) => string }> = ({ leg, fmt }) => (
  <div className="flex gap-3">
    <LegIcon mode={leg.mode} />
    {leg.mode === 'train' ? <TrainLegBody leg={leg} fmt={fmt} /> : <BusLegBody leg={leg} fmt={fmt} />}
  </div>
);

const JourneyCard: React.FC<CardProps> = ({ j, index, fmt }) => {
  const first = j.legs[0];
  const last = j.legs[j.legs.length - 1];
  const extraDays = dayOffset(j.dep, j.arr);
  const train = j.legs.find((l): l is TrainBusTrainLeg => l.mode === 'train');
  const bus = j.legs.find((l): l is TrainBusBusLeg => l.mode === 'bus');

  const chip =
    j.kind === 'TRAIN_BUS'
      ? { text: 'TRAIN + BUS', cls: 'bg-[var(--rw-primary-soft)] text-[var(--rw-primary)]' }
      : j.kind === 'BUS_TRAIN'
      ? { text: 'BUS + TRAIN', cls: 'bg-[var(--rw-amber-soft)] text-[var(--rw-amber)]' }
      : { text: 'BUS ONLY', cls: 'bg-[var(--rw-chip)] text-[var(--rw-text)]' };

  const hubCity = j.hub ? prettyStation(j.hub.city || j.hub.name) : '';
  const title =
    j.kind === 'TRAIN_BUS'
      ? `Train to ${hubCity}, then ${bus?.operator} bus`
      : j.kind === 'BUS_TRAIN'
      ? `${bus?.operator} bus to ${hubCity}, then train`
      : `${bus?.operator} bus all the way`;

  const seatNote =
    j.seat_kind === 'CONFIRMED'
      ? { text: 'Train seats available', cls: 'text-[var(--rw-green)]' }
      : j.seat_kind === 'RAC'
      ? { text: 'Train in RAC', cls: 'text-[var(--rw-amber)]' }
      : j.seat_kind === 'WAITLIST'
      ? { text: 'Train waitlisted', cls: 'text-[#c2410c]' }
      : j.seat_kind === 'BUS'
      ? { text: 'Bus seats: check with operator', cls: 'text-[var(--rw-muted)]' }
      : { text: 'Train seats not known', cls: 'text-[var(--rw-muted)]' };

  return (
    <article
      className="m-rise rounded-[18px] border border-[var(--rw-border)] bg-[var(--rw-card)] shadow-[0_2px_10px_rgba(20,30,60,0.06)] overflow-hidden"
      style={{ '--i': Math.min(index, 8) } as React.CSSProperties}
    >
      <div className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2 mb-1.5">
          <span className={`inline-flex items-center h-6 px-2.5 rounded-full text-[11px] font-bold tracking-wide ${chip.cls}`}>{chip.text}</span>
          <span className={`text-[13px] font-semibold ${seatNote.cls}`}>{seatNote.text}</span>
        </div>
        <h3 className="text-[17px] sm:text-[18px] font-bold text-[var(--rw-text)] leading-snug">{title}</h3>

        {/* Times */}
        <div className="flex items-center gap-2 mt-3">
          <div className="text-left">
            <span className="block text-[24px] font-extrabold tabular-nums text-[var(--rw-text)] leading-none">{fmt(j.dep)}</span>
            <span className="block text-[12px] text-[var(--rw-muted)] mt-1 line-clamp-2 max-w-[120px] sm:max-w-[220px]">
              {first.mode === 'train' ? prettyStation(first.from_name) : first.from_stop}
            </span>
          </div>
          <div className="flex flex-col items-center flex-1 px-2 min-w-[70px]">
            <span className="text-[13px] font-semibold text-[var(--rw-text)] mb-1 whitespace-nowrap">{j.total_str}</span>
            <div className="w-full flex items-center" aria-hidden="true">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--rw-primary)] shrink-0" />
              <span className="m-line-draw flex-1 h-[2px] bg-[var(--rw-line)]" style={{ '--i': Math.min(index, 8) } as React.CSSProperties} />
              {j.hub && (
                <>
                  <span className="w-2.5 h-2.5 rounded-full border-2 border-[var(--rw-amber)] bg-[var(--rw-card)] shrink-0" />
                  <span className="m-line-draw flex-1 h-[2px] bg-[var(--rw-line)]" style={{ '--i': Math.min(index, 8) } as React.CSSProperties} />
                </>
              )}
              <span className="m-dot-end w-2.5 h-2.5 rounded-full bg-[var(--rw-primary)] shrink-0" style={{ '--i': Math.min(index, 8) } as React.CSSProperties} />
            </div>
            <span className="text-[12px] text-[var(--rw-muted)] mt-1 text-center">{j.hub ? `Change at ${hubCity}` : 'No change'}</span>
          </div>
          <div className="text-right">
            <span className="block text-[24px] font-extrabold tabular-nums text-[var(--rw-text)] leading-none">
              {fmt(j.arr)}
              {extraDays > 0 && <sup className="text-[12px] font-bold text-[var(--rw-amber)] ml-0.5">+{extraDays}</sup>}
            </span>
            <span className="block text-[12px] text-[var(--rw-muted)] mt-1 line-clamp-2 max-w-[120px] sm:max-w-[220px] ml-auto">
              {last.mode === 'train' ? prettyStation(last.to_name) : last.to_stop}
            </span>
          </div>
        </div>
        {train && train.best_fare > 0 && (
          <p className="text-[13px] text-[var(--rw-muted)] mt-2">
            Train from <span className="font-bold text-[var(--rw-text)]">₹{train.best_fare.toLocaleString('en-IN')}</span> ({train.best_class}) · bus fare on the booking site
          </p>
        )}
      </div>

      {/* Legs */}
      <div className="border-t border-[var(--rw-border)] bg-[var(--rw-bg)] px-4 sm:px-5 py-4 space-y-3">
        <LegRow leg={j.legs[0]} fmt={fmt} />
        {j.hub && (
          <div className="ml-[18px] pl-[27px] border-l-2 border-dashed border-[var(--rw-line)] py-1">
            <p className="text-[13px] text-[var(--rw-text)] flex items-start gap-1.5">
              <Footprints className="w-4 h-4 mt-px shrink-0 text-[var(--rw-amber)]" aria-hidden="true" />
              <span>
                <span className="font-semibold">Change at {hubCity}</span>
                {j.wait_str ? ` · ${j.wait_str} to change` : ''}
                {' · '}
                {j.kind === 'TRAIN_BUS' ? 'Station to bus stand' : 'Bus stand to station'}
                {j.hub.transfer_km > 0.3 ? ` about ${j.hub.transfer_km} km` : ', close by'} ({j.hub.bus_stop})
              </span>
            </p>
          </div>
        )}
        {j.legs[1] && <LegRow leg={j.legs[1]} fmt={fmt} />}
      </div>
    </article>
  );
};

interface Props {
  initialFrom?: StationItem | null;
  initialTo?: StationItem | null;
  initialDate?: string;
}

export const TrainBusView: React.FC<Props> = ({ initialFrom = null, initialTo = null, initialDate }) => {
  const { use12Hour } = useTheme();
  const [fromStation, setFromStation] = useState<StationItem | null>(initialFrom);
  const [toStation, setToStation] = useState<StationItem | null>(initialTo);
  const [date, setDate] = useState<string>(initialDate && initialDate >= localIsoDate() ? initialDate : quickDate(1).iso);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [result, setResult] = useState<TrainBusResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [visible, setVisible] = useState(8);

  const fmt = (iso: string) => formatDisplayTime(iso.slice(11, 16), use12Hour);
  const quickDates = [quickDate(0), quickDate(1), quickDate(2)];

  const run = async () => {
    if (!fromStation || !toStation) {
      setError('Pick where you are starting from and where you want to go.');
      haptic('warning');
      return;
    }
    if (fromStation.code === toStation.code) {
      setError('Starting point and destination are the same.');
      haptic('warning');
      return;
    }
    haptic('tap');
    setError(null);
    setLoading(true);
    setResult(null);
    setFilter('ALL');
    setVisible(8);
    try {
      const res = await getTrainBus(fromStation.code, toStation.code, date);
      setResult(res);
      haptic(res.journeys.length ? 'success' : 'warning');
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'Could not search right now. Please try again.');
      haptic('error');
    } finally {
      setLoading(false);
    }
  };

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { ALL: 0, TRAIN_BUS: 0, BUS_TRAIN: 0, BUS_ONLY: 0 };
    for (const j of result?.journeys || []) {
      c.ALL += 1;
      c[j.kind] += 1;
    }
    return c;
  }, [result]);

  const shown = (result?.journeys || []).filter((j) => filter === 'ALL' || j.kind === filter);
  const updated = result?.source?.updated ? new Date(result.source.updated).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : null;

  return (
    <div className="max-w-5xl mx-auto px-3.5 sm:px-6 py-6 space-y-6">
      <div className="text-center space-y-2">
        <span className="inline-flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wider text-[var(--rw-primary)] bg-[var(--rw-primary-soft)] border border-[var(--rw-line)] rounded-full px-3 py-1">
          <TrainFront className="w-3.5 h-3.5" aria-hidden="true" /> + <Bus className="w-3.5 h-3.5" aria-hidden="true" /> Train + Bus
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--rw-text)]">Go where trains alone can't take you</h1>
        <p className="text-[15px] text-[var(--rw-muted)] max-w-2xl mx-auto">
          Take a train to a nearby town and a government bus the rest of the way, or a bus to a railway town and a train from there. Trains show
          live seats; buses come from published state transport timetables.
        </p>
      </div>

      {/* Search card */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run();
        }}
        className="bg-[var(--rw-card)] border border-[var(--rw-border)] rounded-2xl shadow-sm p-4 sm:p-6 space-y-5"
        aria-label="Search train and bus journeys"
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
                  date === qd.iso ? 'border-2 border-[var(--rw-primary)] bg-[var(--rw-primary-soft)]' : 'border-[var(--rw-border)] bg-[var(--rw-card)] hover:bg-[var(--rw-bg)]'
                }`}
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
                !quickDates.some((qd) => qd.iso === date) ? 'border-2 border-[var(--rw-primary)] bg-[var(--rw-primary-soft)]' : 'border-[var(--rw-border)] bg-[var(--rw-card)] hover:bg-[var(--rw-bg)]'
              }`}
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
          style={{ background: 'linear-gradient(90deg, var(--rw-primary), color-mix(in srgb, var(--rw-primary) 70%, #22d3ee))' }}
        >
          <Search className="w-4 h-4" aria-hidden="true" />
          {loading ? 'Finding train + bus routes…' : 'Find train + bus routes'}
        </button>

        <p className="text-[13px] text-[var(--rw-muted)] flex items-start gap-1.5">
          <Info className="w-4 h-4 mt-px shrink-0 text-[var(--rw-primary)]" aria-hidden="true" />
          <span>
            <strong className="text-[var(--rw-text)]">Important:</strong> the train and the bus are separate tickets. If the train runs late the bus will not wait,
            so pick a journey with enough time to change.
          </span>
        </p>
      </form>

      {/* Loading */}
      {loading && (
        <div className="space-y-4" aria-live="polite">
          <div className="space-y-2">
            <p className="text-[14px] text-[var(--rw-muted)] text-center">Looking for towns where a train and a bus meet…</p>
            <div className="m-track max-w-md mx-auto" aria-hidden="true">
              <div className="m-track-runner">
                <span className="m-track-train">
                  <Bus className="w-3.5 h-3.5" />
                </span>
              </div>
            </div>
          </div>
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="m-rise m-shimmer rounded-[18px] border border-[var(--rw-border)] bg-[var(--rw-card)] p-5 space-y-4"
              style={{ '--i': i } as React.CSSProperties}
            >
              <div className="rw-skeleton h-4 w-32" />
              <div className="rw-skeleton h-6 w-3/4" />
              <div className="rw-skeleton h-10 w-full" />
            </div>
          ))}
        </div>
      )}

      {/* Results */}
      {result && !loading && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[18px] font-bold text-[var(--rw-text)]">
              {result.journeys.length > 0 ? `${result.journeys.length} train + bus journeys` : 'No train + bus journeys found'}
            </h2>
            {result.journeys.length > 0 && (
              <div className="flex gap-2 overflow-x-auto no-scrollbar" role="group" aria-label="Show">
                {FILTERS.filter((f) => f.key === 'ALL' || counts[f.key] > 0).map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    aria-pressed={filter === f.key}
                    onClick={() => {
                      haptic('select');
                      setFilter(f.key);
                      setVisible(8);
                    }}
                    className={`m-press shrink-0 h-9 px-3.5 rounded-full border text-[13px] font-semibold transition ${
                      filter === f.key
                        ? 'border-[var(--rw-primary)] bg-[var(--rw-primary-soft)] text-[var(--rw-primary)]'
                        : 'border-[var(--rw-border)] bg-[var(--rw-card)] text-[var(--rw-text)] hover:border-[var(--rw-primary)]'
                    }`}
                  >
                    {f.label} ({counts[f.key]})
                  </button>
                ))}
              </div>
            )}
          </div>

          {result.journeys.length === 0 && (
            <div className="rounded-[18px] border border-[var(--rw-border)] bg-[var(--rw-card)] p-5 text-[15px] text-[var(--rw-muted)] space-y-2">
              {!result.bus_data_available ? (
                <p>Bus timetables aren't available right now. Please try again later.</p>
              ) : (
                <>
                  <p>
                    We couldn't find a train and government bus that connect on this day. Government bus timetables we have cover about 20 states, and
                    some places have few buses listed.
                  </p>
                  <p>Try another date, a bigger nearby town, or the normal train search.</p>
                </>
              )}
            </div>
          )}

          <div className="space-y-4">
            {shown.slice(0, visible).map((j, i) => (
              <JourneyCard key={`${filter}-${j.id}`} j={j} index={i % 8} fmt={fmt} />
            ))}
          </div>
          {shown.length > visible && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => {
                  haptic('tap');
                  setVisible((v) => v + 8);
                }}
                className="m-press h-11 px-6 rounded-full border border-[var(--rw-primary)] text-[var(--rw-primary)] text-[14px] font-semibold hover:bg-[var(--rw-primary-soft)]"
              >
                Show more journeys ({shown.length - visible} more)
              </button>
            </div>
          )}

          {result.source && (
            <p className="text-[12px] text-[var(--rw-muted)] flex items-start gap-1.5 pt-1">
              <Clock className="w-3.5 h-3.5 mt-px shrink-0" aria-hidden="true" />
              <span>
                Bus times come from timetables that state transport corporations publish, collected by the open{' '}
                <a href={result.source.url} target="_blank" rel="noopener noreferrer" className="text-[var(--rw-primary)] hover:underline">
                  India_GTFS
                </a>{' '}
                project{updated ? ` (updated ${updated})` : ''}. They are not live and some are estimates, so check with the operator before you travel.
                Private buses are not included: use the redBus link on each bus to see them.
              </span>
            </p>
          )}
        </div>
      )}
    </div>
  );
};

export default TrainBusView;
