import React, { useState, useEffect, useRef } from 'react';
import { X, Clock, Timer, CheckCircle2, AlertTriangle, Info, Search } from 'lucide-react';

interface ChartCountdownModalProps {
  onClose: () => void;
}

interface ChartingStatus {
  scheduled_departure: string;
  first_chart_time: string;
  second_chart_time: string;
  is_first_chart_prepared: boolean;
  is_second_chart_prepared: boolean;
  is_current_booking_open: boolean;
  minutes_to_departure: number;
  minutes_to_first_chart: number;
  status_code: string;
  status_label: string;
  guidance_tip: string;
}

function formatDateToDDMMYYYY(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}-${m}-${y}`;
}

function padTime(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

const TODAY_ISO = new Date().toISOString().split('T')[0];

export const ChartCountdownModal: React.FC<ChartCountdownModalProps> = ({ onClose }) => {
  const [trainNo, setTrainNo] = useState('');
  const [journeyDate, setJourneyDate] = useState(TODAY_ISO);
  const [depTime, setDepTime] = useState('');
  const [result, setResult] = useState<ChartingStatus | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!result) return;
    intervalRef.current = setInterval(() => setTick(t => t + 1), 1000);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [result]);

  const handleCheck = async () => {
    if (!depTime) {
      setError('Enter the train departure time');
      return;
    }
    setError(null);
    setIsLoading(true);
    setResult(null);
    try {
      const ddmmyyyy = formatDateToDDMMYYYY(journeyDate);
      const res = await fetch(`/api/charting/status?dep_time=${encodeURIComponent(depTime)}&date=${encodeURIComponent(ddmmyyyy)}`);
      if (!res.ok) throw new Error('Could not fetch charting status');
      const data: ChartingStatus = await res.json();
      setResult(data);
    } catch (e: any) {
      setError(e.message || 'Something went wrong');
    } finally {
      setIsLoading(false);
    }
  };

  const computeCountdown = () => {
    if (!result) return null;
    const now = Date.now();
    const depMinutes = result.minutes_to_departure;
    const chart1Minutes = result.minutes_to_first_chart;
    const depMs = now + depMinutes * 60_000;
    const chart1Ms = now + chart1Minutes * 60_000;
    const chart2Ms = depMs - 30 * 60_000;
    return { depMs, chart1Ms, chart2Ms, now };
  };

  const renderCountdown = () => {
    if (!result) return null;
    const c = computeCountdown();
    if (!c) return null;

    // Recalculate remaining based on tick to get live values
    // The result gives us minutes_to_departure at fetch time; we offset by elapsed ticks
    void tick; // used to trigger re-render

    const { status_code } = result;

    if (status_code === 'CHART_FINALIZED') {
      const minsLeft = result.minutes_to_departure;
      if (minsLeft <= 0) {
        return { label: 'Train has departed', color: 'var(--muted)', icon: <CheckCircle2 className="w-6 h-6" />, phase: 'departed' as const };
      }
      return { label: `Chart finalized • departs in ~${minsLeft} min`, color: '#dc2626', icon: <AlertTriangle className="w-6 h-6" />, phase: 'finalized' as const };
    }
    if (status_code === 'CURRENT_BOOKING_OPEN') {
      const minsToChart2 = result.minutes_to_departure - 30;
      const h = Math.floor(minsToChart2 / 60);
      const m = minsToChart2 % 60;
      return {
        label: `Current booking open • 2nd chart in ${h > 0 ? `${h}h ` : ''}${m}m`,
        color: '#16a34a',
        icon: <CheckCircle2 className="w-6 h-6" />,
        phase: 'current' as const,
      };
    }
    // CHARTING_PENDING
    const mins = result.minutes_to_first_chart;
    if (mins <= 0) {
      return { label: '1st chart preparation imminent', color: '#d97706', icon: <Timer className="w-6 h-6" />, phase: 'pending' as const };
    }
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return {
      label: `1st chart in ${h > 0 ? `${h}h ` : ''}${padTime(m)}m`,
      color: '#d97706',
      icon: <Clock className="w-6 h-6" />,
      phase: 'pending' as const,
    };
  };

  const countdown = renderCountdown();

  const phaseExplanation = (phase: string | undefined) => {
    switch (phase) {
      case 'pending':
        return 'Waitlisted tickets are still in queue. You can cancel for a full refund.';
      case 'current':
        return 'Vacant berths are now available at base fare, no Tatkal surcharge.';
      case 'finalized':
        return 'All bookings closed. Only platform ticket remains.';
      case 'departed':
        return 'The train has left the origin station.';
      default:
        return '';
    }
  };

  const timelineProgress = () => {
    if (!result) return 0;
    const { status_code, minutes_to_departure, minutes_to_first_chart } = result;
    if (status_code === 'CHART_FINALIZED' || minutes_to_departure <= 0) return 100;
    if (status_code === 'CURRENT_BOOKING_OPEN') {
      const totalWindow = 4 * 60 - 30; // 3.5 hrs between chart1 and chart2
      const elapsed = totalWindow - (minutes_to_departure - 30);
      return 33 + (elapsed / totalWindow) * 50;
    }
    // CHARTING_PENDING: 0 to 33%
    if (minutes_to_first_chart <= 0) return 33;
    const hoursAhead = Math.min(minutes_to_first_chart, 24 * 60);
    return Math.max(0, 33 - (hoursAhead / (24 * 60)) * 33);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-zinc-950/60 backdrop-blur-xs">
      <div
        className="rounded-2xl border max-w-lg w-full shadow-2xl overflow-hidden animate-slide-up max-h-[90vh] overflow-y-auto"
        style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--warm-border)' }}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b flex items-center justify-between" style={{ borderColor: 'var(--warm-border)' }}>
          <h2 className="text-base font-bold flex items-center gap-2" style={{ color: 'var(--ink)' }}>
            <Timer className="w-5 h-5" style={{ color: 'var(--accent)' }} />
            Chart Freeze Countdown
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border hover:opacity-80 transition"
            style={{ borderColor: 'var(--warm-border)', color: 'var(--muted)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Input form */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="cc-train" className="field-label">Train No.</label>
              <input
                id="cc-train"
                type="text"
                inputMode="numeric"
                maxLength={5}
                className="field"
                placeholder="e.g. 12952"
                value={trainNo}
                onChange={e => setTrainNo(e.target.value.replace(/\D/g, ''))}
              />
            </div>
            <div>
              <label htmlFor="cc-date" className="field-label">Journey Date</label>
              <input
                id="cc-date"
                type="date"
                className="field"
                value={journeyDate}
                min={TODAY_ISO}
                onChange={e => setJourneyDate(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="cc-time" className="field-label">Departure Time</label>
              <input
                id="cc-time"
                type="time"
                className="field"
                value={depTime}
                onChange={e => setDepTime(e.target.value)}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={handleCheck}
            disabled={isLoading || !depTime}
            className="w-full h-11 rounded-xl text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition hover:brightness-110 active:scale-[0.98] disabled:opacity-60"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            {isLoading ? (
              <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <Search className="w-4 h-4" />
            )}
            {isLoading ? 'Checking…' : 'Check Chart Status'}
          </button>

          {error && (
            <div className="flex items-center gap-2 text-sm rounded-xl px-3 py-2 border" style={{ color: '#dc2626', borderColor: '#fecaca', backgroundColor: '#fef2f2' }}>
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          {/* Result */}
          {result && countdown && (
            <div className="space-y-4">
              {/* Big countdown */}
              <div
                className="rounded-2xl p-5 text-center space-y-2"
                style={{ backgroundColor: `color-mix(in srgb, ${countdown.color} 8%, transparent)`, border: `1px solid color-mix(in srgb, ${countdown.color} 25%, transparent)` }}
              >
                <div className="flex items-center justify-center gap-2" style={{ color: countdown.color }}>
                  {countdown.icon}
                  <span className="text-lg font-bold">{countdown.label}</span>
                </div>
                <p className="text-sm" style={{ color: 'var(--muted)' }}>
                  {phaseExplanation(countdown.phase)}
                </p>
              </div>

              {/* Timeline */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>
                  <span>Now</span>
                  <span>1st Chart</span>
                  <span>2nd Chart</span>
                  <span>Departs</span>
                </div>
                <div className="relative h-2.5 rounded-full overflow-hidden" style={{ backgroundColor: 'color-mix(in srgb, var(--warm-border) 60%, transparent)' }}>
                  <div
                    className="absolute inset-y-0 left-0 rounded-full transition-all duration-700"
                    style={{ width: `${timelineProgress()}%`, backgroundColor: countdown.color }}
                  />
                  {/* Milestone markers */}
                  <div className="absolute top-0 bottom-0 left-[33%] w-0.5" style={{ backgroundColor: 'var(--warm-border)' }} />
                  <div className="absolute top-0 bottom-0 left-[83%] w-0.5" style={{ backgroundColor: 'var(--warm-border)' }} />
                </div>
                <div className="flex items-center justify-between text-[10px]" style={{ color: 'var(--muted)' }}>
                  <span />
                  <span>{result.first_chart_time}</span>
                  <span>{result.second_chart_time}</span>
                  <span>{result.scheduled_departure}</span>
                </div>
              </div>

              {/* Phase details */}
              <div className="space-y-2">
                {[
                  {
                    title: '1st Chart Preparation',
                    time: result.first_chart_time,
                    done: result.is_first_chart_prepared,
                    desc: 'Waitlisted tickets confirm or cancel. Current booking opens for vacant berths at base fare.',
                  },
                  {
                    title: '2nd Chart (Final)',
                    time: result.second_chart_time,
                    done: result.is_second_chart_prepared,
                    desc: 'Final seat allocation. All online booking closes. Only platform tickets after this.',
                  },
                  {
                    title: 'Train Departure',
                    time: result.scheduled_departure,
                    done: result.minutes_to_departure <= 0,
                    desc: 'Scheduled departure from origin station.',
                  },
                ].map(item => (
                  <div
                    key={item.title}
                    className="flex items-start gap-3 p-3 rounded-xl border"
                    style={{ borderColor: 'var(--warm-border)' }}
                  >
                    <span className="mt-0.5">
                      {item.done ? (
                        <CheckCircle2 className="w-4 h-4" style={{ color: '#16a34a' }} />
                      ) : (
                        <Clock className="w-4 h-4" style={{ color: 'var(--muted)' }} />
                      )}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>{item.title}</span>
                        <span className="text-xs font-mono" style={{ color: 'var(--muted)' }}>{item.time}</span>
                      </div>
                      <p className="text-xs mt-0.5" style={{ color: 'var(--muted)' }}>{item.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Disclaimer */}
          <p className="flex items-start gap-1.5 text-[11px] leading-relaxed" style={{ color: 'var(--muted)' }}>
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            Chart times are estimates based on standard Indian Railways rules. Actual preparation may vary by a few minutes.
          </p>
        </div>
      </div>
    </div>
  );
};
