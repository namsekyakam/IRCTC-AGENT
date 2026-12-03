import React, { useState, useEffect } from 'react';
import { X, Clock, Zap, AlertTriangle, CheckCircle2, Info } from 'lucide-react';

interface TatkalAdvisorModalProps {
  onClose: () => void;
}

const AC_CLASSES = ['1A', '2A', '3A', '3E', 'CC', 'EC'];
const NON_AC_CLASSES = ['SL', '2S'];

const SURCHARGES: Record<string, { min: number; max: number }> = {
  SL: { min: 90, max: 175 },
  '2S': { min: 90, max: 175 },
  '3E': { min: 300, max: 400 },
  '3A': { min: 300, max: 400 },
  '2A': { min: 400, max: 500 },
  '1A': { min: 400, max: 500 },
  CC: { min: 100, max: 225 },
  EC: { min: 100, max: 225 },
};

const CLASS_LABELS: Record<string, string> = {
  '1A': 'First AC',
  '2A': 'AC 2-Tier',
  '3A': 'AC 3-Tier',
  '3E': 'AC 3-Economy',
  CC: 'Chair Car',
  EC: 'Exec. Chair',
  SL: 'Sleeper',
  '2S': 'Second Sitting',
};

const ALL_CLASSES = [...AC_CLASSES, ...NON_AC_CLASSES];

function getTomorrowISO(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().split('T')[0];
}

function getTatkalOpenTime(journeyDateISO: string, cls: string): Date {
  const isAC = AC_CLASSES.includes(cls);
  const hourIST = isAC ? 10 : 11;
  // Tatkal opens 1 day before journey
  const jd = new Date(`${journeyDateISO}T00:00:00`);
  const openDate = new Date(jd);
  openDate.setDate(openDate.getDate() - 1);
  // IST = UTC+5:30 → set UTC hour accordingly
  const utcHour = hourIST - 5;
  const utcMin = 60 - 30; // subtract 30 min offset
  openDate.setUTCHours(utcHour, utcMin, 0, 0);
  return openDate;
}

