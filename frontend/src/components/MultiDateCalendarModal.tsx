import React, { useState, useEffect, useRef } from 'react';
import { X, CalendarRange, Search, AlertCircle } from 'lucide-react';
import { getMultiDateAvailability, searchStations } from '../services/api';
import type { MultiDateResponse, MultiDateItem, StationItem } from '../types';

interface MultiDateCalendarModalProps {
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

function StationInput({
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

function cellColor(item: MultiDateItem): { bg: string; fg: string; ring?: string } {
  if (item.data_available === false) {
    return { bg: 'color-mix(in srgb, var(--muted) 8%, transparent)', fg: 'var(--muted)' };
  }
  if (item.confirmed_trains > 0) {
    return { bg: 'color-mix(in srgb, var(--success) 14%, transparent)', fg: 'var(--success)' };
  }
  if (item.rac_trains > 0) {
    return { bg: 'color-mix(in srgb, var(--signal) 14%, transparent)', fg: 'var(--signal)' };
  }
  if (item.total_direct_trains > 0) {
    return { bg: 'color-mix(in srgb, #ef4444 12%, transparent)', fg: '#ef4444' };
  }
  return { bg: 'color-mix(in srgb, var(--muted) 8%, transparent)', fg: 'var(--muted)' };
}

export const MultiDateCalendarModal: React.FC<MultiDateCalendarModalProps> = ({ onClose }) => {
  const [fromStation, setFromStation] = useState('');
  const [toStation, setToStation] = useState('');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [days, setDays] = useState(30);
  const [quota, setQuota] = useState('GN');
  const [result, setResult] = useState<MultiDateResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSearch = async () => {
    if (!fromStation || !toStation) {
      setError('Please select both origin and destination stations.');
      return;
    }
    setError(null);
    setIsLoading(true);
    setResult(null);
    try {
      const formatted = startDate.split('-').reverse().join('-');
      const res = await getMultiDateAvailability(fromStation, toStation, formatted, days, quota);
      setResult(res);
    } catch (e: any) {
      setError(e.message || 'Failed to fetch multi-date availability');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-zinc-950/60 backdrop-blur-xs">
      <div
        className="rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-slide-up border"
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
              <CalendarRange className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-base font-bold" style={{ color: 'var(--ink)' }}>Availability Calendar</h2>
              <p className="text-xs" style={{ color: 'var(--muted)' }}>Find confirmed dates across up to 60 days</p>
            </div>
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
          {/* Station Inputs */}
          <div className="flex gap-3">
            <StationInput label="From" value={fromStation} onSelect={setFromStation} />
            <StationInput label="To" value={toStation} onSelect={setToStation} />
          </div>

          {/* Date, Days, Quota */}
          <div className="flex gap-3">
            <div className="flex-1">
              <label className="field-label">Start Date</label>
              <input
                type="date"
                className="field font-mono text-sm"
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
              />
            </div>
            <div className="w-20">
              <label className="field-label">Days</label>
              <select
                className="field font-mono text-sm"
                value={days}
                onChange={e => setDays(Number(e.target.value))}
              >
                <option value={7}>7</option>
                <option value={14}>14</option>
                <option value={30}>30</option>
                <option value={45}>45</option>
                <option value={60}>60</option>
              </select>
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
                <option value="SS">Senior Citizen</option>
                <option value="LD">Ladies</option>
              </select>
            </div>
          </div>

          {/* Search */}
          <button
            type="button"
            onClick={handleSearch}
            disabled={isLoading}
            className="w-full py-2.5 rounded-xl text-white font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60 transition"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            <Search className="w-4 h-4" />
            {isLoading ? 'Loading calendar...' : 'Show Availability'}
          </button>

          {error && (
            <div
              className="flex items-center gap-2 text-sm rounded-lg px-3 py-2 border"
              style={{ backgroundColor: 'color-mix(in srgb, #ef4444 8%, transparent)', borderColor: 'color-mix(in srgb, #ef4444 25%, transparent)', color: '#ef4444' }}
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          {/* Legend */}
          {result && (
            <div className="flex flex-wrap gap-3 text-[11px] font-mono">
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm" style={{ backgroundColor: 'color-mix(in srgb, var(--success) 40%, transparent)' }} />
                <span style={{ color: 'var(--muted)' }}>Confirmed</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm" style={{ backgroundColor: 'color-mix(in srgb, var(--signal) 40%, transparent)' }} />
                <span style={{ color: 'var(--muted)' }}>RAC only</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm" style={{ backgroundColor: 'color-mix(in srgb, #ef4444 30%, transparent)' }} />
                <span style={{ color: 'var(--muted)' }}>Waitlist</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm border" style={{ borderColor: 'var(--warm-border)', backgroundColor: 'var(--surface-bg)' }} />
                <span style={{ color: 'var(--muted)' }}>No data</span>
              </span>
            </div>
          )}

          {/* Calendar Grid */}
          {result && result.dates.length > 0 && (
            <div className="grid grid-cols-7 gap-1.5">
              {/* Weekday headers */}
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => (
                <div key={d} className="text-center text-[10px] font-bold uppercase py-1" style={{ color: 'var(--muted)' }}>
                  {d}
                </div>
              ))}

              {/* Offset for day-of-week alignment */}
              {result.dates.length > 0 && (() => {
                const firstDate = new Date(result.dates[0].iso_date + 'T00:00:00');
                const dow = firstDate.getDay();
                const offset = dow === 0 ? 6 : dow - 1;
                return Array.from({ length: offset }).map((_, i) => <div key={`pad-${i}`} />);
              })()}

              {result.dates.map((item) => {
                const cc = cellColor(item);
                const dayNum = new Date(item.iso_date + 'T00:00:00').getDate();
                return (
                  <div
                    key={item.iso_date}
                    className="relative rounded-lg p-1.5 text-center cursor-default transition hover:ring-1"
                    style={{ backgroundColor: cc.bg, ['--tw-ring-color' as string]: cc.fg }}
                    title={`${item.formatted_display}\n${item.status_label}\nLowest fare: ₹${item.lowest_fare || '—'}`}
                  >
                    <div className="text-xs font-bold font-mono" style={{ color: cc.fg }}>{dayNum}</div>
                    <div className="text-[9px] font-mono" style={{ color: cc.fg, opacity: 0.7 }}>
                      {item.data_available === false
                        ? '—'
                        : item.confirmed_trains > 0
                          ? `${item.confirmed_trains} CNF`
                          : item.rac_trains > 0
                            ? `${item.rac_trains} RAC`
                            : item.total_direct_trains > 0
                              ? 'WL'
                              : '—'}
                    </div>
                    {item.lowest_fare > 0 && (
                      <div className="text-[8px] font-mono" style={{ color: cc.fg, opacity: 0.6 }}>
                        ₹{item.lowest_fare}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {result && result.dates.length === 0 && (
            <div className="text-center text-xs py-6" style={{ color: 'var(--muted)' }}>
              No availability data found for this route.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
