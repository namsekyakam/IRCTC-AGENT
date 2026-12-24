import React, { useEffect, useState } from 'react';
import {
  Search,
  Calendar,
  MapPin,
  Flag,
  Shuffle,
  Train,
  CheckCircle2,
  Clock,
  Sparkles,
  History,
  AlertCircle,
  Wifi,
  Puzzle,
  Ticket,
} from 'lucide-react';
import { StationInput } from './StationInput';
import { CalendarPopover } from './ui/CalendarPopover';
import { getVacancyFinder } from '../services/api';
import type { StationItem, VacancyFinderResponse } from '../types';
import { localIsoDate } from '../utils/time';
import { loadResult, savedResult } from '../utils/navigation';
import type { Entry, Trip } from '../utils/navigation';

const POPULAR_TRAINS = [
  { no: '12951', label: '12951 Mumbai Rajdhani' },
  { no: '12301', label: '12301 Howrah Rajdhani' },
  { no: '12002', label: '12002 Bhopal Shatabdi' },
  { no: '22439', label: '22439 Vande Bharat' },
];

interface RecentSearch {
  trainNo: string;
  from: StationItem;
  to: StationItem;
  date: string;
  savedAt: number;
}

const RECENT_KEY = 'irctc_vacancy_recent_searches';
const RECENT_TTL_MS = 48 * 60 * 60 * 1000;

function loadRecentSearches(): RecentSearch[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed: RecentSearch[] = JSON.parse(raw);
    const now = Date.now();
    const fresh = parsed.filter(r => now - r.savedAt < RECENT_TTL_MS);
    if (fresh.length !== parsed.length) {
      localStorage.setItem(RECENT_KEY, JSON.stringify(fresh));
    }
    return fresh;
  } catch {
    return [];
  }
}

function saveRecentSearch(entry: RecentSearch) {
  const existing = loadRecentSearches().filter(
    r => !(r.trainNo === entry.trainNo && r.from.code === entry.from.code && r.to.code === entry.to.code && r.date === entry.date)
  );
  const updated = [entry, ...existing].slice(0, 6);
  localStorage.setItem(RECENT_KEY, JSON.stringify(updated));
  return updated;
}

function dateLabel(offsetDays: number): { label: string; sub: string; iso: string } {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const iso = localIsoDate(d);
  const label = offsetDays === -1 ? 'Yesterday' : offsetDays === 0 ? 'Today' : 'Tomorrow';
  const sub = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  return { label, sub, iso };
}

interface VacancyFinderViewProps {
  /** The step in the browser's history this screen is for: its search, if one was made. */
  entry: Entry;
  /** Opens the results of a new search as the next step. */
  onSearch: (trip: Trip) => void;
}