function formatCountdown(ms: number): string {
  if (ms <= 0) return '00:00:00';
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const TatkalAdvisorModal: React.FC<TatkalAdvisorModalProps> = ({ onClose }) => {
  const [journeyDate, setJourneyDate] = useState(getTomorrowISO());
  const [selectedClass, setSelectedClass] = useState('3A');
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const openTime = getTatkalOpenTime(journeyDate, selectedClass);
  const diff = openTime.getTime() - now;
  const isOpen = diff <= 0;
  const isAC = AC_CLASSES.includes(selectedClass);
  const surcharge = SURCHARGES[selectedClass];

  const openLabel = isAC ? '10:00 AM IST' : '11:00 AM IST';

  const openDateDisplay = new Date(openTime).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-zinc-950/60 backdrop-blur-xs">
      <div
        className="w-full sm:max-w-lg sm:rounded-2xl rounded-t-2xl border shadow-2xl overflow-hidden animate-slide-up max-h-[92vh] flex flex-col"
        style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--warm-border)' }}
      >
        {/* Header */}
        <div
          className="px-5 py-4 border-b flex items-center justify-between shrink-0"
          style={{ borderColor: 'var(--warm-border)' }}
        >
          <h2 className="text-base font-bold flex items-center gap-2" style={{ color: 'var(--ink)' }}>
            <Zap className="w-5 h-5" style={{ color: 'var(--accent)' }} aria-hidden="true" />
            Tatkal Timing Advisor
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border transition"
            style={{ borderColor: 'var(--warm-border)', color: 'var(--muted)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-5 space-y-5">
          {/* Date and Class pickers */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="tatkal-date" className="field-label">Journey date</label>
              <input
                id="tatkal-date"
                type="date"
                className="field"
                value={journeyDate}
                min={getTomorrowISO()}
                onChange={e => setJourneyDate(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="tatkal-class" className="field-label">Travel class</label>
              <select
                id="tatkal-class"
                className="field"
                value={selectedClass}
                onChange={e => setSelectedClass(e.target.value)}
              >
                {ALL_CLASSES.map(c => (
                  <option key={c} value={c}>{c} — {CLASS_LABELS[c]}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Countdown */}
          <div
            className="rounded-2xl border p-5 text-center space-y-2"
            style={{
              borderColor: isOpen ? 'var(--success)' : 'var(--warm-border)',
              backgroundColor: isOpen
                ? 'color-mix(in srgb, var(--success) 6%, transparent)'
                : 'color-mix(in srgb, var(--accent) 4%, transparent)',
            }}
          >
            {isOpen ? (
              <>
                <CheckCircle2 className="w-8 h-8 mx-auto" style={{ color: 'var(--success)' }} />
                <p className="text-lg font-bold" style={{ color: 'var(--success)' }}>
                  Tatkal window is OPEN
                </p>
                <p className="text-sm" style={{ color: 'var(--muted)' }}>
                  Book now for your {journeyDate} journey. Seats fill fast.
                </p>
              </>
            ) : (
              <>
                <Clock className="w-8 h-8 mx-auto" style={{ color: 'var(--accent)' }} />
                <p className="text-sm font-medium" style={{ color: 'var(--muted)' }}>
                  Tatkal opens at <strong style={{ color: 'var(--ink)' }}>{openLabel}</strong> on
                </p>
                <p className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                  {openDateDisplay}
                </p>
                <p
                  className="text-4xl font-mono font-bold tracking-wider pt-1"
                  style={{ color: 'var(--accent)' }}
                >
                  {formatCountdown(diff)}
                </p>
                <p className="text-xs" style={{ color: 'var(--muted)' }}>hours : minutes : seconds</p>
              </>
            )}
          </div>

          {/* Timing rules */}
          <div
            className="rounded-xl border p-4 space-y-2"
            style={{ borderColor: 'var(--warm-border)' }}
          >
            <h3 className="text-sm font-bold flex items-center gap-1.5" style={{ color: 'var(--ink)' }}>
              <Clock className="w-4 h-4" style={{ color: 'var(--muted)' }} />
              Booking window rules
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
              <div
                className="rounded-lg border px-3 py-2"
                style={{ borderColor: 'var(--warm-border)' }}
              >
                <span className="font-semibold" style={{ color: 'var(--ink)' }}>AC classes</span>
                <span className="block text-xs" style={{ color: 'var(--muted)' }}>
                  1A, 2A, 3A, 3E, CC, EC
                </span>
                <span className="block font-bold mt-1" style={{ color: 'var(--accent)' }}>
                  10:00 AM IST
                </span>
              </div>
              <div
                className="rounded-lg border px-3 py-2"
                style={{ borderColor: 'var(--warm-border)' }}
              >
                <span className="font-semibold" style={{ color: 'var(--ink)' }}>Non-AC classes</span>
                <span className="block text-xs" style={{ color: 'var(--muted)' }}>SL, 2S</span>
                <span className="block font-bold mt-1" style={{ color: 'var(--accent)' }}>
                  11:00 AM IST
                </span>
              </div>
            </div>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
              Opens 1 day before journey. Premium Tatkal has the same timings but uses dynamic pricing with no cancellation refund.
            </p>
          </div>

          {/* Surcharge table */}
          <div
            className="rounded-xl border p-4 space-y-2"
            style={{ borderColor: 'var(--warm-border)' }}
          >
            <h3 className="text-sm font-bold flex items-center gap-1.5" style={{ color: 'var(--ink)' }}>
              <AlertTriangle className="w-4 h-4" style={{ color: 'var(--muted)' }} />
              Tatkal surcharges
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm" style={{ color: 'var(--ink)' }}>
                <thead>
                  <tr style={{ color: 'var(--muted)' }}>
                    <th className="text-left py-1.5 pr-4 text-xs font-semibold">Class</th>
                    <th className="text-right py-1.5 px-2 text-xs font-semibold">Min</th>
                    <th className="text-right py-1.5 pl-2 text-xs font-semibold">Max</th>
                  </tr>
                </thead>
                <tbody>
                  {ALL_CLASSES.map(c => {
                    const s = SURCHARGES[c];
                    const active = c === selectedClass;
                    return (
                      <tr
                        key={c}
                        style={active ? { backgroundColor: 'color-mix(in srgb, var(--accent) 8%, transparent)' } : undefined}
                      >
                        <td className="py-1.5 pr-4">
                          <span className="font-semibold">{c}</span>
                          <span className="text-xs ml-1.5" style={{ color: 'var(--muted)' }}>{CLASS_LABELS[c]}</span>
                        </td>
                        <td className="text-right py-1.5 px-2 font-mono text-xs">₹{s.min}</td>
                        <td className="text-right py-1.5 pl-2 font-mono text-xs">₹{s.max}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Tips */}
          <div
            className="rounded-xl border p-4 space-y-2"
            style={{ borderColor: 'var(--warm-border)' }}
          >
            <h3 className="text-sm font-bold" style={{ color: 'var(--ink)' }}>Quick tips</h3>
            <ul className="space-y-1.5 text-sm" style={{ color: 'var(--muted)' }}>
              <li className="flex gap-2">
                <span style={{ color: 'var(--accent)' }}>1.</span>
                Log in to IRCTC 5 minutes before the window opens.
              </li>
              <li className="flex gap-2">
                <span style={{ color: 'var(--accent)' }}>2.</span>
                Keep passenger details and payment info ready in advance.
              </li>
              <li className="flex gap-2">
                <span style={{ color: 'var(--accent)' }}>3.</span>
                Use a stable, fast internet connection — the first few seconds matter.
              </li>
              <li className="flex gap-2">
                <span style={{ color: 'var(--accent)' }}>4.</span>
                Avoid multiple tabs or devices — IRCTC may flag duplicate sessions.
              </li>
              <li className="flex gap-2">
                <span style={{ color: 'var(--accent)' }}>5.</span>
                If Tatkal is full, check Premium Tatkal — it often has seats at a higher price.
              </li>
            </ul>
          </div>

          {/* Disclaimer */}
          <p className="text-[11px] text-center leading-relaxed flex items-start justify-center gap-1" style={{ color: 'var(--muted)' }}>
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            Tatkal timings are as per Indian Railways rules effective 2024. Actual server load may cause delays.
          </p>
        </div>
      </div>
    </div>
  );
};
