import React, { useMemo, useState } from 'react';
import { Loader2, RefreshCw, Search } from 'lucide-react';
import { name, stationRole, stations } from './core/catalog.ts';
import { stationEvents } from './core/board.ts';
import type { BoardFilter } from './core/board.ts';
import type { Fixes } from './core/motion.ts';
import type { BoardReport } from './core/reports.ts';
import type { Cancellations } from './core/serviceChanges.ts';
import { MIN } from './core/time.ts';
import { Chips, momentMinutes, Note, PanelHead, Row } from './parts';
import type { Clock } from './parts';

interface Props {
  code: string;
  now: number;
  clock: Clock;
  fixes: Fixes;
  cancellations: Cancellations;
  onCheck: (code: string) => Promise<BoardReport[]>;
  onTrain: (num: string, day: number) => void;
  onSearchFrom: (code: string) => void;
  onClose: () => void;
}

const FILTERS = [
  ['depart', 'Departures'],
  ['arrive', 'Arrivals'],
  ['pass', 'Passing through'],
] as const satisfies readonly (readonly [BoardFilter, string])[];

export const StationPanel: React.FC<Props> = ({ code, now, clock, fixes, cancellations, onCheck, onTrain, onSearchFrom, onClose }) => {
  const [filter, setFilter] = useState<BoardFilter>('depart');
  const [limit, setLimit] = useState(15);
  const [live, setLive] = useState<{ at: number; rows: BoardReport[] } | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'failed'>('idle');
  const station = stations[code];
  const slot = Math.floor(now / (20 * 1000));
  const rows = useMemo(
    () => stationEvents(code, slot * 20 * 1000, fixes, filter, live && now - live.at < 15 * MIN ? live.rows : [], cancellations),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [code, slot, fixes, filter, live, cancellations],
  );
  const check = async () => {
    setState('loading');
    try {
      setLive({ at: Date.now(), rows: await onCheck(code) });
      setState('idle');
    } catch {
      setState('failed');
    }
  };
  return (
    <div className="space-y-4">
      <PanelHead title={name(code)} sub={[code, stationRole(code), station[5]].filter(Boolean).join(' · ')} onClose={onClose} />
      <button type="button" onClick={() => onSearchFrom(code)} className="rw-btn-primary w-full justify-center">
        <Search className="w-4 h-4" aria-hidden="true" /> Search trains from here
      </button>
      <Chips label="Which trains" options={FILTERS} value={filter} onChange={(v) => { setFilter(v); setLimit(15); }} />
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-semibold">Next 3 hours</h2>
        <button
          type="button"
          onClick={check}
          disabled={state === 'loading' || (!!live && now - live.at < MIN)}
          className="inline-flex items-center gap-1 text-[13px] font-semibold text-[var(--rw-primary)] disabled:opacity-60"
        >
          {state === 'loading' ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />}
          {live ? `Checked ${clock(momentMinutes(live.at))}` : 'Check live times'}
        </button>
      </div>
      {state === 'failed' && <Note>Live times aren't available right now. These are from the timetable and usual delays.</Note>}
      {rows.length === 0 ? (
        <Note>{filter === 'pass' ? 'No trains pass without stopping here in the next 3 hours.' : 'No trains here in the next 3 hours.'}</Note>
      ) : (
        <ul className="-mx-2.5">
          {rows.slice(0, limit).map((e) => {
            const late = e.delay !== undefined && Math.abs(e.delay) >= 3 ? `${Math.abs(e.delay)} min ${e.delay > 0 ? 'late' : 'early'}` : e.delay !== undefined ? 'On time' : '';
            return (
              <li key={e.id}>
                <Row
                  onClick={() => e.train && e.day !== undefined && onTrain(e.num, e.day)}
                  left={
                    <span className="w-[62px] shrink-0 tabular-nums">
                      <span className={`block text-[14px] font-bold ${e.cancelled ? 'line-through text-[var(--rw-muted)]' : ''}`}>{clock(momentMinutes(e.at))}</span>
                      {late && <span className={`block text-[11.5px] leading-tight ${e.delay! >= 3 ? 'text-[var(--rw-amber)]' : 'text-[var(--rw-green)]'}`}>{late}</span>}
                    </span>
                  }
                  title={e.title}
                  sub={
                    <>
                      {e.num} {e.route}
                      {e.platform && ` · Platform ${e.platform}`}
                      {(e.cancelled || e.advisory) && <span className="font-semibold text-[var(--rw-red)]"> · {e.cancelled ? 'Cancelled' : e.advisory}</span>}
                    </>
                  }
                />
              </li>
            );
          })}
        </ul>
      )}
      {rows.length > limit && (
        <button type="button" onClick={() => setLimit(limit + 15)} className="rw-btn-ghost w-full justify-center">
          Show more
        </button>
      )}
    </div>
  );
};
