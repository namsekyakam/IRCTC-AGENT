import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Train } from './core/catalog.ts';
import { applyArrivals, readArrivals } from './core/arrivals.ts';
import { canReport, runId } from './core/motion.ts';
import type { Fixes } from './core/motion.ts';
import { combineReports, readNetwork } from './core/networkReports.ts';
import type { MapReports } from './core/networkReports.ts';
import { readBoard, request, statusFor, supersedes } from './core/reports.ts';
import type { BoardReport } from './core/reports.ts';
import { applyServiceCalendar } from './core/serviceCalendar.ts';
import { applyChanges, currentCancellations, readChanges } from './core/serviceChanges.ts';
import type { Bulletin } from './core/serviceChanges.ts';
import { stationFixes } from './core/stationFixes.ts';
import { MIN } from './core/time.ts';

/**
 * Live reports from Loko's free service (loko.devh.in), asked for by the visitor's own browser:
 * once when the map opens, then only when they press refresh, open a train or check a station.
 * There is no polling, in line with what Loko allows. When reports are missing the map carries
 * on from the timetable and says so.
 */
export function useReports(ready: boolean, now: number) {
  const [network, setNetwork] = useState<MapReports>();
  const [bulletin, setBulletin] = useState<Bulletin>();
  const [arrivals, setArrivals] = useState<Fixes>();
  const [own, setOwn] = useState<Fixes>({});
  const [loading, setLoading] = useState(false);
  const [checkedAt, setCheckedAt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [checking, setChecking] = useState<string | null>(null);
  const [missing, setMissing] = useState<string | null>(null);

  const last = useRef({ network, bulletin, arrivals });
  last.current = { network, bulletin, arrivals };
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    const results = await Promise.allSettled([
      request('live/map').then((raw) => alive.current && setNetwork(readNetwork(raw, Date.now(), last.current.network))),
      request('live/exceptions?limit=1000').then(
        (raw) => alive.current && setBulletin(readChanges(raw, Date.now(), last.current.bulletin)),
      ),
      request('live/trains?status=arrived').then(
        (raw) => alive.current && setArrivals(readArrivals(raw, Date.now(), last.current.arrivals)),
      ),
    ]);
    if (!alive.current) return;
    setFailed(results[0].status === 'rejected');
    setCheckedAt(Date.now());
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const open = () => {
      if (document.hidden) return;
      document.removeEventListener('visibilitychange', open);
      refresh();
    };
    document.addEventListener('visibilitychange', open);
    open();
    return () => document.removeEventListener('visibilitychange', open);
  }, [ready, refresh]);

  /** Asks for one train's own running status. */
  const checkTrain = useCallback(async (t: Train, day: number) => {
    if (!canReport(t)) return;
    const id = runId(t, day);
    setChecking(id);
    setMissing(null);
    try {
      const fix = await statusFor(t, day);
      if (alive.current) setOwn((old) => (supersedes(old[id], fix) ? { ...old, [id]: fix } : old));
    } catch {
      if (alive.current) setMissing(id);
    } finally {
      if (alive.current) setChecking((c) => (c === id ? null : c));
    }
  }, []);

  /** Asks for a station's live board. */
  const checkStation = useCallback(async (code: string): Promise<BoardReport[]> => {
    const rows = readBoard(await request('station/live', { station: code, hrs: 3 }), code);
    if (alive.current) setOwn((old) => stationFixes(old, code, rows, Date.now()));
    return rows;
  }, []);

  const minute = Math.floor(now / MIN);
  const fixes = useMemo(() => {
    if (!ready) return own;
    const time = minute * MIN;
    const matched = applyArrivals(applyChanges(combineReports(own, network), bulletin, time), arrivals);
    return applyServiceCalendar(matched, bulletin, time);
  }, [ready, own, network, bulletin, arrivals, minute]);
  const cancellations = useMemo(() => currentCancellations(bulletin, minute * MIN), [bulletin, minute]);

  return {
    fixes,
    cancellations,
    refresh,
    loading,
    canRefresh: ready && !loading && now - checkedAt > MIN,
    /** When the live positions were issued, or null when there are none that are recent. */
    liveAt: network && now - network.issued < 30 * MIN ? network.issued : null,
    failed,
    checkTrain,
    checkStation,
    checking,
    missing,
  };
}
