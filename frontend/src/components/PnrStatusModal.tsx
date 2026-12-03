import React, { useState } from 'react';
import {
  X, Search, AlertCircle, CheckCircle2, Clock,
  MapPin, IndianRupee, Calendar, Train, ArrowRight,
} from 'lucide-react';
import { getPnrStatus } from '../services/api';
import type { PnrStatusResponse } from '../types';

interface PnrStatusModalProps {
  onClose: () => void;
}

const CLASS_LABELS: Record<string, string> = {
  '1A': 'First AC',
  '2A': 'AC 2 Tier',
  '3A': 'AC 3 Tier',
  '3E': 'AC 3 Economy',
  'SL': 'Sleeper',
  'CC': 'Chair Car',
  '2S': 'Second Sitting',
  'EC': 'Exec. Chair Car',
  'EV': 'Vistadome AC',
};

function statusColor(status: string | null): { bg: string; text: string; border: string } {
  if (!status) return { bg: 'color-mix(in srgb, var(--muted) 10%, transparent)', text: 'var(--muted)', border: 'var(--muted)' };
  const s = status.toUpperCase();
  if (s.startsWith('CNF') || s.startsWith('CONFIRM'))
    return { bg: 'color-mix(in srgb, var(--success) 12%, transparent)', text: 'var(--success)', border: 'var(--success)' };
  if (s.startsWith('RAC'))
    return { bg: 'color-mix(in srgb, var(--signal) 12%, transparent)', text: 'var(--signal)', border: 'var(--signal)' };
  if (s.startsWith('WL') || s.startsWith('WAIT'))
    return { bg: 'color-mix(in srgb, #ef4444 12%, transparent)', text: '#ef4444', border: '#ef4444' };
  return { bg: 'color-mix(in srgb, var(--muted) 10%, transparent)', text: 'var(--muted)', border: 'var(--muted)' };
}