export const VacancyFinderView: React.FC<VacancyFinderViewProps> = ({ entry, onSearch }) => {
  const trip = entry.trip;
  const filled = trip || entry.draft;
  const accentColor = 'var(--rw-primary)';
  const [trainNo, setTrainNo] = useState(filled?.trainNo || '');
  const [fromStation, setFromStation] = useState<StationItem | null>(filled?.from || null);
  const [toStation, setToStation] = useState<StationItem | null>(filled?.to || null);
  const [journeyDate, setJourneyDate] = useState<string>(filled?.date || dateLabel(0).iso);
  const [calendarOpen, setCalendarOpen] = useState(false);

  const [recent, setRecent] = useState<RecentSearch[]>([]);
  const [result, setResult] = useState<VacancyFinderResponse | null>(() => (trip ? savedResult<VacancyFinderResponse>(entry.key) : null));
  const [isLoading, setIsLoading] = useState(!!trip && !result);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setRecent(loadRecentSearches());
  }, []);

  const runSearch = (tNo?: string, from?: StationItem | null, to?: StationItem | null, date?: string) => {
    const useTrainNo = tNo ?? trainNo;
    const useFrom = from ?? fromStation;
    const useTo = to ?? toStation;
    const useDate = date ?? journeyDate;

    if (!useTrainNo.trim()) {
      setError('Enter a train number to search.');
      return;
    }
    if (!useFrom || !useTo) {
      setError('Select both boarding and destination stations.');
      return;
    }

    setError(null);
    onSearch({ from: useFrom, to: useTo, date: useDate, trainNo: useTrainNo.trim(), quota: 'GN', travelClass: 'ALL' });
  };

  // This screen is one search: load its results, unless they are still here from before.
  useEffect(() => {
    if (!trip?.trainNo || result) return;
    const { trainNo: no, from, to, date } = trip;
    let gone = false;
    loadResult(entry.key, () => getVacancyFinder(no, from.code, to.code, date, 'GN'))
      .then((res) => {
        if (gone) return;
        setResult(res);
        setRecent(saveRecentSearch({ trainNo: no, from, to, date, savedAt: Date.now() }));
      })
      .catch((e) => !gone && setError(e instanceof Error && e.message ? e.message : 'Could not fetch live data right now. Please try again.'))
      .finally(() => !gone && setIsLoading(false));
    return () => {
      gone = true;
    };
    // A new search is a new screen, so this runs once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const clearRecent = () => {
    localStorage.removeItem(RECENT_KEY);
    setRecent([]);
  };

  const quickDates = [dateLabel(-1), dateLabel(0), dateLabel(1)];

  const availabilityEntries = result?.availability ? Object.entries(result.availability) : [];

  return (
    <div className="max-w-5xl mx-auto px-3.5 sm:px-6 py-6 space-y-6">
      {/* Header */}
      <div className="text-center space-y-2">
        <span className="inline-block text-[11px] font-mono font-bold uppercase tracking-wider text-[var(--rw-primary)] bg-[var(--rw-primary-soft)] border border-[var(--rw-line)] rounded-full px-3 py-1">
          Seat-hop finder
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--rw-text)]">
          Get a confirmed seat on your train
        </h1>
        <p className="text-sm text-[var(--rw-muted)] max-w-2xl mx-auto">
          Waiting list ticket not confirming? Check live seat status for your train and discover
          same-train seat-hop options across intermediate stations.
        </p>
      </div>

      {/* Search Card */}
      <div className="bg-[var(--rw-card)] border border-[var(--rw-border)] rounded-2xl shadow-sm p-4 sm:p-6 space-y-5">
        {/* Train Number */}
        <div>
          <label className="text-xs font-mono font-bold uppercase text-[var(--rw-muted)] flex items-center gap-1.5 mb-1.5">
            <Train className="w-3.5 h-3.5" />
            Train Number
          </label>
          <input
            type="text"
            inputMode="numeric"
            value={trainNo}
            onChange={e => setTrainNo(e.target.value)}
            placeholder="e.g. 12951"
            className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--rw-border)] bg-[var(--rw-bg)] text-[var(--rw-text)] font-mono text-sm focus:outline-none focus:ring-2 focus:ring-offset-0"
            style={{ ['--tw-ring-color' as any]: accentColor }}
          />
          <div className="flex flex-wrap gap-2 mt-2">
            <span className="text-[11px] text-[var(--rw-muted)] font-mono self-center">Popular:</span>
            {POPULAR_TRAINS.map(t => (
              <button
                key={t.no}
                type="button"
                onClick={() => setTrainNo(t.no)}
                className="text-[11px] font-mono px-2.5 py-1 rounded-full border border-[var(--rw-border)] text-[var(--rw-muted)] hover:bg-[var(--rw-chip)] transition"
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Journey Date */}
        <div>
          <label className="text-xs font-mono font-bold uppercase text-[var(--rw-muted)] flex items-center gap-1.5 mb-1.5">
            <Calendar className="w-3.5 h-3.5" />
            Journey Date
          </label>
          <div className="relative grid grid-cols-4 gap-2">
            {quickDates.map(qd => (
              <button
                key={qd.iso}
                type="button"
                onClick={() => setJourneyDate(qd.iso)}
                className={`rounded-xl border px-2 py-2.5 text-center transition ${
                  journeyDate === qd.iso ? 'border-2 bg-[var(--rw-primary-soft)]' : 'border-[var(--rw-border)] bg-[var(--rw-card)] hover:bg-[var(--rw-bg)]'
                }`}
                style={journeyDate === qd.iso ? { borderColor: accentColor } : {}}
              >
                <div className="text-[11px] text-[var(--rw-muted)] font-mono">{qd.label}</div>
                <div className="text-sm font-bold text-[var(--rw-text)] font-mono">{qd.sub}</div>
              </button>
            ))}
            <button
              type="button"
              aria-haspopup="dialog"
              aria-expanded={calendarOpen}
              onClick={() => setCalendarOpen((o) => !o)}
              className={`rounded-xl border px-2 py-2.5 text-center transition ${
                !quickDates.some((qd) => qd.iso === journeyDate) ? 'border-2 bg-[var(--rw-primary-soft)]' : 'border-[var(--rw-border)] bg-[var(--rw-card)] hover:bg-[var(--rw-bg)]'
              }`}
              style={!quickDates.some((qd) => qd.iso === journeyDate) ? { borderColor: accentColor } : {}}
            >
              <div className="text-[11px] text-[var(--rw-muted)]">Other date</div>
              <div className="text-sm font-bold text-[var(--rw-text)]">
                {quickDates.some((qd) => qd.iso === journeyDate)
                  ? 'Calendar'
                  : new Date(journeyDate + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
              </div>
            </button>
            {calendarOpen && <CalendarPopover value={journeyDate} onSelect={setJourneyDate} onClose={() => setCalendarOpen(false)} align="left" />}
          </div>
        </div>

        {/* Stations */}
        <div className="grid sm:grid-cols-[1fr_auto_1fr] gap-2 items-end">
          <div className="flex items-start gap-2">
            <MapPin className="w-4 h-4 text-red-500 mt-7 shrink-0" />
            <div className="flex-1">
              <StationInput label="Boarding Station" value={fromStation} onChange={setFromStation} />
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              const f = fromStation;
              setFromStation(toStation);
              setToStation(f);
            }}
            className="hidden sm:flex items-center justify-center w-9 h-9 rounded-full border border-[var(--rw-border)] bg-[var(--rw-bg)] hover:bg-[var(--rw-chip)] transition mb-1.5 self-center"
          >
            <Shuffle className="w-4 h-4 text-[var(--rw-muted)]" />
          </button>
          <div className="flex items-start gap-2">
            <Flag className="w-4 h-4 text-[var(--rw-green)] mt-7 shrink-0" />
            <div className="flex-1">
              <StationInput label="Destination Station" value={toStation} onChange={setToStation} />
            </div>
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 text-sm text-[var(--rw-red)] bg-[var(--rw-red-soft)] border border-[var(--rw-red)]/30 rounded-lg px-3 py-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}

        <button
          type="button"
          onClick={() => runSearch()}
          disabled={isLoading}
          className="w-full flex items-center justify-center gap-2 text-white font-bold font-mono text-sm py-3.5 rounded-xl transition shadow-md disabled:opacity-60"
          style={{ backgroundColor: accentColor }}
        >
          <Search className="w-4 h-4" />
          {isLoading ? 'Checking live seats…' : 'Find seat-hop options'}
        </button>

        {/* Recent Searches */}
        {recent.length > 0 && (
          <div className="pt-2 border-t border-[var(--rw-border)]">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-mono text-[var(--rw-muted)] flex items-center gap-1.5">
                <History className="w-3.5 h-3.5" />
                Recent searches
              </span>
              <button type="button" onClick={clearRecent} className="text-[11px] font-mono text-[var(--rw-primary)] hover:underline">
                Clear
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {recent.map((r, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => {
                    setTrainNo(r.trainNo);
                    setFromStation(r.from);
                    setToStation(r.to);
                    setJourneyDate(r.date);
                    runSearch(r.trainNo, r.from, r.to, r.date);
                  }}
                  className="text-[11px] font-mono px-2.5 py-1.5 rounded-full border border-[var(--rw-border)] text-[var(--rw-muted)] hover:bg-[var(--rw-chip)] transition flex items-center gap-1"
                >
                  <span className="font-bold">{r.trainNo}</span>
                  {r.from.code} → {r.to.code}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Results */}
      {result && (
        <div className="space-y-5">
          {/* Train Header Card */}
          <div className="rounded-2xl overflow-hidden border border-[var(--rw-border)] shadow-sm">
            <div className="bg-blue-950 text-white px-5 py-4 flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-3">
                <span className="bg-orange-500 text-white font-mono font-bold text-sm px-3 py-1 rounded-lg">
                  {result.train_number}
                </span>
                <div>
                  <div className="font-bold text-sm sm:text-base">{result.train_name || 'Train not found on this route'}</div>
                  <div className="text-xs text-blue-200 flex items-center gap-1">
                    {result.from_station} <span>→</span> {result.to_station}
                  </div>
                </div>
              </div>
              {result.charting_status && (
                <span className="flex items-center gap-1.5 bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 text-[11px] font-mono font-bold px-3 py-1.5 rounded-full">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {result.charting_status.status_label}
                </span>
              )}
            </div>

            {!result.found ? (
              <div className="px-5 py-5 text-sm text-[var(--rw-muted)] bg-[var(--rw-card)]">
                This train wasn't found running between these two stations on the selected date. Double-check the
                train number and stations.
              </div>
            ) : (
              <div className="bg-[var(--rw-card)] px-5 py-5 space-y-4">
                <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-[var(--rw-muted)]">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {result.departure_time} → {result.arrival_time} ({result.duration})
                  </span>
                </div>

                <div>
                  <div className="text-[11px] font-mono font-bold uppercase text-[var(--rw-muted)] mb-2">Live Class-Wise Status</div>
                  <div className="flex flex-wrap gap-2">
                    {availabilityEntries.length === 0 && (
                      <span className="text-xs text-[var(--rw-muted)]">No availability data returned.</span>
                    )}
                    {availabilityEntries.map(([cls, info]) => (
                      <span
                        key={cls}
                        className={`text-xs font-mono font-bold px-2.5 py-1 rounded-lg border ${
                          info.is_available
                            ? 'bg-[var(--rw-green-soft)] text-[var(--rw-green)] border-[var(--rw-green-border)]'
                            : info.is_rac
                            ? 'bg-[var(--rw-amber-soft)] text-[var(--rw-amber)] border-[var(--rw-amber-border)]'
                            : info.is_regret
                            ? 'bg-[var(--rw-red-soft)] text-[var(--rw-red)] border-[var(--rw-red)]/30'
                            : 'bg-[var(--rw-bg)] text-[var(--rw-muted)] border-[var(--rw-border)]'
                        }`}
                      >
                        {cls}: {info.raw_status}
                      </span>
                    ))}
                  </div>
                </div>

                {result.charting_status && (
                  <div className="bg-[var(--rw-bg)] border border-[var(--rw-border)] rounded-xl px-4 py-3 text-xs text-[var(--rw-muted)] space-y-1">
                    <div className="font-mono font-bold text-[var(--rw-text)]">{result.charting_status.guidance_tip}</div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[var(--rw-muted)] font-mono">
                      <span>1st Chart: {result.charting_status.first_chart_time}</span>
                      <span>Final Chart: {result.charting_status.second_chart_time}</span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Smart Multi-Segment Seat Hopping Path */}
          {result.found && result.seat_hops.length === 0 && !!result.stops_checked && (
            <p className="text-xs text-[var(--rw-muted)]">
              No split into two tickets has seats right now. We checked {result.stops_checked} of this train's stops.
            </p>
          )}
          {result.seat_hops.length > 0 && (
            <div className="border-2 border-dashed border-[var(--rw-green-border)] bg-[var(--rw-green-soft)] rounded-2xl p-5 space-y-4">
              <div className="flex items-center gap-2 font-bold text-[var(--rw-green)]">
                <Sparkles className="w-5 h-5" />
                Smart Multi-Segment Seat Hopping Path
              </div>
              {result.seat_hops.map((hop, i) => (
                <div key={i} className="bg-[var(--rw-card)] border border-[var(--rw-border)] rounded-xl p-4 grid sm:grid-cols-[1fr_auto_1fr] gap-3 items-center">
                  <div>
                    <div className="text-[10px] font-mono font-bold uppercase text-[var(--rw-muted)] flex items-center gap-1 mb-1">
                      <MapPin className="w-3 h-3 text-red-500" /> First Leg (Boarding)
                    </div>
                    <div className="font-bold text-sm text-[var(--rw-text)]">{hop.leg1.class || hop.class} — Live: {hop.leg1.status}</div>
                    <div className="text-xs text-[var(--rw-muted)]">{hop.leg1.from} → {hop.leg1.to}</div>
                  </div>
                  <div className="flex items-center justify-center w-9 h-9 rounded-full bg-[var(--rw-chip)] border border-[var(--rw-border)] mx-auto" title={hop.confirmed ? 'Both parts confirmed' : 'At least one part is RAC'}>
                    <Shuffle className="w-4 h-4 text-[var(--rw-muted)]" />
                  </div>
                  <div>
                    <div className="text-[10px] font-mono font-bold uppercase text-[var(--rw-muted)] flex items-center gap-1 mb-1">
                      <Flag className="w-3 h-3 text-[var(--rw-green)]" /> Second Leg (Destination)
                    </div>
                    <div className="font-bold text-sm text-[var(--rw-text)]">{hop.leg2.class || hop.class} — Live: {hop.leg2.status}</div>
                    <div className="text-xs text-[var(--rw-muted)]">{hop.leg2.from} → {hop.leg2.to}</div>
                  </div>
                </div>
              ))}
              <p className="text-[11px] italic text-[var(--rw-muted)]">
                Each option is the same train booked as two tickets, one for each part, and you may need to change seats in between.
                {result.stops_checked ? ` We checked ${result.stops_checked} of this train's stops.` : ''} Confirm both parts on IRCTC before you pay for either.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Why feature cards */}
      <div>
        <h2 className="text-center text-lg font-bold tracking-tight text-[var(--rw-text)] mb-1">Why Use the Seat-Hop Finder</h2>
        <p className="text-center text-xs text-[var(--rw-muted)] mb-4">Live Indian Railways availability, right at your fingertips.</p>
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="bg-[var(--rw-card)] border border-[var(--rw-border)] rounded-xl p-4">
            <div className="w-9 h-9 rounded-lg bg-[var(--rw-primary-soft)] flex items-center justify-center mb-3">
              <Wifi className="w-4.5 h-4.5 text-[var(--rw-primary)]" />
            </div>
            <div className="font-bold text-sm text-[var(--rw-text)] mb-1">Live Seat Availability</div>
            <p className="text-xs text-[var(--rw-muted)]">Real-time class-wise seat status fetched directly for the exact train you search.</p>
          </div>
          <div className="bg-[var(--rw-card)] border border-[var(--rw-border)] rounded-xl p-4">
            <div className="w-9 h-9 rounded-lg bg-orange-50 flex items-center justify-center mb-3">
              <Puzzle className="w-4.5 h-4.5 text-orange-600" />
            </div>
            <div className="font-bold text-sm text-[var(--rw-text)] mb-1">Seat Hopping Engine</div>
            <p className="text-xs text-[var(--rw-muted)]">Finds intermediate stations where splitting your booking on the same train unlocks confirmed seats.</p>
          </div>
          <div className="bg-[var(--rw-card)] border border-[var(--rw-border)] rounded-xl p-4">
            <div className="w-9 h-9 rounded-lg bg-[var(--rw-green-soft)] flex items-center justify-center mb-3">
              <Ticket className="w-4.5 h-4.5 text-[var(--rw-green)]" />
            </div>
            <div className="font-bold text-sm text-[var(--rw-text)] mb-1">Chart Timing Guidance</div>
            <p className="text-xs text-[var(--rw-muted)]">Know exactly when the 1st and final charts are prepared so you know when to check Current Booking.</p>
          </div>
        </div>
      </div>
    </div>
  );
};
