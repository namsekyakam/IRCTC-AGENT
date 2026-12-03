import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  X,
  Search,
  AlertCircle,
  CheckCircle2,
  Train,
  ArrowRight,
  Clock,
  Shuffle,
  IndianRupee,
  Info,
} from 'lucide-react';
import { getVacancyFinder, searchTrains, searchStations } from '../services/api';
import type { TrainSearchResult } from '../services/api';
import type { VacancyFinderResponse, StationItem } from '../types';

interface VacancyFinderModalProps {
  onClose: () => void;
}

function useDebounce<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

function StationAutocomplete({
  label,
  value,
  onSelect,
}: {
  label: string;
  value: string;
  onSelect: (code: string) => void;
}) {
  const [query, setQuery] = useState(value);
  const [results, setResults] = useState<StationItem[]>([]);
  const [open, setOpen] = useState(false);
  const debQ = useDebounce(query, 250);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (debQ.length < 2) { setResults([]); return; }
    let cancelled = false;
    searchStations(debQ).then(r => { if (!cancelled) setResults(r); });
    return () => { cancelled = true; };
  }, [debQ]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  return (
    <div ref={ref} className="relative flex-1">
      <label className="field-label">{label}</label>
      <input
        type="text"
        className="field font-mono text-sm"
        placeholder="e.g. NDLS"
        value={query}
        onChange={e => { setQuery(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
      />
      {open && results.length > 0 && (
        <div
          className="absolute z-20 left-0 right-0 top-full mt-1 rounded-lg border shadow-lg overflow-y-auto max-h-48"
          style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--warm-border)' }}
        >
          {results.slice(0, 8).map(s => (
            <button
              key={s.code}
              type="button"
              className="w-full text-left px-3 py-2 text-xs font-mono hover:bg-black/5 dark:hover:bg-white/5 flex items-center gap-2"
              onClick={() => { onSelect(s.code); setQuery(s.code); setOpen(false); }}
            >
              <span className="font-bold" style={{ color: 'var(--ink)' }}>{s.code}</span>
              <span style={{ color: 'var(--muted)' }}>{s.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export const VacancyFinderModal: React.FC<VacancyFinderModalProps> = ({ onClose }) => {
  const [trainQuery, setTrainQuery] = useState('');
  const [trainNo, setTrainNo] = useState('');
  const [trainSuggestions, setTrainSuggestions] = useState<TrainSearchResult[]>([]);
  const [showTrainDropdown, setShowTrainDropdown] = useState(false);
  const [fromStation, setFromStation] = useState('');
  const [toStation, setToStation] = useState('');
  const [date, setDate] = useState(() => {
    const d = new Date();
    return d.toISOString().slice(0, 10);
  });
  const [quota, setQuota] = useState('GN');
  const [result, setResult] = useState<VacancyFinderResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const trainRef = useRef<HTMLDivElement>(null);
  const debTrainQ = useDebounce(trainQuery, 300);

  useEffect(() => {
    if (debTrainQ.length < 2) { setTrainSuggestions([]); return; }
    let cancelled = false;
    searchTrains(debTrainQ).then(r => { if (!cancelled) setTrainSuggestions(r); });
    return () => { cancelled = true; };
  }, [debTrainQ]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (trainRef.current && !trainRef.current.contains(e.target as Node)) setShowTrainDropdown(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleSearch = useCallback(async () => {
    if (!trainNo || !fromStation || !toStation) {
      setError('Please fill in train number, origin and destination.');
      return;
    }
    setError(null);
    setIsLoading(true);
    setResult(null);
    try {
      const formatted = date.split('-').reverse().join('-');
      const res = await getVacancyFinder(trainNo, fromStation, toStation, formatted, quota);
      setResult(res);
    } catch (e: any) {
      setError(e.message || 'Could not fetch vacancy data');
    } finally {
      setIsLoading(false);
    }
  }, [trainNo, fromStation, toStation, date, quota]);

  const statusColor = (entry: { is_available: boolean; is_rac: boolean; is_waitlist: boolean; is_regret: boolean }) => {
    if (entry.is_available) return { bg: 'color-mix(in srgb, var(--success) 12%, transparent)', fg: 'var(--success)' };
    if (entry.is_rac) return { bg: 'color-mix(in srgb, var(--signal) 12%, transparent)', fg: 'var(--signal)' };
    if (entry.is_waitlist) return { bg: 'color-mix(in srgb, #ef4444 12%, transparent)', fg: '#ef4444' };
    return { bg: 'color-mix(in srgb, var(--muted) 12%, transparent)', fg: 'var(--muted)' };
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-zinc-950/60 backdrop-blur-xs">
      <div
        className="rounded-2xl max-w-lg w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-slide-up border"
        style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--warm-border)' }}
      >
        {/* Header */}
        <div
          className="px-5 py-4 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--warm-border)', backgroundColor: 'var(--surface-bg)' }}
        >
          <div className="flex items-center gap-2.5">
            <span
              className="w-8 h-8 rounded-lg flex items-center justify-center"
              style={{ backgroundColor: 'color-mix(in srgb, var(--accent) 12%, transparent)', color: 'var(--accent)' }}
            >
              <Search className="w-4 h-4" />
            </span>
            <h2 className="text-base font-bold" style={{ color: 'var(--ink)' }}>Vacancy Finder</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border transition hover:opacity-80"
            style={{ borderColor: 'var(--warm-border)', color: 'var(--muted)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Train Number Input */}
          <div ref={trainRef} className="relative">
            <label className="field-label">Train Number</label>
            <div className="relative">
              <Train className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: 'var(--muted)' }} />
              <input
                type="text"
                className="field pl-9 font-mono text-sm"
                placeholder="Search train name or number..."
                value={trainQuery}
                onChange={e => {
                  setTrainQuery(e.target.value);
                  setShowTrainDropdown(true);
                  if (/^\d+$/.test(e.target.value.trim())) setTrainNo(e.target.value.trim());
                }}
                onFocus={() => setShowTrainDropdown(true)}
                onKeyDown={e => e.key === 'Enter' && handleSearch()}
              />
            </div>
            {showTrainDropdown && trainSuggestions.length > 0 && (
              <div
                className="absolute z-20 left-0 right-0 top-full mt-1 rounded-lg border shadow-lg overflow-y-auto max-h-48"
                style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--warm-border)' }}
              >
                {trainSuggestions.slice(0, 8).map(t => (
                  <button
                    key={t.train_number}
                    type="button"
                    className="w-full text-left px-3 py-2 text-xs font-mono hover:bg-black/5 dark:hover:bg-white/5 flex items-center gap-2"
                    onClick={() => {
                      setTrainNo(t.train_number);
                      setTrainQuery(`${t.train_number} — ${t.train_name}`);
                      setShowTrainDropdown(false);
                    }}
                  >
                    <span className="font-bold" style={{ color: 'var(--ink)' }}>{t.train_number}</span>
                    <span style={{ color: 'var(--muted)' }}>{t.train_name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Station Inputs */}
          <div className="flex gap-3">
            <StationAutocomplete label="From Station" value={fromStation} onSelect={setFromStation} />
            <StationAutocomplete label="To Station" value={toStation} onSelect={setToStation} />
          </div>

          {/* Date & Quota */}
          <div className="flex gap-3">
            <div className="flex-1">
              <label className="field-label">Journey Date</label>
              <input
                type="date"
                className="field font-mono text-sm"
                value={date}
                onChange={e => setDate(e.target.value)}
              />
            </div>
            <div className="w-28">
              <label className="field-label">Quota</label>
              <select
                className="field font-mono text-sm"
                value={quota}
                onChange={e => setQuota(e.target.value)}
              >
                <option value="GN">General</option>
                <option value="TQ">Tatkal</option>
                <option value="PT">Premium Tatkal</option>
                <option value="SS">Senior Citizen</option>
                <option value="LD">Ladies</option>
                <option value="HP">Handicapped</option>
              </select>
            </div>
          </div>

          {/* Search Button */}
          <button
            type="button"
            onClick={handleSearch}
            disabled={isLoading}
            className="w-full py-2.5 rounded-xl text-white font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60 transition"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            <Search className="w-4 h-4" />
            {isLoading ? 'Searching...' : 'Find Vacancies'}
          </button>

          {/* Error */}
          {error && (
            <div
              className="flex items-center gap-2 text-sm rounded-lg px-3 py-2 border"
              style={{ backgroundColor: 'color-mix(in srgb, #ef4444 8%, transparent)', borderColor: 'color-mix(in srgb, #ef4444 25%, transparent)', color: '#ef4444' }}
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          {/* Results */}
          {result && (
            <div className="space-y-4 pt-1">
              {/* Train Header */}
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" style={{ color: 'var(--success)' }} />
                <span className="font-mono font-bold text-sm" style={{ color: 'var(--ink)' }}>
                  {result.train_number}
                </span>
                {result.train_name && (
                  <span className="font-semibold text-sm" style={{ color: 'var(--ink)' }}>
                    {result.train_name}
                  </span>
                )}
              </div>

              {/* Journey Info */}
              <div
                className="flex items-center gap-3 text-xs font-mono p-3 rounded-lg border"
                style={{ borderColor: 'var(--warm-border)', backgroundColor: 'var(--surface-bg)' }}
              >
                <span style={{ color: 'var(--ink)' }} className="font-bold">{result.from_station}</span>
                <ArrowRight className="w-3 h-3" style={{ color: 'var(--muted)' }} />
                <span style={{ color: 'var(--ink)' }} className="font-bold">{result.to_station}</span>
                {result.departure_time && (
                  <>
                    <span style={{ color: 'var(--muted)' }}>&bull;</span>
                    <span style={{ color: 'var(--muted)' }}>
                      <Clock className="w-3 h-3 inline mr-1" />
                      {result.departure_time} → {result.arrival_time}
                    </span>
                  </>
                )}
                {result.duration && (
                  <>
                    <span style={{ color: 'var(--muted)' }}>&bull;</span>
                    <span style={{ color: 'var(--muted)' }}>{result.duration}</span>
                  </>
                )}
              </div>

              {/* Availability Grid */}
              {Object.keys(result.availability).length > 0 && (
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--muted)' }}>
                    Seat Availability
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    {Object.entries(result.availability).map(([cls, info]) => {
                      const sc = statusColor(info);
                      const fare = result.fares_by_class[cls];
                      return (
                        <div
                          key={cls}
                          className="p-3 rounded-lg border flex flex-col gap-1"
                          style={{ borderColor: 'var(--warm-border)', backgroundColor: 'var(--surface-bg)' }}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-mono font-bold text-sm" style={{ color: 'var(--ink)' }}>{cls}</span>
                            <span
                              className="text-[10px] font-bold px-2 py-0.5 rounded-md"
                              style={{ backgroundColor: sc.bg, color: sc.fg }}
                            >
                              {info.raw_status}
                            </span>
                          </div>
                          {fare != null && fare > 0 && (
                            <span className="text-xs font-mono flex items-center gap-0.5" style={{ color: 'var(--muted)' }}>
                              <IndianRupee className="w-3 h-3" />{fare.toLocaleString('en-IN')}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Seat Hops */}
              {result.seat_hops.length > 0 && (
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider mb-2 flex items-center gap-1.5" style={{ color: 'var(--muted)' }}>
                    <Shuffle className="w-3.5 h-3.5" />
                    Seat Hop Suggestions
                  </h3>
                  <div className="space-y-2">
                    {result.seat_hops.map((hop, i) => (
                      <div
                        key={i}
                        className="p-3 rounded-lg border text-xs font-mono"
                        style={{ borderColor: 'var(--warm-border)', backgroundColor: 'var(--surface-bg)' }}
                      >
                        <div className="flex items-center gap-2 mb-1.5">
                          <span className="font-bold" style={{ color: 'var(--ink)' }}>via {hop.hub_name}</span>
                          <span
                            className="text-[10px] font-bold px-1.5 py-0.5 rounded"
                            style={{ backgroundColor: 'color-mix(in srgb, var(--accent) 12%, transparent)', color: 'var(--accent)' }}
                          >
                            {hop.class}
                          </span>
                        </div>
                        <div className="flex items-center gap-2" style={{ color: 'var(--muted)' }}>
                          <span>{hop.leg1.from} → {hop.leg1.to}: <span style={{ color: 'var(--ink)' }}>{hop.leg1.status}</span></span>
                          <span>+</span>
                          <span>{hop.leg2.from} → {hop.leg2.to}: <span style={{ color: 'var(--ink)' }}>{hop.leg2.status}</span></span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Charting Status */}
              {result.charting_status && (
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider mb-2 flex items-center gap-1.5" style={{ color: 'var(--muted)' }}>
                    <Clock className="w-3.5 h-3.5" />
                    Charting Status
                  </h3>
                  <div
                    className="p-3 rounded-lg border space-y-2"
                    style={{ borderColor: 'var(--warm-border)', backgroundColor: 'var(--surface-bg)' }}
                  >
                    <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
                      <span
                        className="px-2 py-0.5 rounded-md font-bold text-[10px]"
                        style={{
                          backgroundColor: result.charting_status.is_second_chart_prepared
                            ? 'color-mix(in srgb, #ef4444 12%, transparent)'
                            : result.charting_status.is_first_chart_prepared
                              ? 'color-mix(in srgb, var(--signal) 12%, transparent)'
                              : 'color-mix(in srgb, var(--success) 12%, transparent)',
                          color: result.charting_status.is_second_chart_prepared
                            ? '#ef4444'
                            : result.charting_status.is_first_chart_prepared
                              ? 'var(--signal)'
                              : 'var(--success)',
                        }}
                      >
                        {result.charting_status.status_label}
                      </span>
                      {result.charting_status.is_current_booking_open && (
                        <span
                          className="px-2 py-0.5 rounded-md font-bold text-[10px]"
                          style={{ backgroundColor: 'color-mix(in srgb, var(--success) 12%, transparent)', color: 'var(--success)' }}
                        >
                          Current Booking Open
                        </span>
                      )}
                    </div>
                    {result.charting_status.guidance_tip && (
                      <p className="text-xs flex items-start gap-1.5" style={{ color: 'var(--muted)' }}>
                        <Info className="w-3 h-3 shrink-0 mt-0.5" />
                        {result.charting_status.guidance_tip}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {!result.found && (
                <div
                  className="p-3 rounded-lg border text-xs text-center"
                  style={{ borderColor: 'var(--warm-border)', color: 'var(--muted)' }}
                >
                  No vacancy data found for this train and route combination.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
