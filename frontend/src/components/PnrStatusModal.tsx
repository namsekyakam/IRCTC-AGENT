import React, { useEffect, useRef, useState } from 'react';
import { X, Search, AlertCircle, Ticket, ExternalLink } from 'lucide-react';
import { getPnrStatus } from '../services/api';
import type { PnrPassenger, PnrStatusResponse } from '../types';
import { classifySeat } from './results/resultUtils';

interface PnrStatusModalProps {
  onClose: () => void;
}

const str = (v: unknown): string | null => (v === null || v === undefined || v === '' ? null : String(v));

/** Accepts the new `passengers` list, or the older raw `passenger_status` in whatever shape it came. */
function passengersOf(r: PnrStatusResponse): PnrPassenger[] {
  if (Array.isArray(r.passengers)) return r.passengers;
  const raw = r.passenger_status;
  if (Array.isArray(raw)) {
    return raw.map((p, i) => {
      if (p && typeof p === 'object') {
        const o = p as Record<string, unknown>;
        return {
          number: str(o.Number) || i + 1,
          booking_status: str(o.BookingStatusNew ?? o.BookingStatus),
          current_status: str(o.CurrentStatusNew ?? o.CurrentStatus),
          coach: str(o.CurrentCoachId ?? o.Coach),
          berth: str(o.CurrentBerthNo ?? o.Berth),
          prediction: str(o.ConfirmTktStatus ?? o.Prediction),
        };
      }
      return { number: i + 1, booking_status: null, current_status: str(p), coach: null, berth: null };
    });
  }
  if (typeof raw === 'string' && raw) return [{ number: 1, booking_status: null, current_status: raw, coach: null, berth: null }];
  return [];
}

const STATUS_STYLE: Record<string, string> = {
  confirmed: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900',
  rac: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900',
  waitlist: 'bg-zinc-100 text-zinc-800 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-200 dark:border-zinc-700',
  other: 'bg-zinc-50 text-zinc-700 border-zinc-200 dark:bg-zinc-900 dark:text-zinc-300 dark:border-zinc-700',
};

function statusKind(s: string | null): keyof typeof STATUS_STYLE {
  const v = (s || '').toUpperCase();
  if (!v) return 'other';
  if (v.startsWith('CNF') || v.startsWith('CONFIRM')) return 'confirmed';
  const k = classifySeat(v);
  if (k === 'rac') return 'rac';
  if (k === 'waitlist') return 'waitlist';
  return 'other';
}

const Field: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
  <div className="min-w-0">
    <span className="block text-[11px] uppercase tracking-wide text-zinc-500 dark:text-zinc-400">{label}</span>
    <span className="block text-[14px] font-semibold text-zinc-900 dark:text-zinc-100 break-words">{value || 'Not available'}</span>
  </div>
);

