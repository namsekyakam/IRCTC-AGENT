import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, ArrowRight, Bus, Check, ChevronDown, Moon, RefreshCw, Search, Siren, Sun, Sunrise, TrainFront, X, ArrowLeftRight } from 'lucide-react';
import { CoverageNote, IncompleteNotice } from './SearchNotes';
import type { StationItem, TrainBusJourney, TrainBusMode, TrainBusResponse } from '../../types';
import { haptic } from '../../utils/haptics';
import { localIsoDate } from '../../utils/time';
import { useOnChange, usePageState } from '../../utils/navigation';
import { StationInput } from '../StationInput';
import { CalendarPopover } from '../ui/CalendarPopover';
import { MixedResultCard } from './MixedResultCard';
import type { ResultCardHandlers } from './ResultCard';
import { LowestFareBanner, lowestJourney, showLowestCard } from './LowestFare';
import { formatDayMonth, formatLongDate, parseIso, prettyStation, shortDate, timeAgo, toIso, weekday, CHANCE_NOTE } from './resultUtils';

/**
 * Results for train + bus and "Reach anyhow" searches, laid out like the train results
 * page: search summary on the navy band, date strip, quick filters, route-type tabs,
 * sort, cards, show more.
 */

type View = 'BEST' | 'CONFIRMED' | 'ONE' | 'MULTI';
type SortKey = 'SCORE' | 'DEPARTURE' | 'ARRIVAL' | 'DURATION' | 'CHANGES' | 'FARE';
type Starts = 'ALL' | 'TRAIN' | 'BUS';
type Departure = 'ALL' | 'MORNING' | 'AFTERNOON' | 'NIGHT';

const PAGE = 10;
const STALE_AFTER_MIN = 10;

type Handlers = Pick<ResultCardHandlers, 'onOpenSchedule' | 'onOpenCoachLayout' | 'onOpenFareBreakdown' | 'onOpenWatchdog'>;

interface Props extends Handlers {
  mode: TrainBusMode;
  fromStation: StationItem | null;
  toStation: StationItem | null;
  journeyDate: string; // YYYY-MM-DD
  result: TrainBusResponse | null;
  isSearching: boolean;
  searchError: string | null;
  onSearch: (from: StationItem, to: StationItem, date: string) => void;
}

const chip = (on: boolean) =>
  `m-press shrink-0 inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border text-[13px] transition ${
    on
      ? 'border-[var(--rw-primary)] bg-[var(--rw-primary-soft)] text-[var(--rw-primary)] font-semibold'
      : 'border-[var(--rw-border)] bg-[var(--rw-card)] text-[var(--rw-text)] hover:border-[var(--rw-primary)]'
  }`;
const Divider = () => <span className="shrink-0 w-px h-6 bg-[var(--rw-border)]" aria-hidden="true" />;

