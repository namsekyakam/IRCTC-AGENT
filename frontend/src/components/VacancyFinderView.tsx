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
  Palette,
} from 'lucide-react';
import { StationInput } from './StationInput';
import { getVacancyFinder } from '../services/api';
import { useTheme, ACCENT_PRESETS } from '../context/ThemeContext';
import type { StationItem, VacancyFinderResponse } from '../types';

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
  const iso = d.toISOString().slice(0, 10);
  const label = offsetDays === -1 ? 'Yesterday' : offsetDays === 0 ? 'Today' : 'Tomorrow';
  const sub = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  return { label, sub, iso };
}

export const VacancyFinderView: React.FC = () => {
  const { accentColor, setAccentColor } = useTheme();
  const [trainNo, setTrainNo] = useState('');
  const [fromStation, setFromStation] = useState<StationItem | null>(null);
  const [toStation, setToStation] = useState<StationItem | null>(null);
  const [journeyDate, setJourneyDate] = useState<string>(dateLabel(0).iso);
  const [showAccentPicker, setShowAccentPicker] = useState(false);

  const [recent, setRecent] = useState<RecentSearch[]>([]);
  const [result, setResult] = useState<VacancyFinderResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setRecent(loadRecentSearches());
  }, []);

  const runSearch = async (tNo?: string, from?: StationItem | null, to?: StationItem | null, date?: string) => {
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
    setIsLoading(true);
    setResult(null);
    try {
      const res = await getVacancyFinder(useTrainNo.trim(), useFrom.code, useTo.code, useDate, 'GN');
      setResult(res);
      const updated = saveRecentSearch({ trainNo: useTrainNo.trim(), from: useFrom, to: useTo, date: useDate, savedAt: Date.now() });
      setRecent(updated);
    } catch (e) {
      setError('Could not fetch live data right now. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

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
        <span className="inline-block text-[11px] font-mono font-bold uppercase tracking-wider text-blue-700 bg-blue-50 border border-blue-200 rounded-full px-3 py-1">
          Smart Seat-Hop Finder
        </span>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-zinc-900">
          Find Seat-Hopping Routes &amp; Live Availability
        </h1>
        <p className="text-sm text-zinc-500 max-w-2xl mx-auto">
          Waiting list ticket not confirming? Check live seat status for your train and discover
          same-train seat-hop options across intermediate stations.
        </p>
      </div>

      {/* Accent Color Picker */}
      <div className="flex justify-center">
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowAccentPicker(v => !v)}
            className="flex items-center gap-2 text-xs font-mono font-medium text-zinc-600 border border-zinc-200 rounded-full px-3 py-1.5 bg-white hover:bg-zinc-50 transition"
          >
            <Palette className="w-3.5 h-3.5" style={{ color: accentColor }} />
            Accent Colour
          </button>
          {showAccentPicker && (
            <div className="absolute z-20 mt-2 left-1/2 -translate-x-1/2 bg-white border border-zinc-200 rounded-xl shadow-lg p-2.5 flex gap-2">
              {ACCENT_PRESETS.map(p => (
                <button
                  key={p.id}
                  type="button"
                  title={p.label}
                  onClick={() => {
                    setAccentColor(p.id);
                    setShowAccentPicker(false);
                  }}
                  className="w-6 h-6 rounded-full border-2 transition"
                  style={{
                    backgroundColor: p.value,
                    borderColor: accentColor === p.value ? '#18181b' : 'transparent',
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Search Card */}
      <div className="bg-white border border-zinc-200 rounded-2xl shadow-sm p-4 sm:p-6 space-y-5">
        {/* Train Number */}
        <div>
          <label className="text-xs font-mono font-bold uppercase text-zinc-500 flex items-center gap-1.5 mb-1.5">
            <Train className="w-3.5 h-3.5" />
            Train Number
          </label>
          <input
            type="text"
            inputMode="numeric"
            value={trainNo}
            onChange={e => setTrainNo(e.target.value)}
            placeholder="e.g. 12951"
            className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 bg-zinc-50 text-zinc-900 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-offset-0"
            style={{ ['--tw-ring-color' as any]: accentColor }}
          />
          <div className="flex flex-wrap gap-2 mt-2">
            <span className="text-[11px] text-zinc-400 font-mono self-center">Popular:</span>
            {POPULAR_TRAINS.map(t => (
              <button
                key={t.no}
                type="button"
                onClick={() => setTrainNo(t.no)}
                className="text-[11px] font-mono px-2.5 py-1 rounded-full border border-zinc-200 text-zinc-600 hover:bg-zinc-100 transition"
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Journey Date */}
        <div>
          <label className="text-xs font-mono font-bold uppercase text-zinc-500 flex items-center gap-1.5 mb-1.5">
            <Calendar className="w-3.5 h-3.5" />
            Journey Date
          </label>
          <div className="grid grid-cols-4 gap-2">
            {quickDates.map(qd => (
              <button
                key={qd.iso}
                type="button"
                onClick={() => setJourneyDate(qd.iso)}
                className={`rounded-xl border px-2 py-2.5 text-center transition ${
                  journeyDate === qd.iso ? 'border-2 bg-blue-50' : 'border-zinc-200 bg-white hover:bg-zinc-50'
                }`}
                style={journeyDate === qd.iso ? { borderColor: accentColor } : {}}
              >
                <div className="text-[11px] text-zinc-500 font-mono">{qd.label}</div>
                <div className="text-sm font-bold text-zinc-900 font-mono">{qd.sub}</div>
              </button>
            ))}
            <input
              type="date"
              value={journeyDate}
              onChange={e => setJourneyDate(e.target.value)}
              className="rounded-xl border border-zinc-200 bg-white px-2 py-2.5 text-xs font-mono text-zinc-700 focus:outline-none"
            />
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
            className="hidden sm:flex items-center justify-center w-9 h-9 rounded-full border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 transition mb-1.5 self-center"
          >
            <Shuffle className="w-4 h-4 text-zinc-500" />
          </button>
          <div className="flex items-start gap-2">
            <Flag className="w-4 h-4 text-emerald-600 mt-7 shrink-0" />
            <div className="flex-1">
              <StationInput label="Destination Station" value={toStation} onChange={setToStation} />
            </div>
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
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
          {isLoading ? 'Searching...' : 'Find Seat-Hop Options'}
        </button>

        {/* Recent Searches */}
        {recent.length > 0 && (
          <div className="pt-2 border-t border-zinc-100">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-mono text-zinc-400 flex items-center gap-1.5">
                <History className="w-3.5 h-3.5" />
                Recent Searches (Auto-cleaned in 48h)
              </span>
              <button type="button" onClick={clearRecent} className="text-[11px] font-mono text-blue-600 hover:underline">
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
                  className="text-[11px] font-mono px-2.5 py-1.5 rounded-full border border-zinc-200 text-zinc-600 hover:bg-zinc-100 transition flex items-center gap-1"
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
          <div className="rounded-2xl overflow-hidden border border-zinc-200 shadow-sm">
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
              <div className="px-5 py-5 text-sm text-zinc-500 bg-white">
                This train wasn't found running between these two stations on the selected date. Double-check the
                train number and stations.
              </div>
            ) : (
              <div className="bg-white px-5 py-5 space-y-4">
                <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-zinc-500">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {result.departure_time} → {result.arrival_time} ({result.duration})
                  </span>
                </div>

                <div>
                  <div className="text-[11px] font-mono font-bold uppercase text-zinc-400 mb-2">Live Class-Wise Status</div>
                  <div className="flex flex-wrap gap-2">
                    {availabilityEntries.length === 0 && (
                      <span className="text-xs text-zinc-400">No availability data returned.</span>
                    )}
                    {availabilityEntries.map(([cls, info]) => (
                      <span
                        key={cls}
                        className={`text-xs font-mono font-bold px-2.5 py-1 rounded-lg border ${
                          info.is_available
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : info.is_rac
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : info.is_regret
                            ? 'bg-red-50 text-red-700 border-red-200'
                            : 'bg-zinc-50 text-zinc-600 border-zinc-200'
                        }`}
                      >
                        {cls}: {info.raw_status}
                      </span>
                    ))}
                  </div>
                </div>

                {result.charting_status && (
                  <div className="bg-zinc-50 border border-zinc-200 rounded-xl px-4 py-3 text-xs text-zinc-600 space-y-1">
                    <div className="font-mono font-bold text-zinc-700">{result.charting_status.guidance_tip}</div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-zinc-400 font-mono">
                      <span>1st Chart: {result.charting_status.first_chart_time}</span>
                      <span>Final Chart: {result.charting_status.second_chart_time}</span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Smart Multi-Segment Seat Hopping Path */}
          {result.seat_hops.length > 0 && (
            <div className="border-2 border-dashed border-emerald-300 bg-emerald-50/40 rounded-2xl p-5 space-y-4">
              <div className="flex items-center gap-2 font-bold text-emerald-800">
                <Sparkles className="w-5 h-5" />
                Smart Multi-Segment Seat Hopping Path
              </div>
              {result.seat_hops.map((hop, i) => (
                <div key={i} className="bg-white border border-zinc-200 rounded-xl p-4 grid sm:grid-cols-[1fr_auto_1fr] gap-3 items-center">
                  <div>
                    <div className="text-[10px] font-mono font-bold uppercase text-zinc-400 flex items-center gap-1 mb-1">
                      <MapPin className="w-3 h-3 text-red-500" /> First Leg (Boarding)
                    </div>
                    <div className="font-bold text-sm text-zinc-900">{hop.class} — Live: {hop.leg1.status}</div>
                    <div className="text-xs text-zinc-500">{hop.leg1.from} → {hop.leg1.to}</div>
                  </div>
                  <div className="flex items-center justify-center w-9 h-9 rounded-full bg-zinc-100 border border-zinc-200 mx-auto">
                    <Shuffle className="w-4 h-4 text-zinc-500" />
                  </div>
                  <div>
                    <div className="text-[10px] font-mono font-bold uppercase text-zinc-400 flex items-center gap-1 mb-1">
                      <Flag className="w-3 h-3 text-emerald-600" /> Second Leg (Destination)
                    </div>
                    <div className="font-bold text-sm text-zinc-900">{hop.class} — Live: {hop.leg2.status}</div>
                    <div className="text-xs text-zinc-500">{hop.leg2.from} → {hop.leg2.to}</div>
                  </div>
                </div>
              ))}
              <p className="text-[11px] italic text-zinc-500">
                * Based on live class-wise availability for the same train via {result.seat_hops[0].hub_name} ({result.seat_hops[0].hub_code}).
                Book both legs under Current Booking on IRCTC, or board with official TTE permission.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Why feature cards */}
      <div>
        <h2 className="text-center text-lg font-extrabold text-zinc-900 mb-1">Why Use the Seat-Hop Finder</h2>
        <p className="text-center text-xs text-zinc-500 mb-4">Live Indian Railways availability, right at your fingertips.</p>
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="bg-white border border-zinc-200 rounded-xl p-4">
            <div className="w-9 h-9 rounded-lg bg-blue-50 flex items-center justify-center mb-3">
              <Wifi className="w-4.5 h-4.5 text-blue-600" />
            </div>
            <div className="font-bold text-sm text-zinc-900 mb-1">Live Seat Availability</div>
            <p className="text-xs text-zinc-500">Real-time class-wise seat status fetched directly for the exact train you search.</p>
          </div>
          <div className="bg-white border border-zinc-200 rounded-xl p-4">
            <div className="w-9 h-9 rounded-lg bg-orange-50 flex items-center justify-center mb-3">
              <Puzzle className="w-4.5 h-4.5 text-orange-600" />
            </div>
            <div className="font-bold text-sm text-zinc-900 mb-1">Seat Hopping Engine</div>
            <p className="text-xs text-zinc-500">Finds intermediate stations where splitting your booking on the same train unlocks confirmed seats.</p>
          </div>
          <div className="bg-white border border-zinc-200 rounded-xl p-4">
            <div className="w-9 h-9 rounded-lg bg-emerald-50 flex items-center justify-center mb-3">
              <Ticket className="w-4.5 h-4.5 text-emerald-600" />
            </div>
            <div className="font-bold text-sm text-zinc-900 mb-1">Chart Timing Guidance</div>
            <p className="text-xs text-zinc-500">Know exactly when the 1st and final charts are prepared so you know when to check Current Booking.</p>
          </div>
        </div>
      </div>
    </div>
  );
};
