import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Armchair, ListChecks, Loader2, RefreshCw, Video, VideoOff } from 'lucide-react';
import { classes, groups, name } from './core/catalog.ts';
import type { Performance } from './core/catalog.ts';
import { canReport, enabled, inProgress, hiddenPosition } from './core/motion.ts';
import type { Run } from './core/motion.ts';
import { dayLabel, dayString, duration, today } from './core/time.ts';
import { loadHistory, snapshot } from './data';
import { describe, Note, PanelHead, TrainBadge } from './parts';
import type { Clock } from './parts';

interface Props {
  run: Run;
  now: number;
  clock: Clock;
  riding: boolean;
  checking: boolean;
  onRide: (on: boolean) => void;
  onCheck: () => void;
  onDay: (day: number) => void;
  onStation: (code: string) => void;
  onFindSeats: (from: string, to: string, date: string) => void;
  onLiveStatus: () => void;
  onClose: () => void;
}

const shortDate = (iso: string) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** The last runs as small bars: how late each one reached the end of its route. */
const LastRuns: React.FC<{ runs: [string, number][] }> = ({ runs }) => {
  const most = Math.max(30, ...runs.map(([, m]) => m));
  const good = runs.filter(([, m]) => m <= 15).length;
  return (
    <section className="rounded-2xl border border-[var(--rw-border)] p-3.5">
      <h2 className="text-[14px] font-semibold">
        Reached on time on {good} of its last {runs.length} recorded runs
      </h2>
      <ul className="mt-3 flex items-end gap-1.5 h-14">
        {runs.map(([date, late]) => (
          <li key={date} className="flex-1 h-full flex items-end" title={`${shortDate(date)}: ${late <= 0 ? 'on time' : duration(late) + ' late'}`}>
            <span
              className="block w-full rounded-t-[4px]"
              style={{ height: `${Math.max(9, (Math.max(0, late) / most) * 100)}%`, backgroundColor: late <= 15 ? 'var(--rw-green)' : 'var(--rw-amber)' }}
            />
            <span className="sr-only">{`${shortDate(date)}: ${late <= 0 ? 'on time' : duration(late) + ' late'}`}</span>
          </li>
        ))}
      </ul>
      <div className="mt-1 flex justify-between text-[12px] text-[var(--rw-muted)]">
        <span>{shortDate(runs[0][0])}</span>
        <span>{shortDate(runs[runs.length - 1][0])}</span>
      </div>
      <p className="mt-1.5 text-[12px] text-[var(--rw-muted)]">Taller means later. Up to 15 minutes counts as on time.</p>
    </section>
  );
};