export const MixedResultsWorkspace: React.FC<Props> = ({
  mode,
  fromStation,
  toStation,
  journeyDate,
  result,
  isSearching,
  searchError,
  onSearch,
  ...handlers
}) => {
  const emergency = mode === 'emergency';
  const [view, setView] = usePageState<View>('view', 'BEST');
  const [sortBy, setSortBy] = usePageState<SortKey>('sort', emergency ? 'ARRIVAL' : 'SCORE');
  const [starts, setStarts] = usePageState<Starts>('starts', 'ALL');
  const [departure, setDeparture] = usePageState<Departure>('departure', 'ALL');
  const [maxLegs, setMaxLegs] = usePageState('maxLegs', 5);
  const [trainsOnly, setTrainsOnly] = usePageState('trainsOnly', false);
  const [expandedId, setExpandedId] = usePageState<string | null>('expanded', null);
  const [visible, setVisible] = usePageState('visible', PAGE);
  const [now, setNow] = useState(() => Date.now());

  // Modify search
  const [editOpen, setEditOpen] = useState(false);
  const [from, setFrom] = useState<StationItem | null>(fromStation);
  const [to, setTo] = useState<StationItem | null>(toStation);
  const [date, setDate] = useState(journeyDate);
  const [calOpen, setCalOpen] = useState(false);
  useEffect(() => {
    setFrom(fromStation);
    setTo(toStation);
    setDate(journeyDate);
  }, [fromStation, toStation, journeyDate]);

  useOnChange(() => {
    setExpandedId(null);
    setVisible(PAGE);
  }, [result]);
  useOnChange(() => setVisible(PAGE), [view, sortBy, starts, departure, maxLegs, trainsOnly]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  const journeys = useMemo(() => result?.journeys || [], [result]);

  const filtered = useMemo(
    () =>
      journeys.filter((j) => {
        if (starts !== 'ALL' && j.modes[0] !== (starts === 'TRAIN' ? 'train' : 'bus')) return false;
        if (j.leg_count > maxLegs) return false;
        if (trainsOnly && j.has_bus) return false;
        if (departure !== 'ALL') {
          const h = parseInt(j.dep.slice(11, 13), 10);
          if (departure === 'MORNING' && (h < 4 || h >= 12)) return false;
          if (departure === 'AFTERNOON' && (h < 12 || h >= 17)) return false;
          if (departure === 'NIGHT' && h < 17 && h >= 4) return false;
        }
        return true;
      }),
    [journeys, starts, departure, maxLegs, trainsOnly]
  );

  const lowest = useMemo(() => lowestJourney(filtered), [filtered]);
  const [jump, setJump] = useState(0);
  const showLowest = () => {
    if (showLowestCard()) return;
    setView('CONFIRMED');
    setSortBy('FARE');
    setJump((n) => n + 1);
  };
  useEffect(() => {
    if (jump) showLowestCard();
  }, [jump]);

  const counts = useMemo(
    () => ({
      BEST: filtered.length,
      CONFIRMED: filtered.filter((j) => j.all_trains_confirmed).length,
      ONE: filtered.filter((j) => j.change_count <= 1).length,
      MULTI: filtered.filter((j) => j.change_count >= 2).length,
    }),
    [filtered]
  );

  const shown = useMemo(() => {
    const list = filtered.filter((j) =>
      view === 'CONFIRMED' ? j.all_trains_confirmed : view === 'ONE' ? j.change_count <= 1 : view === 'MULTI' ? j.change_count >= 2 : true
    );
    const by: Record<SortKey, (a: TrainBusJourney, b: TrainBusJourney) => number> = {
      SCORE: (a, b) => a.rank - b.rank,
      DEPARTURE: (a, b) => a.dep.localeCompare(b.dep),
      ARRIVAL: (a, b) => a.arr.localeCompare(b.arr) || a.rank - b.rank,
      DURATION: (a, b) => a.total_minutes - b.total_minutes,
      CHANGES: (a, b) => a.change_count - b.change_count || a.rank - b.rank,
      FARE: (a, b) => (a.train_fare || 1e9) - (b.train_fare || 1e9),
    };
    return [...list].sort(by[sortBy]);
  }, [filtered, view, sortBy]);

  const activeFilters = (starts !== 'ALL' ? 1 : 0) + (departure !== 'ALL' ? 1 : 0) + (maxLegs < 5 ? 1 : 0) + (trainsOnly ? 1 : 0);
  const resetFilters = () => {
    setStarts('ALL');
    setDeparture('ALL');
    setMaxLegs(5);
    setTrainsOnly(false);
    setView('BEST');
  };

  const routeLine = `${prettyStation(fromStation?.name) || fromStation?.code || ''} → ${prettyStation(toStation?.name) || toStation?.code || ''}`;
  const fetchedMs = result?.fetched_at ? Date.parse(result.fetched_at) : NaN;
  const isStale = !Number.isNaN(fetchedMs) && now - fetchedMs > STALE_AFTER_MIN * 60000;
  const freshness = timeAgo(result?.fetched_at, now);

  // Date strip: five days from the selected one (emergency: today and the next few days).
  const dates = useMemo(() => {
    const sel = parseIso(journeyDate) || new Date();
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const start = new Date(sel);
    start.setDate(start.getDate() - 2);
    if (start < today) start.setTime(today.getTime());
    return Array.from({ length: 5 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return toIso(d);
    });
  }, [journeyDate]);

  const segBtn = (id: View, label: string) => (
    <button
      key={id}
      type="button"
      aria-pressed={view === id}
      onClick={() => {
        if (view !== id) haptic('select');
        setView(id);
      }}
      className={`m-press shrink-0 h-10 px-4 sm:px-5 rounded-full border text-[14px] transition-colors inline-flex items-center gap-1.5 ${
        id === 'CONFIRMED'
          ? view === id
            ? 'bg-[var(--rw-green)] border-[var(--rw-green)] text-white font-semibold'
            : 'bg-[var(--rw-green-soft)] border-[var(--rw-green-border)] text-[var(--rw-green)] font-semibold hover:border-[var(--rw-green)]'
          : view === id
          ? 'bg-[var(--rw-primary)] border-[var(--rw-primary)] text-white font-semibold'
          : 'bg-[var(--rw-card)] border-[var(--rw-border)] text-[var(--rw-text)] hover:border-[var(--rw-primary)]'
      }`}
    >
      {id === 'CONFIRMED' && <Check className="w-4 h-4" aria-hidden="true" />}
      {label} · {isSearching ? '…' : counts[id]}
    </button>
  );

  const summaryField = (label: string, children: React.ReactNode, className = '') => (
    <div className={`min-w-0 ${className}`}>
      <span className="block text-[13px] text-[var(--rw-muted)] mb-0.5">{label}</span>
      <span className="block text-[15px] sm:text-[16px] font-medium text-[var(--rw-text)] truncate">{children}</span>
    </div>
  );
  const station = (s: StationItem | null) => (
    <span className="flex items-center gap-2 min-w-0">
      <span className="truncate font-semibold" title={s?.name}>{prettyStation(s?.name) || 'Not set'}</span>
      {s?.code && <span className="shrink-0 text-[12px] font-medium px-2 py-0.5 rounded-full bg-[var(--rw-chip)] text-[var(--rw-muted)]">{s.code}</span>}
    </span>
  );

  const submitEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!from || !to || from.code === to.code) {
      haptic('warning');
      return;
    }
    setEditOpen(false);
    onSearch(from, to, date);
  };

  const modeName = emergency ? 'Reach anyhow' : 'Train + Bus';
  const ModeIcon = emergency ? Siren : Bus;

  return (
    <>
      <div className="no-print" style={{ background: emergency ? 'linear-gradient(180deg, #4a0d16 0%, #7a1626 100%)' : 'linear-gradient(180deg, #0e1e54 0%, #1a2d6b 100%)' }}>
        <div className="max-w-[1180px] mx-auto px-4 sm:px-6 pt-4 pb-5 sm:pt-5 sm:pb-6">
          <p className="mb-2.5 inline-flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wider text-white/90">
            <ModeIcon className="w-4 h-4" aria-hidden="true" /> {modeName}
            {emergency && <span className="font-medium normal-case tracking-normal text-white/75">· confirmed train seats only</span>}
          </p>
          <section aria-label="Your search" className="z-30 rounded-[18px] border border-white/20 bg-[var(--rw-card)] shadow-[0_8px_24px_rgba(5,12,40,0.25)] px-4 sm:px-6 py-3 sm:py-4">
            {editOpen ? (
              <form onSubmit={submitEdit} className="space-y-4" aria-label="Modify search">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-[17px] font-bold text-[var(--rw-text)]">Modify search</h2>
                  <button
                    type="button"
                    onClick={() => setEditOpen(false)}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full text-[14px] text-[var(--rw-muted)] hover:text-[var(--rw-text)] hover:bg-[var(--rw-bg)]"
                  >
                    <X className="w-4 h-4" aria-hidden="true" /> Cancel
                  </button>
                </div>
                <div className="grid sm:grid-cols-[1fr_auto_1fr_200px] gap-3 items-end">
                  <StationInput label="From" value={from} onChange={setFrom} />
                  <button
                    type="button"
                    aria-label="Swap from and to"
                    onClick={() => {
                      setFrom(to);
                      setTo(from);
                    }}
                    className="m-press w-10 h-10 mb-1 mx-auto rounded-full border border-[var(--rw-border)] bg-[var(--rw-bg)] flex items-center justify-center"
                  >
                    <ArrowLeftRight className="w-4 h-4 text-[var(--rw-muted)]" aria-hidden="true" />
                  </button>
                  <StationInput label="To" value={to} onChange={setTo} />
                  <div className="relative">
                    <span className="block text-[12px] font-bold uppercase text-[var(--rw-muted)] mb-1.5">Date</span>
                    <button
                      type="button"
                      onClick={() => setCalOpen((o) => !o)}
                      aria-haspopup="dialog"
                      aria-expanded={calOpen}
                      className="w-full h-[52px] px-3.5 rounded-xl border border-[var(--rw-border)] bg-[var(--rw-card)] text-left text-[15px] font-semibold"
                    >
                      {formatLongDate(date)}
                    </button>
                    {calOpen && <CalendarPopover value={date} onSelect={setDate} onClose={() => setCalOpen(false)} align="right" />}
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isSearching}
                    className="w-full sm:w-auto h-12 px-8 rounded-full text-white text-[16px] font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60 shadow-md"
                    style={{ background: 'linear-gradient(90deg, var(--rw-primary), color-mix(in srgb, var(--rw-primary) 70%, #22d3ee))' }}
                  >
                    <Search className="w-4 h-4" aria-hidden="true" /> {emergency ? 'Find a way now' : 'Search train + bus'}
                  </button>
                </div>
              </form>
            ) : (
              <>
                <button type="button" onClick={() => setEditOpen(true)} aria-label="Edit search" className="w-full text-left flex items-center justify-between gap-3 md:hidden">
                  <div className="min-w-0">
                    <p className="text-[15px] font-semibold text-[var(--rw-text)] truncate">
                      {fromStation?.code} <ArrowRight className="inline w-3.5 h-3.5 mx-0.5 text-[var(--rw-primary)]" aria-label="to" /> {toStation?.code}
                      <span className="font-normal text-[var(--rw-muted)]"> · {routeLine}</span>
                    </p>
                    <p className="text-[13px] text-[var(--rw-muted)] truncate">
                      {shortDate(journeyDate) || formatLongDate(journeyDate)} · {modeName} · up to 5 legs
                    </p>
                  </div>
                  <span className="rw-btn-secondary shrink-0 w-10 h-10 rounded-xl inline-flex items-center justify-center">
                    <ChevronDown className="w-5 h-5" aria-hidden="true" />
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditOpen(true)}
                  title="Click to edit your search"
                  className="w-full text-left hidden md:flex md:flex-wrap lg:flex-nowrap items-center gap-x-6 gap-y-3 rounded-xl hover:bg-[var(--rw-bg)] -mx-2 px-2 py-1 transition-colors"
                >
                  <div className="flex items-center gap-4 min-w-0 flex-[3_1_440px]">
                    {summaryField('From', station(fromStation), 'flex-1')}
                    <ArrowRight className="w-5 h-5 shrink-0 mt-4 text-[var(--rw-primary)]" aria-hidden="true" />
                    {summaryField('To', station(toStation), 'flex-1')}
                  </div>
                  <div className="hidden lg:block w-px self-stretch bg-[var(--rw-border)]" />
                  {summaryField('Travel date', shortDate(journeyDate) || formatLongDate(journeyDate), 'flex-[1_1_120px]')}
                  <div className="hidden lg:block w-px self-stretch bg-[var(--rw-border)]" />
                  {summaryField('Search', emergency ? 'Confirmed seats' : 'Up to 5 legs', 'flex-[1_1_170px]')}
                  <span
                    className="shrink-0 h-11 px-6 rounded-full text-white text-[14px] font-bold uppercase tracking-wide ml-auto inline-flex items-center gap-1.5 shadow-md"
                    style={{ background: 'linear-gradient(90deg, var(--rw-primary), color-mix(in srgb, var(--rw-primary) 70%, #22d3ee))' }}
                  >
                    Modify search
                    <ChevronDown className="w-5 h-5" aria-hidden="true" />
                  </span>
                </button>
              </>
            )}
          </section>
        </div>
      </div>

      <div className="max-w-[1180px] mx-auto px-4 sm:px-6 pb-10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mt-7 sm:mt-8 mb-4">
          <div>
            <h1 className="text-[26px] sm:text-[30px] font-bold tracking-tight text-[var(--rw-text)] leading-tight">
              {emergency ? 'Fastest ways to get there' : 'Choose your journey'}
            </h1>
            <p className="text-[14px] text-[var(--rw-muted)] mt-1" aria-live="polite">
              {isSearching
                ? `Searching ${routeLine}…`
                : searchError
                ? `Couldn't load options for ${routeLine}`
                : `${journeys.length} ${journeys.length === 1 ? 'option' : 'options'} for ${routeLine}`}
            </p>
          </div>
          {!isSearching && freshness && (
            <div
              className={`self-start sm:self-auto inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[12px] ${
                isStale ? 'bg-[var(--rw-amber-soft)] text-[var(--rw-amber)]' : 'bg-[var(--rw-green-soft)] text-[var(--rw-green)]'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${isStale ? 'bg-[var(--rw-amber)]' : 'bg-[var(--rw-green)]'}`} aria-hidden="true" />
              <span>{isStale ? `Train seats checked ${freshness}, may have changed` : `Train seats checked ${freshness}`}</span>
              {isStale && fromStation && toStation && (
                <button type="button" onClick={() => onSearch(fromStation, toStation, journeyDate)} className="inline-flex items-center gap-1 font-semibold underline underline-offset-2">
                  <RefreshCw className="w-3 h-3" aria-hidden="true" /> Refresh
                </button>
              )}
            </div>
          )}
        </div>

        {emergency && (
          <div className="mb-4 rounded-[18px] border border-[var(--rw-red)]/30 bg-[var(--rw-red-soft)] px-4 sm:px-5 py-3 text-[14px] text-[var(--rw-text)] flex gap-2.5">
            <Siren className="w-5 h-5 shrink-0 mt-0.5 text-[var(--rw-red)]" aria-hidden="true" />
            <p>
              <strong>Only trains with a confirmed seat right now are used.</strong> Government buses fill the gaps: their seats can't be checked live, so each
              bus shows backup buses that still make your connection. Book the trains first, as seats can sell out.
            </p>
          </div>
        )}

        {/* Date strip */}
        {fromStation && toStation && (
          <div className="rounded-[18px] border border-[var(--rw-border)] bg-[var(--rw-card)] p-2.5 sm:p-3">
            <div role="radiogroup" aria-label="Journey date" className="flex gap-2 sm:gap-2.5 overflow-x-auto no-scrollbar">
              {dates.map((iso) => {
                const isSel = iso === journeyDate;
                return (
                  <button
                    key={iso}
                    type="button"
                    role="radio"
                    aria-checked={isSel}
                    disabled={isSearching && !isSel}
                    onClick={() => {
                      if (isSel) return;
                      haptic('select');
                      onSearch(fromStation, toStation, iso);
                    }}
                    className={`flex-1 min-w-[120px] text-left rounded-xl border px-3.5 py-2.5 transition-colors ${
                      isSel ? 'border-[var(--rw-primary)] border-2 bg-[var(--rw-primary-soft)]' : 'border-[var(--rw-border)] hover:border-[var(--rw-primary)] disabled:opacity-60'
                    }`}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className={`text-[12px] ${isSel ? 'text-[var(--rw-primary)]' : 'text-[var(--rw-muted)]'}`}>
                        {iso === localIsoDate() ? 'Today' : weekday(iso)}
                      </span>
                      <span className={`text-[12px] ${isSel ? 'text-[var(--rw-primary)] font-semibold' : 'text-[var(--rw-muted)]'}`}>{isSel ? 'Selected' : 'View'}</span>
                    </span>
                    <span className={`block text-[17px] font-semibold ${isSel ? 'text-[var(--rw-primary)]' : 'text-[var(--rw-text)]'}`}>{formatDayMonth(iso)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Quick filters */}
        <div className="mt-5 mb-3 flex items-center gap-2 overflow-x-auto no-scrollbar rounded-2xl border border-[var(--rw-border)] bg-[var(--rw-card)] px-3 py-2.5" role="group" aria-label="Quick filters">
          <span className="shrink-0 text-[13px] font-semibold text-[var(--rw-muted)] pl-1">Starts with</span>
          <button type="button" aria-pressed={starts === 'TRAIN'} onClick={() => setStarts(starts === 'TRAIN' ? 'ALL' : 'TRAIN')} className={chip(starts === 'TRAIN')}>
            <TrainFront className="w-4 h-4" aria-hidden="true" /> Train
          </button>
          <button type="button" aria-pressed={starts === 'BUS'} onClick={() => setStarts(starts === 'BUS' ? 'ALL' : 'BUS')} className={chip(starts === 'BUS')}>
            <Bus className="w-4 h-4" aria-hidden="true" /> Bus
          </button>
          <Divider />
          {(
            [
              ['MORNING', 'Morning', Sunrise, 'Leaves 4 AM – 12 PM'],
              ['AFTERNOON', 'Afternoon', Sun, 'Leaves 12 PM – 5 PM'],
              ['NIGHT', 'Night', Moon, 'Leaves 5 PM – 4 AM'],
            ] as const
          ).map(([id, label, Icon, title]) => (
            <button key={id} type="button" title={title} aria-pressed={departure === id} onClick={() => setDeparture(departure === id ? 'ALL' : id)} className={chip(departure === id)}>
              <Icon className="w-4 h-4" aria-hidden="true" /> {label}
            </button>
          ))}
          <Divider />
          <span className="shrink-0 text-[13px] font-semibold text-[var(--rw-muted)]">Max legs</span>
          {[2, 3, 4, 5].map((n) => (
            <button key={n} type="button" aria-pressed={maxLegs === n} onClick={() => setMaxLegs(n)} className={chip(maxLegs === n)}>
              {n}
            </button>
          ))}
          {emergency && (
            <>
              <Divider />
              <button type="button" aria-pressed={trainsOnly} onClick={() => setTrainsOnly(!trainsOnly)} className={chip(trainsOnly)}>
                {trainsOnly && <Check className="w-3.5 h-3.5" aria-hidden="true" />} Trains only
              </button>
            </>
          )}
          {activeFilters > 0 && (
            <>
              <Divider />
              <button type="button" onClick={resetFilters} className="shrink-0 h-9 px-2 text-[13px] font-semibold text-[var(--rw-primary)] hover:underline">
                Clear all
              </button>
            </>
          )}
        </div>

        {/* Route type and sort */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
          <div className="flex gap-2 overflow-x-auto no-scrollbar" role="group" aria-label="Route type">
            {segBtn('BEST', 'Best options')}
            {segBtn('CONFIRMED', emergency ? 'All trains confirmed' : 'Confirmed trains')}
            {segBtn('ONE', '1 change')}
            {segBtn('MULTI', '2+ changes')}
          </div>
          <label className="flex items-center gap-2 h-10 pl-3.5 pr-2 rounded-xl border border-[var(--rw-border)] bg-[var(--rw-card)] min-w-0">
            <span className="text-[13px] text-[var(--rw-muted)] shrink-0">Sort by</span>
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value as SortKey)} className="flex-1 min-w-0 bg-transparent text-[14px] font-medium text-[var(--rw-text)] focus:outline-none">
              <option value="SCORE">Recommended</option>
              <option value="ARRIVAL">Earliest arrival</option>
              <option value="DEPARTURE">Earliest departure</option>
              <option value="DURATION">Shortest journey</option>
              <option value="CHANGES">Fewest changes</option>
              <option value="FARE">Lowest train fare</option>
            </select>
          </label>
        </div>

        {!isSearching && !searchError && (
          <IncompleteNotice checked={result?.checked} onRetry={fromStation && toStation ? () => onSearch(fromStation, toStation, journeyDate) : undefined} />
        )}
        {!isSearching && !searchError && <LowestFareBanner lowest={lowest} onShow={showLowest} />}
        <div className="space-y-4" aria-busy={isSearching}>
          {isSearching ? (
            <>
              <div className="rounded-[18px] border border-[var(--rw-border)] bg-[var(--rw-card)] px-4 sm:px-5 py-3.5 space-y-2.5">
                <p className="text-[13px] font-medium text-[var(--rw-text)]" role="status">
                  {emergency ? 'Checking confirmed train seats and buses on every way there…' : 'Finding towns where trains and buses meet, and checking live train seats…'}
                </p>
                <div className="m-track" aria-hidden="true">
                  <div className="m-track-runner">
                    <span className="m-track-train">{emergency ? <Siren className="w-3.5 h-3.5" /> : <Bus className="w-3.5 h-3.5" />}</span>
                  </div>
                </div>
              </div>
              {[0, 1, 2].map((i) => (
                <div key={i} style={{ '--i': i } as React.CSSProperties} className="m-rise m-shimmer rounded-[18px] border border-[var(--rw-border)] bg-[var(--rw-card)] p-5 space-y-4">
                  <div className="h-5 w-64 max-w-full rounded bg-[var(--rw-chip)]" />
                  <div className="h-14 rounded-xl bg-[var(--rw-chip)]" />
                </div>
              ))}
            </>
          ) : searchError ? (
            <div className="rounded-[18px] border border-[var(--rw-border)] bg-[var(--rw-card)] p-8 text-center">
              <AlertCircle className="w-7 h-7 mx-auto text-[var(--rw-red)]" aria-hidden="true" />
              <h2 className="mt-2 text-[17px] font-semibold text-[var(--rw-text)]">We couldn't load journeys</h2>
              <p className="mt-1 text-[14px] text-[var(--rw-muted)]">{searchError}</p>
              {fromStation && toStation && (
                <button type="button" onClick={() => onSearch(fromStation, toStation, journeyDate)} className="mt-4 rw-btn-primary">
                  Try again
                </button>
              )}
            </div>
          ) : shown.length === 0 ? (
            <div className="rounded-[18px] border border-[var(--rw-border)] bg-[var(--rw-card)] p-8 text-center">
              <h2 className="text-[17px] font-semibold text-[var(--rw-text)]">
                {journeys.length === 0 ? (emergency ? 'No confirmed way found for this day' : 'No train + bus journeys found') : 'No options match your filters'}
              </h2>
              <p className="mt-1 text-[14px] text-[var(--rw-muted)] max-w-xl mx-auto">
                {journeys.length === 0
                  ? emergency
                    ? 'No train with a confirmed seat right now connects with a government bus we know of. Try the next day above, a bigger nearby town, or Tatkal on IRCTC.'
                    : 'Try another date above, a bigger nearby town, or the normal train search. We have government bus timetables for about 20 states.'
                  : 'Try fewer filters or a different route type.'}
              </p>
              {journeys.length > 0 && (
                <button type="button" onClick={resetFilters} className="mt-4 rw-btn-secondary h-10 px-5 rounded-xl text-[14px] font-semibold">
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <>
              {shown.slice(0, visible).map((j, idx) => (
                <div key={`${view}-${sortBy}-${j.id}`} className="m-rise" style={{ '--i': Math.min(idx % 10, 8) } as React.CSSProperties}>
                  <MixedResultCard
                    journey={j}
                    mode={mode}
                    lowest={j.id === lowest?.id}
                    expanded={expandedId === j.id}
                    onToggleDetails={() => setExpandedId((cur) => (cur === j.id ? null : j.id))}
                    {...handlers}
                  />
                </div>
              ))}
              {visible < shown.length && (
                <div className="flex flex-col items-center gap-1.5 pt-2">
                  <button type="button" onClick={() => setVisible((v) => v + 10)} className="rw-btn-secondary h-10 px-6 rounded-xl text-[14px] font-semibold">
                    Show more options
                  </button>
                  <span className="text-[12px] text-[var(--rw-muted)]">
                    Showing {Math.min(visible, shown.length)} of {shown.length}
                  </span>
                </div>
              )}
              <CoverageNote kind="bus" checked={result?.checked} />
            </>
          )}
        </div>

        <footer className="mt-10 pt-4 border-t border-[var(--rw-border)] text-[12px] text-[var(--rw-muted)] space-y-1">
          <p>Train seats and fares come from live railway data and can change. Always confirm on the official IRCTC site before booking. {CHANCE_NOTE}</p>
          <p>
            Bus times come from timetables that state transport corporations publish, collected by the open{' '}
            <a href={result?.source?.url || 'https://github.com/reclaimchennai/India_GTFS'} target="_blank" rel="noopener noreferrer" className="text-[var(--rw-primary)] hover:underline">
              India_GTFS
            </a>{' '}
            project{result?.source?.updated ? ` (updated ${formatLongDate(result.source.updated.slice(0, 10))})` : ''}. Bus seats are not live and some times are
            estimates. Private buses are not included: use the redBus link on each bus.
          </p>
        </footer>
      </div>
    </>
  );
};
