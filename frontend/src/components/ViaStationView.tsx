import React, { useEffect, useState } from 'react';
import { AlertCircle, ArrowLeftRight, Check, Info, MapPin, Search, TrainFront, Waypoints } from 'lucide-react';
import { SearchFieldsGrid } from './HeroSection';
import { ResultsWorkspace } from './results/ResultsWorkspace';
import type { ResultCardHandlers } from './results/ResultCard';
import { prettyStation } from './results/resultUtils';
import { searchViaStation } from '../services/api';
import type { RouteItinerary, StationItem } from '../types';
import { localIsoDate, localIsoDateOffset } from '../utils/time';
import { haptic } from '../utils/haptics';
import { isWholeCity, loadResult, savedResult } from '../utils/navigation';
import type { Entry, Trip } from '../utils/navigation';

/**
 * Via station: the traveller picks the station where they want to change, and only journeys
 * through it are shown, on the same results page as the train search.
 */

interface Props extends Pick<ResultCardHandlers, 'onOpenSchedule' | 'onOpenCoachLayout' | 'onOpenFareBreakdown'> {
  initialFrom?: StationItem | null;
  initialTo?: StationItem | null;
  initialDate?: string;
  initialQuota?: string;
  initialClass?: string;
  onOpenWatchdog: (...args: [...Required<Parameters<ResultCardHandlers['onOpenWatchdog']>>, string]) => void;
  onShare: (itinerary: RouteItinerary, trip: { from: string; to: string; date: string }) => void;
  onSearchAnyStation: (from: StationItem, to: StationItem, date: string, quota: string, travelClass: string) => void;
  /** The step in the browser's history this screen is for: its trip, if a search was made. */
  entry: Entry;
  /** Opens the results of a new search as the next step. */
  onSearch: (trip: Trip) => void;
}

type ViaResponse = Awaited<ReturnType<typeof searchViaStation>>;

/** What the form holds. */
interface FormValues {
  from: StationItem | null;
  via: StationItem | null;
  to: StationItem | null;
  date: string;
  quota: string;
  travelClass: string;
}

const NO_ROUTES: RouteItinerary[] = [];

const POINTS: [React.ElementType, string, string][] = [
  [MapPin, 'Your station, not ours', 'Every option goes through the station you pick'],
  [Check, 'Confirmed seats first', 'Options with seats on both trains are on top'],
  [TrainFront, 'Live seats and fares', 'Same live data as the train search'],
];