export const PnrStatusModal: React.FC<PnrStatusModalProps> = ({ onClose }) => {
  const [pnr, setPnr] = useState('');
  const [result, setResult] = useState<PnrStatusResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSearch = async () => {
    if (pnr.trim().length !== 10) {
      setError('Enter a valid 10-digit PNR number');
      return;
    }
    setError(null);
    setIsLoading(true);
    setResult(null);
    try {
      const res = await getPnrStatus(pnr.trim());
      setResult(res);
    } catch (e: any) {
      setError(e.message || 'Could not find this PNR');
    } finally {
      setIsLoading(false);
    }
  };

  const sc = result ? statusColor(result.passenger_status) : null;
  const classLabel = result?.travel_class ? CLASS_LABELS[result.travel_class] || result.travel_class : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-zinc-950/60 backdrop-blur-xs">
      <div
        className="rounded-2xl max-w-md w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-slide-up border"
        style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--warm-border)' }}
      >
        {/* Header */}
        <div
          className="px-5 py-4 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--warm-border)', backgroundColor: 'color-mix(in srgb, var(--surface-bg) 60%, var(--card-bg))' }}
        >
          <h2 className="text-base font-bold" style={{ color: 'var(--ink)' }}>Check PNR Status</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border hover:opacity-80 transition"
            style={{ borderColor: 'var(--warm-border)', color: 'var(--muted)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Search input */}
          <div className="flex gap-2">
            <input
              type="text"
              inputMode="numeric"
              maxLength={10}
              value={pnr}
              onChange={e => setPnr(e.target.value.replace(/\D/g, ''))}
              onKeyDown={e => e.key === 'Enter' && handleSearch()}
              placeholder="Enter 10-digit PNR"
              className="field flex-1 px-3.5 py-2.5 rounded-xl text-sm font-mono focus:outline-none focus:ring-2"
              style={{ ['--tw-ring-color' as any]: 'var(--accent)' }}
            />
            <button
              type="button"
              onClick={handleSearch}
              disabled={isLoading}
              className="px-4 py-2.5 rounded-xl text-white font-bold text-sm flex items-center gap-1.5 disabled:opacity-60 transition"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              <Search className="w-4 h-4" />
              {isLoading ? '...' : 'Check'}
            </button>
          </div>

          {/* Error */}
          {error && (
            <div className="flex items-center gap-2 text-sm text-red-600 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-lg px-3 py-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          {/* Results */}
          {result && (
            <div className="space-y-4">
              {/* Train info header */}
              <div
                className="p-4 rounded-xl border"
                style={{ borderColor: 'var(--warm-border)', backgroundColor: 'color-mix(in srgb, var(--accent) 4%, var(--card-bg))' }}
              >
                <div className="flex items-start gap-3">
                  <span
                    className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                    style={{ backgroundColor: 'color-mix(in srgb, var(--accent) 12%, transparent)', color: 'var(--accent)' }}
                  >
                    <Train className="w-4.5 h-4.5" />
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className="font-mono font-bold text-xs px-2 py-0.5 rounded"
                        style={{ backgroundColor: 'var(--ink)', color: 'var(--card-bg)' }}
                      >
                        #{result.train_no}
                      </span>
                      <span className="font-bold text-sm" style={{ color: 'var(--ink)' }}>
                        {result.train_name}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 mt-1 font-mono text-xs" style={{ color: 'var(--muted)' }}>
                      <span className="font-semibold" style={{ color: 'var(--ink)' }}>{result.from_station}</span>
                      <ArrowRight className="w-3 h-3" />
                      <span className="font-semibold" style={{ color: 'var(--ink)' }}>{result.to_station}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Passenger Status - the main highlight */}
              <div
                className="p-4 rounded-xl border-2 text-center"
                style={{ borderColor: sc?.border, backgroundColor: sc?.bg }}
              >
                <span className="text-[10px] font-mono uppercase tracking-wider block mb-1" style={{ color: 'var(--muted)' }}>
                  Booking Status
                </span>
                <span className="text-2xl font-bold font-mono block" style={{ color: sc?.text }}>
                  {result.passenger_status || 'Not available'}
                </span>
                {result.passenger_count != null && result.passenger_count > 0 && (
                  <span className="text-xs font-mono mt-1 block" style={{ color: 'var(--muted)' }}>
                    {result.passenger_count} passenger{result.passenger_count > 1 ? 's' : ''}
                  </span>
                )}
              </div>

              {/* Journey details grid */}
              <div
                className="grid grid-cols-2 gap-3 p-4 rounded-xl border"
                style={{ borderColor: 'var(--warm-border)', backgroundColor: 'var(--card-bg)' }}
              >
                <div>
                  <span className="flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider mb-0.5" style={{ color: 'var(--muted)' }}>
                    <Calendar className="w-3 h-3" /> Date
                  </span>
                  <span className="font-mono font-bold text-sm" style={{ color: 'var(--ink)' }}>
                    {result.doj || '--'}
                  </span>
                </div>
                <div>
                  <span className="flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider mb-0.5" style={{ color: 'var(--muted)' }}>
                    Class
                  </span>
                  <span className="font-mono font-bold text-sm" style={{ color: 'var(--ink)' }}>
                    {result.travel_class || '--'}
                    {classLabel && result.travel_class && classLabel !== result.travel_class && (
                      <span className="font-normal text-xs ml-1" style={{ color: 'var(--muted)' }}>
                        {classLabel}
                      </span>
                    )}
                  </span>
                </div>
                <div>
                  <span className="flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider mb-0.5" style={{ color: 'var(--muted)' }}>
                    <MapPin className="w-3 h-3" /> Boarding
                  </span>
                  <span className="font-mono font-bold text-sm" style={{ color: 'var(--ink)' }}>
                    {result.boarding_point || '--'}
                  </span>
                </div>
                <div>
                  <span className="flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider mb-0.5" style={{ color: 'var(--muted)' }}>
                    Platform
                  </span>
                  {result.platform ? (
                    <span
                      className="inline-block font-mono font-bold text-sm px-2.5 py-0.5 rounded"
                      style={{ backgroundColor: 'var(--ink)', color: 'var(--card-bg)' }}
                    >
                      PF {result.platform}
                    </span>
                  ) : (
                    <span className="font-mono text-sm" style={{ color: 'var(--muted)' }}>--</span>
                  )}
                </div>
                {(result.departure_time || result.arrival_time) && (
                  <>
                    <div>
                      <span className="flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider mb-0.5" style={{ color: 'var(--muted)' }}>
                        <Clock className="w-3 h-3" /> Departure
                      </span>
                      <span className="font-mono font-bold text-sm" style={{ color: 'var(--ink)' }}>
                        {result.departure_time || '--'}
                      </span>
                    </div>
                    <div>
                      <span className="flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider mb-0.5" style={{ color: 'var(--muted)' }}>
                        <Clock className="w-3 h-3" /> Arrival
                      </span>
                      <span className="font-mono font-bold text-sm" style={{ color: 'var(--ink)' }}>
                        {result.arrival_time || '--'}
                      </span>
                    </div>
                  </>
                )}
              </div>

              {/* Chart status */}
              <div
                className="flex items-center justify-between p-3 rounded-xl border"
                style={{ borderColor: 'var(--warm-border)', backgroundColor: 'var(--card-bg)' }}
              >
                <div className="flex items-center gap-2">
                  {result.chart_prepared ? (
                    <CheckCircle2 className="w-4 h-4" style={{ color: 'var(--success)' }} />
                  ) : (
                    <Clock className="w-4 h-4" style={{ color: 'var(--signal)' }} />
                  )}
                  <span className="text-xs font-mono font-semibold" style={{ color: 'var(--ink)' }}>
                    Chart {result.chart_prepared ? 'Prepared' : 'Not Yet Prepared'}
                  </span>
                </div>
                <span
                  className="text-[10px] font-bold font-mono px-2 py-0.5 rounded-full"
                  style={{
                    backgroundColor: result.chart_prepared
                      ? 'color-mix(in srgb, var(--success) 12%, transparent)'
                      : 'color-mix(in srgb, var(--signal) 12%, transparent)',
                    color: result.chart_prepared ? 'var(--success)' : 'var(--signal)',
                  }}
                >
                  {result.chart_prepared ? 'FINAL' : 'PENDING'}
                </span>
              </div>

              {/* Fare section */}
              {(result.booking_fare != null || result.ticket_fare != null) && (
                <div
                  className="flex items-center gap-4 p-3 rounded-xl border"
                  style={{ borderColor: 'var(--warm-border)', backgroundColor: 'var(--card-bg)' }}
                >
                  <IndianRupee className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
                  {result.booking_fare != null && (
                    <div>
                      <span className="text-[10px] font-mono uppercase tracking-wider block" style={{ color: 'var(--muted)' }}>
                        Booking Fare
                      </span>
                      <span className="font-mono font-bold text-sm" style={{ color: 'var(--ink)' }}>
                        ₹{result.booking_fare.toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}
                  {result.ticket_fare != null && (
                    <div>
                      <span className="text-[10px] font-mono uppercase tracking-wider block" style={{ color: 'var(--muted)' }}>
                        Ticket Fare
                      </span>
                      <span className="font-mono font-bold text-sm" style={{ color: 'var(--ink)' }}>
                        ₹{result.ticket_fare.toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Quick actions */}
              <div className="flex gap-2">
                <button
                  type="button"
                  className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition hover:opacity-80"
                  style={{ borderColor: 'var(--warm-border)', color: 'var(--accent)' }}
                >
                  <Train className="w-3.5 h-3.5" />
                  View Schedule
                </button>
                <button
                  type="button"
                  className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition hover:opacity-80"
                  style={{ borderColor: 'var(--warm-border)', color: 'var(--accent)' }}
                >
                  <MapPin className="w-3.5 h-3.5" />
                  Track Train
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