export const TrainPanel: React.FC<Props> = ({
  run: r,
  now,
  clock,
  riding,
  checking,
  onRide,
  onCheck,
  onDay,
  onStation,
  onFindSeats,
  onLiveStatus,
  onClose,
}) => {
  const t = r.train;
  const [record, setRecord] = useState<Performance>();
  useEffect(() => {
    let gone = false;
    setRecord(undefined);
    loadHistory(t.num)
      .then((p) => !gone && setRecord(p))
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, [t.num]);

  const info = describe(r, now, clock);
  const moving = inProgress(r) && !hiddenPosition(r);
  const color = groups[t.group].color;
  const passed = moving ? r.index : r.phase === 'arrived' ? t.stops.length - 1 : -1;
  const [showPassed, setShowPassed] = useState(false);
  const hidden = !showPassed && moving && r.index > 1 ? r.index - 1 : 0;

  // Days around now when it leaves its first station: a long train can have two or three running at once.
  const days = useMemo(() => {
    const base = today(now);
    return Array.from({ length: 11 }, (_, i) => base - 3 + i)
      .filter((d) => enabled(t, d) && (d >= base || d === r.day || (base - d) * 1440 < t.stops[t.stops.length - 1][1]))
      .slice(0, 6);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t, r.day, today(now)]);
  const nextDate = () => {
    const base = today(now);
    const leftToday = now > (base * 1440 - 330 + t.stops[0][2]) * 60000;
    for (let d = leftToday ? base + 1 : base; d < base + 9; d++) if (enabled(t, d)) return dayString(d);
    return dayString(base + 1);
  };

  const list = useRef<HTMLOListElement>(null);
  const ends = `${t.from} to ${t.to}`;
  const tone = { good: 'bg-[var(--rw-green-soft)] text-[var(--rw-green)]', late: 'bg-[var(--rw-amber-soft)] text-[var(--rw-amber)]', plain: 'bg-[var(--rw-chip)] text-[var(--rw-text)]' }[info.tone];

  return (
    <div className="space-y-4">
      <PanelHead badge={<TrainBadge train={t} />} title={t.name} sub={`${ends} · ${classes[t.cat] || 'Train'}`} onClose={onClose} />

      <div className="rounded-2xl bg-[var(--rw-bg)] p-3.5">
        <p className="text-[16px] font-semibold leading-snug">{info.headline}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className={`inline-flex items-center h-6 px-2.5 rounded-full text-[12.5px] font-semibold ${tone}`}>{info.status}</span>
          {r.phase === 'running' && r.speedKnown && <span className="text-[13px] text-[var(--rw-muted)] tabular-nums">about {Math.round(r.speed / 5) * 5} km/h</span>}
        </div>
        <p className="mt-2 text-[12.5px] text-[var(--rw-muted)] flex items-center justify-between gap-3">
          <span>{checking ? 'Checking for a live report…' : info.source}</span>
          {canReport(t) && moving && (
            <button type="button" onClick={onCheck} disabled={checking} className="shrink-0 inline-flex items-center gap-1 font-semibold text-[var(--rw-primary)] disabled:opacity-60">
              {checking ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />}
              Check
            </button>
          )}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {moving && (
          <button type="button" aria-pressed={riding} onClick={() => onRide(!riding)} className="rw-btn-primary justify-center !px-2">
            {riding ? <VideoOff className="w-4 h-4" aria-hidden="true" /> : <Video className="w-4 h-4" aria-hidden="true" />}
            {riding ? 'Stop riding' : 'Ride along'}
          </button>
        )}
        {canReport(t) && t.group !== 5 && (
          <button
            type="button"
            onClick={() => onFindSeats(t.stops[0][0], t.stops[t.stops.length - 1][0], nextDate())}
            className={`${moving ? 'rw-btn-ghost !h-10 !text-[14px]' : 'rw-btn-primary'} justify-center !px-2 font-semibold`}
          >
            <Armchair className="w-4 h-4" aria-hidden="true" /> Find seats
          </button>
        )}
        {canReport(t) && (
          <button type="button" onClick={onLiveStatus} className="rw-btn-ghost !h-10 !text-[14px] justify-center !px-2 font-semibold col-span-2">
            <ListChecks className="w-4 h-4" aria-hidden="true" /> Platforms and live status
          </button>
        )}
      </div>

      {days.length > 1 && (
        <label className="flex items-center justify-between gap-3 text-[13px] text-[var(--rw-muted)]">
          Left {t.from} on
          <select
            value={r.day}
            onChange={(e) => onDay(Number(e.target.value))}
            className="h-9 rounded-xl border border-[var(--rw-border)] bg-[var(--rw-card)] text-[var(--rw-text)] text-[14px] px-2.5"
          >
            {(days.includes(r.day) ? days : [r.day, ...days]).map((d) => (
              <option key={d} value={d}>
                {d === today(now) ? 'Today' : d === today(now) - 1 ? 'Yesterday' : dayLabel(d, true)}
              </option>
            ))}
          </select>
        </label>
      )}

      <section>
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-[15px] font-semibold">Stops</h2>
          {hidden > 0 && (
            <button type="button" onClick={() => setShowPassed(true)} className="text-[13px] font-semibold text-[var(--rw-primary)]">
              Show {hidden} earlier {hidden === 1 ? 'stop' : 'stops'}
            </button>
          )}
        </div>
        <ol ref={list} className="mt-2">
          {t.stops.map(([code, arrive, depart], i) => {
            if (i < hidden) return null;
            const first = i === 0;
            const last = i === t.stops.length - 1;
            const planned = first ? depart : arrive;
            const expected = r.times[first ? 1 : 2 * i];
            const gone = i <= passed;
            const call = r.fix?.calls[i];
            const usual = record?.stops[i]?.[0];
            const differs = Math.abs(expected - planned) >= 3 && r.phase !== 'cancelled' && r.phase !== 'unlisted';
            return (
              <li key={i} className="relative pl-7">
                {!last && (
                  <span
                    className="absolute left-[9px] top-[20px] -bottom-[12px] w-[3px]"
                    style={{ backgroundColor: color, opacity: i < passed || (i === passed && !moving) ? 0.3 : 1 }}
                    aria-hidden="true"
                  />
                )}
                <span
                  className="absolute left-[4px] top-[14px] w-[13px] h-[13px] rounded-full border-[3px] bg-[var(--rw-card)]"
                  style={{ borderColor: color, opacity: gone && !(moving && i === r.index) ? 0.45 : 1 }}
                  aria-hidden="true"
                />
                <button type="button" onClick={() => onStation(code)} className="w-full text-left flex items-start justify-between gap-3 rounded-lg px-1.5 py-2 hover:bg-[var(--rw-bg)]">
                  <span className="min-w-0">
                    <span className={`block text-[14px] leading-snug ${gone ? 'text-[var(--rw-muted)]' : 'font-medium'} ${call?.skipped ? 'line-through' : ''}`}>{name(code)}</span>
                    {usual != null && !gone && (
                      <span className="block text-[12px] text-[var(--rw-muted)]">{usual <= 5 ? 'Usually on time' : `Usually ${duration(usual)} late`}</span>
                    )}
                    {call?.platform && <span className="block text-[12px] text-[var(--rw-muted)]">Platform {call.platform}</span>}
                  </span>
                  <span className="shrink-0 text-right tabular-nums">
                    <span className={`block text-[14px] ${gone ? 'text-[var(--rw-muted)]' : 'font-medium'}`}>{clock(planned)}</span>
                    {differs && (
                      <span className={`block text-[12px] ${expected > planned ? 'text-[var(--rw-amber)]' : 'text-[var(--rw-green)]'}`}>
                        {call?.arrived || call?.departed ? 'was' : 'about'} {clock(expected)}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </section>

      {record && record.history.length > 2 && <LastRuns runs={record.history} />}
      <Note>
        Times are in India time. The first time is the timetable, “about” is our estimate. Usual delays are from {shortDate(snapshot.since)} to {shortDate(snapshot.asof)}.
      </Note>
    </div>
  );
};