export const ViaStationView: React.FC<Props> = ({
  initialFrom = null,
  initialTo = null,
  initialDate,
  initialQuota = 'GN',
  initialClass = 'ALL',
  onSearchAnyStation,
  onOpenWatchdog,
  onShare,
  entry,
  onSearch,
  ...handlers
}) => {
  const searched = entry.trip;
  const [form, setForm] = useState<FormValues>(() => {
    const filled = searched || entry.draft;
    if (filled) return { ...filled, via: filled.via || null };
    return {
      from: initialFrom,
      via: null,
      to: initialTo,
      date: initialDate && initialDate >= localIsoDate() ? initialDate : localIsoDateOffset(1),
      quota: initialQuota,
      travelClass: initialClass,
    };
  });
  const [result, setResult] = useState<ViaResponse | null>(() => (searched ? savedResult<ViaResponse>(entry.key) : null));
  const [loading, setLoading] = useState(!!searched && !result);
  const [formError, setFormError] = useState<string | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);

  const set = (change: Partial<FormValues>) => {
    setFormError(null);
    setForm((f) => ({ ...f, ...change }));
  };

  const run = (trip: FormValues) => {
    const { from, via, to, date, quota, travelClass } = trip;
    const problem =
      !from || !to
        ? 'Pick where you are starting from and where you want to go.'
        : !via
        ? 'Pick the station you want to travel through.'
        : from.code === to.code
        ? 'Starting point and destination are the same.'
        : via.code === from.code || via.code === to.code
        ? 'The via station must be different from where you start and finish.'
        : null;
    if (problem || !from || !via || !to) {
      setFormError(problem);
      haptic('warning');
      return;
    }
    haptic('tap');
    onSearch({ from, via, to, date, quota, travelClass });
  };

  // This screen is one search: load its results, unless they are still here from before.
  useEffect(() => {
    if (!searched?.via || result) return;
    const { from, via, to, date, quota, travelClass } = searched;
    let gone = false;
    loadResult(entry.key, () => searchViaStation(from.code, via.code, to.code, date, quota, travelClass !== 'ALL' ? travelClass : undefined, isWholeCity(via)))
      .then((res) => {
        if (gone) return;
        setResult(res);
        haptic(res.routes?.length ? 'success' : 'warning');
      })
      .catch((e) => {
        if (gone) return;
        setSearchError(e instanceof Error && e.message ? e.message : 'Could not search right now. Please try again.');
        haptic('error');
      })
      .finally(() => !gone && setLoading(false));
    return () => {
      gone = true;
    };
    // A new search is a new screen, so this runs once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const searchForm = (label: string) => (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        run(form);
      }}
      className="space-y-4"
      aria-label={label}
    >
      <SearchFieldsGrid
        fromStation={form.from}
        toStation={form.to}
        setFromStation={(from) => set({ from })}
        setToStation={(to) => set({ to })}
        handleSwap={() => set({ from: form.to, to: form.from })}
        viaStation={form.via}
        setViaStation={(via) => set({ via })}
        journeyDate={form.date}
        setJourneyDate={(date) => set({ date })}
        quota={form.quota}
        setQuota={(quota) => set({ quota })}
        travelClass={form.travelClass}
        setTravelClass={(travelClass) => set({ travelClass })}
      />
      {formError && (
        <div role="alert" className="flex items-center gap-2 text-[14px] text-[var(--rw-red)] bg-[var(--rw-red-soft)] border border-[var(--rw-red)]/30 rounded-lg px-3 py-2">
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          {formError}
        </div>
      )}
      <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            haptic('select');
            set({ from: form.to, to: form.from });
          }}
          className="rw-btn-ghost self-center"
        >
          <ArrowLeftRight className="w-4 h-4" aria-hidden="true" /> Swap From and To
        </button>
        <button
          type="submit"
          disabled={loading}
          className="m-press m-shine w-full sm:w-auto h-12 px-8 rounded-full text-white text-[16px] font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60 shadow-md"
          style={{ background: 'linear-gradient(90deg, var(--rw-primary), color-mix(in srgb, var(--rw-primary) 70%, #22d3ee))' }}
        >
          <Search className="w-4 h-4" aria-hidden="true" />
          {loading ? 'Searching…' : 'Find trains via this station'}
        </button>
      </div>
    </form>
  );

  if (searched?.via) {
    const { from, via, to, date, quota, travelClass } = searched;
    return (
      <ResultsWorkspace
        fromStation={from}
        toStation={to}
        viaStation={via}
        viaWholeCity={isWholeCity(via)}
        viaChecked={result?.checked || null}
        journeyDate={date}
        searchClass={travelClass}
        quota={quota}
        routes={result?.routes || NO_ROUTES}
        isSearching={loading}
        searchStatusText={`Checking live seats on trains to ${prettyStation(via.name)} and onwards…`}
        fetchedAt={result?.fetched_at || null}
        searchError={searchError}
        editOpen={editOpen}
        onEditSearch={() => {
          setForm({ ...searched, via });
          setFormError(null);
          setEditOpen((o) => !o);
        }}
        editPanel={searchForm('Modify search')}
        onSelectDate={(d) => run({ ...searched, via, date: d })}
        onRefresh={() => run({ ...searched, via })}
        onSearchAnyStation={() => onSearchAnyStation(from, to, date, quota, travelClass)}
        {...handlers}
        onOpenWatchdog={(no, name, a, b, cls, legDate) => onOpenWatchdog(no, name, a, b, cls, legDate || date, quota)}
        onOpenExportShare={(itin) => onShare(itin, { from: from.name, to: to.name, date })}
      />
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-3.5 sm:px-6 py-6 space-y-6">
      <div className="text-center space-y-2">
        <span className="inline-flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wider rounded-full px-3 py-1 border text-[var(--rw-primary)] bg-[var(--rw-primary-soft)] border-[var(--rw-line)]">
          <Waypoints className="w-3.5 h-3.5" aria-hidden="true" /> Via station
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--rw-text)]">Choose where you change trains</h1>
        <p className="text-[15px] text-[var(--rw-muted)] max-w-2xl mx-auto">
          Want your second train from a particular station? Pick it here and we only show journeys through that station, with confirmed seats first.
        </p>
      </div>

      <div className="bg-[var(--rw-card)] border border-[var(--rw-border)] rounded-2xl shadow-sm p-4 sm:p-6 space-y-5">
        {searchForm('Find trains via a station')}
        <p className="text-[13px] text-[var(--rw-muted)] flex items-start gap-1.5">
          <Info className="w-4 h-4 mt-px shrink-0 text-[var(--rw-primary)]" aria-hidden="true" />
          <span>
            <strong className="text-[var(--rw-text)]">Important:</strong> the two trains are two tickets. Book the second one as a connecting journey on IRCTC,
            linked to the first.
          </span>
        </p>
      </div>

      <div className="grid sm:grid-cols-3 gap-3">
        {POINTS.map(([Icon, title, text], i) => (
          <div key={title} className="m-rise rounded-xl border border-[var(--rw-border)] bg-[var(--rw-card)] p-4 flex gap-3" style={{ '--i': i } as React.CSSProperties}>
            <span className="w-9 h-9 shrink-0 rounded-lg flex items-center justify-center bg-[var(--rw-primary-soft)] text-[var(--rw-primary)]" aria-hidden="true">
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

export default ViaStationView;