export const PnrStatusModal: React.FC<PnrStatusModalProps> = ({ onClose }) => {
  const [pnr, setPnr] = useState('');
  const [result, setResult] = useState<PnrStatusResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (pnr.trim().length !== 10) {
      setError('Enter the 10-digit PNR number from your ticket.');
      return;
    }
    setError(null);
    setIsLoading(true);
    setResult(null);
    try {
      setResult(await getPnrStatus(pnr.trim()));
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'Could not check this PNR right now. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const passengers = result ? passengersOf(result) : [];
  const route = result ? [str(result.from_station), str(result.to_station)].filter(Boolean).join(' → ') : '';

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-zinc-950/60" role="presentation" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pnr-title"
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-t-2xl sm:rounded-2xl max-w-lg w-full max-h-[92dvh] shadow-2xl flex flex-col"
      >
        <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
          <h2 id="pnr-title" className="flex items-center gap-2 text-[17px] font-semibold text-zinc-950 dark:text-white">
            <Ticket className="w-5 h-5 text-[#2858D8]" aria-hidden="true" /> PNR status
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" className="p-2 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto min-h-0">
          <form onSubmit={handleSearch} className="flex gap-2">
            <label htmlFor="pnr-input" className="sr-only">
              PNR number
            </label>
            <input
              id="pnr-input"
              ref={inputRef}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              maxLength={10}
              value={pnr}
              onChange={(e) => setPnr(e.target.value.replace(/\D/g, ''))}
              placeholder="10-digit PNR"
              className="flex-1 min-w-0 h-11 px-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white text-[16px] tracking-wider tabular-nums focus:outline-none focus:ring-2 focus:ring-[#2858D8]"
            />
            <button
              type="submit"
              disabled={isLoading}
              className="h-11 px-4 rounded-xl bg-[#2858D8] text-white font-semibold text-[14px] inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              <Search className="w-4 h-4" aria-hidden="true" />
              {isLoading ? 'Checking…' : 'Check'}
            </button>
          </form>

          {error && (
            <div role="alert" className="flex items-start gap-2 text-[14px] text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-xl px-3 py-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {result && (
            <div className="space-y-4">
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
                <p className="text-[16px] font-semibold text-zinc-950 dark:text-white break-words">
                  {[str(result.train_no), str(result.train_name)].filter(Boolean).join(' · ') || 'Train not available'}
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Route" value={route} />
                  <Field label="Journey date" value={str(result.doj)} />
                  <Field label="Class" value={[str(result.travel_class), str(result.quota)].filter(Boolean).join(' · ')} />
                  <Field label="Boarding at" value={str(result.boarding_point)} />
                  {str(result.departure_time) && <Field label="Departs" value={str(result.departure_time)} />}
                  {str(result.platform) && <Field label="Expected platform" value={str(result.platform)} />}
                </div>
                <span
                  className={`inline-flex items-center h-7 px-3 rounded-full text-[12px] font-semibold border ${
                    result.chart_prepared ? STATUS_STYLE.confirmed : STATUS_STYLE.other
                  }`}
                >
                  {result.chart_prepared ? 'Chart prepared' : 'Chart not prepared yet'}
                </span>
              </div>

              <div>
                <h3 className="text-[13px] font-semibold text-zinc-700 dark:text-zinc-300 mb-2">Passengers</h3>
                {passengers.length === 0 ? (
                  <p className="text-[14px] text-zinc-500">Passenger status was not returned for this PNR.</p>
                ) : (
                  <ul className="space-y-2">
                    {passengers.map((p, i) => {
                      const kind = statusKind(p.current_status);
                      const seat = [str(p.coach), str(p.berth)].filter(Boolean).join(' / ');
                      return (
                        <li key={i} className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                          <span className="text-[13px] font-semibold text-zinc-600 dark:text-zinc-400 w-24 shrink-0">Passenger {p.number}</span>
                          <div className="min-w-0 flex-1">
                            <span className="block text-[11px] uppercase tracking-wide text-zinc-500">Booked as</span>
                            <span className="block text-[14px] text-zinc-900 dark:text-zinc-100 break-words">{p.booking_status || 'Not available'}</span>
                          </div>
                          <div className="min-w-0">
                            <span className="block text-[11px] uppercase tracking-wide text-zinc-500">Current status</span>
                            <span className={`inline-flex items-center min-h-7 px-2.5 rounded-full border text-[13px] font-semibold ${STATUS_STYLE[kind]}`}>
                              {p.current_status || 'Not available'}
                              {seat && kind === 'confirmed' && !(p.coach && String(p.current_status || '').includes(String(p.coach))) ? ` · ${seat}` : ''}
                            </span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <p className="text-[12px] text-zinc-500 dark:text-zinc-400">
                Status comes from a public railway data source and can lag behind. For the official status, check{' '}
                <a href="https://www.indianrail.gov.in/enquiry/PNR/PnrEnquiry.html" target="_blank" rel="noopener noreferrer" className="text-[#2858D8] underline inline-flex items-center gap-0.5">
                  Indian Railways PNR enquiry <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
                .
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
