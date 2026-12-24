import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Info, LocateFixed, Loader2, MapPin, Minus, Plus, RefreshCw, Search, Maximize, X } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../components/Toast';
import { haptic } from '../utils/haptics';
import type { MapPick } from '../utils/navigation';
import { groups, name, numbered, point, stations } from './core/catalog.ts';
import type { Point } from './core/catalog.ts';
import { highlights, search, stationMatches } from './core/explore.ts';
import { closestDay, run, runId } from './core/motion.ts';
import type { Run } from './core/motion.ts';
import { dayString, DAY } from './core/time.ts';
import { loadOverview, loadRailmap, railmapReady, snapshot } from './data';
import { NearbyPanel } from './NearbyPanel';
import { clockFor, momentMinutes, Note, Row, TrainBadge } from './parts';
import { Stage } from './stage';
import type { Pick } from './stage';
import { StationPanel } from './StationPanel';
import { TrainPanel } from './TrainPanel';
import { useReports } from './useReports';

interface Props {
  /** What is open on the map: part of the page's address, so back, reload and links work. */
  pick: MapPick;
  onPick: (pick: MapPick) => void;
  onFindSeats: (trainNo: string, from: string, to: string, date: string) => void;
  onLiveStatus: (trainNo: string, trainName: string) => void;
  onSearchFrom: (code: string, stationName: string) => void;
}

const PLURAL = ['Vande Bharat', 'Rajdhani', 'Shatabdi', 'Express', 'Passenger', 'Local', 'Special', 'Parcel'];
const ALL_TYPES = new Set(groups.map((_, i) => i));

const dayOf = (iso?: string) => {
  const d = iso ? Date.parse(iso + 'T00:00:00Z') / DAY : NaN;
  return Number.isInteger(d) ? d : undefined;
};

export const LiveMapView: React.FC<Props> = ({ pick, onPick, onFindSeats, onLiveStatus, onSearchFrom }) => {
  const { isDark, accentColor, use12Hour } = useTheme();
  const { showToast } = useToast();
  const clock = useMemo(() => clockFor(use12Hour), [use12Hour]);

  // --- Loading ---------------------------------------------------------------
  const [ready, setReady] = useState(railmapReady);
  const [progress, setProgress] = useState(0);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    setFailed(false);
    loadRailmap(setProgress)
      .then(() => setReady(true))
      .catch(() => setFailed(true));
  }, []);
  useEffect(load, [load]);

  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => !document.hidden && setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const reports = useReports(ready, now);
  const { fixes, checkTrain } = reports;

  // --- What is chosen ----------------------------------------------------------
  const train = ready && pick.train ? numbered.get(pick.train) : undefined;
  const station = ready && pick.station && stations[pick.station] ? pick.station : null;
  const firstFixes = useRef(fixes);
  firstFixes.current = fixes;
  const day = useMemo(
    () => (train ? (dayOf(pick.day) ?? closestDay(train, Date.now(), firstFixes.current)) : 0),
    [train, pick.day],
  );
  const chosen: Run | null = useMemo(
    () => (train ? run(train, day, now, fixes[runId(train, day)]) : null),
    [train, day, now, fixes],
  );
  const spot = useMemo(() => (pick.spot ? { at: pick.spot as Point, km: pick.km ?? 3 } : null), [pick.spot, pick.km]);
  const [aiming, setAiming] = useState(false);
  const [riding, setRiding] = useState(false);
  const [shown, setShown] = useState<Set<number>>(ALL_TYPES);
  const [runs, setRuns] = useState<Run[]>([]);

  const openTrain = useCallback((num: string, d?: number) => {
    haptic('select');
    onPick({ train: num, ...(d !== undefined ? { day: dayString(d) } : {}) });
  }, [onPick]);
  const openStation = useCallback((code: string) => {
    haptic('select');
    onPick({ station: code });
  }, [onPick]);
  const close = () => onPick({});

  // --- The map -------------------------------------------------------------------
  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const [mapFailed, setMapFailed] = useState(false);
  const act = useRef<(p: Pick) => void>(() => {});
  act.current = (p) => {
    if (aiming || (spot && 'place' in p)) {
      const at = 'place' in p ? p.place : 'station' in p ? point(p.station) : p.train.position;
      setAiming(false);
      onPick({ spot: [Number(at[0].toFixed(4)), Number(at[1].toFixed(4))], km: spot?.km ?? 3 });
    } else if ('train' in p) openTrain(p.train.train.num, p.train.day);
    else if ('station' in p) openStation(p.station);
  };
  useEffect(() => {
    if (!box.current) return;
    let made: Stage;
    try {
      made = new Stage(box.current, {
        dark: isDark,
        accent: accentColor,
        overview: null,
        onPick: (p) => act.current(p),
        onLeaveRide: () => setRiding(false),
        onRuns: setRuns,
      });
    } catch {
      setMapFailed(true);
      return;
    }
    stage.current = made;
    loadOverview().then((o) => stage.current === made && made.setOverview(o)).catch(() => {});
    return () => {
      stage.current = null;
      made.destroy();
    };
    // The look is updated below without rebuilding the map.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => stage.current?.setLook(isDark, accentColor), [isDark, accentColor]);
  useEffect(() => {
    if (ready) stage.current?.start();
  }, [ready]);

  // --- Panel: a side card on computers, a sheet from the bottom on phones ----------
  const anything = !!(train || station || spot);
  const [tall, setTall] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const pickKey = [pick.train, pick.day, pick.station, pick.spot?.join()].join('|');
  useEffect(() => {
    scroller.current?.scrollTo(0, 0);
    setRiding(false);
    setTall(false);
  }, [pickKey]);
  const fitPanel = useCallback(() => {
    const p = panel.current;
    const b = box.current;
    if (!p || !b) return;
    const phone = window.matchMedia('(max-width: 767px)').matches;
    stage.current?.setPadding(
      phone ? { top: 64, bottom: Math.min(p.offsetHeight, b.clientHeight * 0.5), left: 0, right: 0 } : { top: 0, bottom: 0, left: p.offsetWidth + 16, right: 0 },
    );
  }, []);

  useEffect(() => {
    fitPanel();
    stage.current?.setScene({ fixes, shown, train: chosen, station, spot });
    // `chosen` changes every second; the map moves the train itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, fixes, shown, chosen?.id, station, spot, fitPanel]);
  useEffect(() => {
    if (!ready) return;
    fitPanel();
    if (chosen) stage.current?.showTrain(chosen);
    else if (station) stage.current?.showPlace(point(station), 11.5);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, chosen?.id, station]);
  useEffect(() => {
    if (ready && spot) stage.current?.showPlace(spot.at, spot.km <= 1 ? 13.5 : spot.km <= 3 ? 12 : 10.3);
  }, [ready, spot]);
  useEffect(() => {
    if (chosen && train) checkTrain(train, day);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosen?.id, checkTrain]);
  const ride = (on: boolean) => {
    haptic('tap');
    if (on) setTall(false);
    setRiding(on);
  };
  useEffect(() => {
    fitPanel();
    stage.current?.ride(riding);
  }, [riding, fitPanel]);

  // --- Location ----------------------------------------------------------------
  const [locating, setLocating] = useState(false);
  const locate = () => {
    haptic('tap');
    if (!navigator.geolocation) {
      setAiming(true);
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        if (coords.latitude < 6 || coords.latitude > 37.5 || coords.longitude < 67 || coords.longitude > 98) {
          showToast('You seem to be outside India. Tap a spot on the map instead.', 'info');
          setAiming(true);
          return;
        }
        onPick({ spot: [Number(coords.longitude.toFixed(4)), Number(coords.latitude.toFixed(4))], km: 3 });
      },
      () => {
        setLocating(false);
        showToast("Couldn't get your location. Tap a spot on the map instead.", 'info');
        setAiming(true);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    );
  };

  // --- Search -------------------------------------------------------------------
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const running = useMemo(() => new Set(runs.map((r) => r.train.num)), [runs]);
  const found = useMemo(() => {
    if (!ready || query.trim().length < 2) return null;
    return { trains: search(query, running, 7), stations: stationMatches(query, 5) };
    // The list of running trains only affects the order.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, query]);
  const choose = (go: () => void) => {
    setQuery('');
    setOpen(false);
    input.current?.blur();
    go();
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const exact = found?.trains.find((t) => t.num === query.trim());
    if (exact) choose(() => openTrain(exact.num));
    else if (found?.stations.length && !/^\d/.test(query.trim())) choose(() => openStation(found.stations[0]));
    else if (found?.trains.length) choose(() => openTrain(found.trains[0].num));
  };

  // --- Overview panel --------------------------------------------------------------
  const counts = useMemo(() => {
    const c = groups.map(() => 0);
    runs.forEach((r) => c[r.train.group]++);
    return c;
  }, [runs]);
  const [picks, setPicks] = useState<Run[]>([]);
  const havePicks = picks.length > 0;
  useEffect(() => {
    if (!havePicks && runs.length) setPicks(highlights(runs).slice(0, 6));
  }, [havePicks, runs]);
  const toggleType = (i: number) => {
    haptic('select');
    setShown((old) => {
      if (old.size === ALL_TYPES.size) return new Set([i]);
      const next = new Set(old);
      if (!next.delete(i)) next.add(i);
      return next.size ? next : ALL_TYPES;
    });
  };
  const [aboutOpen, setAboutOpen] = useState(false);

  const overview = (
    <div className="space-y-4">
      <div>
        <h1 className="text-[18px] font-bold leading-tight">
          {ready && runs.length ? (
            <>
              <span className="tabular-nums">{runs.length.toLocaleString('en-IN')}</span> trains running now
            </>
          ) : (
            'Live train map'
          )}
        </h1>
        <div className="mt-1 flex items-center justify-between gap-3 text-[13px] text-[var(--rw-muted)]">
          <span className="inline-flex items-center gap-2">
            {reports.liveAt && <span className="rw-live-dot shrink-0" aria-hidden="true" />}
            {reports.loading ? 'Getting live reports…' : reports.liveAt ? `Live reports from ${clock(momentMinutes(reports.liveAt))}` : reports.failed ? 'Live reports unavailable, showing the timetable' : 'Estimated from the timetable'}
          </span>
          {ready && !reports.loading && (
            <button
              type="button"
              onClick={() => {
                haptic('tap');
                if (reports.canRefresh) reports.refresh();
                else showToast('Checked less than a minute ago.', 'info');
              }}
              className="shrink-0 inline-flex items-center gap-1 font-semibold text-[var(--rw-primary)]"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" /> Refresh
            </button>
          )}
        </div>
      </div>

      <button type="button" onClick={locate} disabled={!ready || locating} className="rw-btn-primary w-full justify-center disabled:opacity-60">
        {locating ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <LocateFixed className="w-4 h-4" aria-hidden="true" />}
        What just passed me?
      </button>

      <section>
        <h2 className="text-[15px] font-semibold">Show</h2>
        <div role="group" aria-label="Train types" className="mt-2 flex flex-wrap gap-1.5">
          {groups.map((g, i) => {
            const on = shown.has(i);
            return (
              <button
                key={g.name}
                type="button"
                aria-pressed={on}
                onClick={() => toggleType(i)}
                className={`m-press h-8 px-2.5 rounded-full border text-[13px] inline-flex items-center gap-1.5 ${on ? 'border-[var(--rw-border)] bg-[var(--rw-card)]' : 'border-transparent bg-[var(--rw-chip)] text-[var(--rw-muted)]'}`}
              >
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: g.color, opacity: on ? 1 : 0.35 }} aria-hidden="true" />
                {PLURAL[i]}
                {counts[i] > 0 && <span className="text-[var(--rw-muted)] tabular-nums">{counts[i]}</span>}
              </button>
            );
          })}
        </div>
      </section>

      {picks.length > 0 && (
        <section>
          <h2 className="text-[15px] font-semibold">On the move now</h2>
          <ul className="mt-1 -mx-2.5">
            {picks.map((r) => (
              <li key={r.id}>
                <Row onClick={() => openTrain(r.train.num, r.day)} left={<TrainBadge train={r.train} />} title={r.train.name} sub={`${r.train.from} to ${r.train.to}`} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <button type="button" aria-expanded={aboutOpen} onClick={() => setAboutOpen(!aboutOpen)} className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--rw-primary)]">
          <Info className="w-4 h-4" aria-hidden="true" /> About this map
        </button>
        {aboutOpen && (
          <div className="mt-2 space-y-2 text-[13px] leading-relaxed text-[var(--rw-muted)] [&_a]:text-[var(--rw-primary)] [&_a]:underline">
            <p>
              Trains move along their real tracks using the timetable of {snapshot.asof.split('-').reverse().join('-')}, their usual delays and live reports where there are any. A train can be ahead of or behind its dot, and new or
              cancelled trains can be missed. Check the <a href="https://enquiry.indianrail.gov.in/mntes/" target="_blank" rel="noopener noreferrer">official running status</a> before you travel.
            </p>
            <p>
              Built with code from <a href="https://github.com/CodeSarthak/trainradar" target="_blank" rel="noopener noreferrer">TrainRadar</a> by Sarthak Aggarwal (MIT licence). Timetable and delay records from{' '}
              <a href="https://huggingface.co/datasets/pjay-in/indian-railways-delays" target="_blank" rel="noopener noreferrer">pjay-in</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>, adapted) and{' '}
              <a href="https://github.com/reclaimchennai/India_GTFS" target="_blank" rel="noopener noreferrer">India GTFS</a>, including Mumbai locals by Amogh Lele. Stations and tracks ©{' '}
              <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>, under the{' '}
              <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener noreferrer">Open Database License</a>;{' '}
              <a href="https://github.com/namsekyakam/IRCTC-AGENT/tree/main/backend/app/data/railmap" target="_blank" rel="noopener noreferrer">download our copy</a>. Street map by{' '}
              <a href="https://openfreemap.org" target="_blank" rel="noopener noreferrer">OpenFreeMap</a>. Live reports by <a href="https://loko.devh.in" target="_blank" rel="noopener noreferrer">Loko</a>. Land outline from Natural Earth.
            </p>
          </div>
        )}
      </section>
    </div>
  );

  const missing = ready && ((pick.train && !train) || (pick.station && !station));
  const body = chosen ? (
    <TrainPanel
      key={chosen.train.num}
      run={chosen}
      now={now}
      clock={clock}
      riding={riding}
      checking={reports.checking === chosen.id}
      onRide={ride}
      onCheck={() => checkTrain(chosen.train, chosen.day)}
      onDay={(d) => openTrain(chosen.train.num, d)}
      onStation={openStation}
      onFindSeats={(from, to, date) => onFindSeats(chosen.train.num, from, to, date)}
      onLiveStatus={() => onLiveStatus(chosen.train.num, chosen.train.name)}
      onClose={close}
    />
  ) : station ? (
    <StationPanel
      key={station}
      code={station}
      now={now}
      clock={clock}
      fixes={fixes}
      cancellations={reports.cancellations}
      onCheck={reports.checkStation}
      onTrain={openTrain}
      onSearchFrom={(code) => onSearchFrom(code, name(code))}
      onClose={close}
    />
  ) : spot && ready ? (
    <NearbyPanel at={spot.at} km={spot.km} now={now} clock={clock} fixes={fixes} onKm={(km) => onPick({ spot: spot.at, km })} onTrain={openTrain} onStation={openStation} onClose={close} />
  ) : missing ? (
    <div className="space-y-3">
      <p className="text-[15px] font-semibold">{pick.train ? `Train ${pick.train}` : `Station ${pick.station}`} isn't on the map</p>
      <Note>It may be new or run only on special dates.</Note>
      <div className="flex flex-wrap gap-2">
        {pick.train && (
          <button type="button" onClick={() => onLiveStatus(pick.train!, `Train ${pick.train}`)} className="rw-btn-primary">
            See its live status
          </button>
        )}
        <button type="button" onClick={close} className="rw-btn-ghost !h-10">
          Show all trains
        </button>
      </div>
    </div>
  ) : (
    overview
  );

  const mapButton =
    'm-press w-10 h-10 rounded-xl bg-[var(--rw-card)] text-[var(--rw-text)] border border-[var(--rw-border)] shadow-[0_4px_14px_rgba(15,23,42,0.14)] flex items-center justify-center hover:text-[var(--rw-primary)]';

  return (
    <div className="lm relative flex-1 min-h-0 overflow-hidden">
      <div ref={box} className="w-full h-full" role="application" aria-label="Map of trains running in India" />

      {mapFailed && (
        <p className="absolute inset-x-0 top-1/3 px-8 text-center text-[15px] text-[var(--rw-muted)] md:pl-[400px]">
          This browser can't draw the map. You can still search a train or a station here.
        </p>
      )}

      {!ready && (
        <div role="status" className="absolute z-10 left-1/2 top-[42%] md:left-[calc(50%+190px)] -translate-x-1/2 -translate-y-1/2 w-[260px] rounded-2xl bg-[var(--rw-card)] border border-[var(--rw-border)] shadow-xl p-4 text-center">
          {failed ? (
            <>
              <p className="text-[14px] font-semibold">The trains didn't load</p>
              <button type="button" onClick={load} className="rw-btn-primary mt-3">
                Try again
              </button>
            </>
          ) : (
            <>
              <p className="text-[14px] font-semibold">Putting the trains on the map</p>
              <div className="mt-3 h-1.5 rounded-full bg-[var(--rw-chip)] overflow-hidden">
                <div className="h-full w-full rounded-full bg-[var(--rw-primary)] origin-left transition-transform duration-200" style={{ transform: `scaleX(${Math.max(0.04, progress)})` }} />
              </div>
              <p className="mt-2 text-[12.5px] text-[var(--rw-muted)]">Only the first visit takes a moment.</p>
            </>
          )}
        </div>
      )}

      {/* Search: over the map on phones, above the panel on computers */}
      <div className={`lm-search absolute z-30 left-3 right-3 top-3 md:left-4 md:right-auto md:top-4 md:w-[368px] ${riding ? 'max-md:hidden' : ''}`}>
        <form onSubmit={submit} role="search" className="relative">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--rw-muted)] pointer-events-none" aria-hidden="true" />
          <input
            ref={input}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={(e) => e.key === 'Escape' && (setOpen(false), input.current?.blur())}
            placeholder="Train number, name or station"
            aria-label="Find a train or station on the map"
            autoComplete="off"
            enterKeyHint="search"
            className="w-full h-12 pl-10 pr-10 rounded-2xl bg-[var(--rw-card)] border border-[var(--rw-border)] text-[16px] md:text-[15px] text-[var(--rw-text)] placeholder:text-[var(--rw-muted)] shadow-[0_6px_20px_rgba(15,23,42,0.14)]"
          />
          {query && (
            <button type="button" aria-label="Clear" onClick={() => { setQuery(''); input.current?.focus(); }} className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-[var(--rw-muted)]">
              <X className="w-4 h-4" />
            </button>
          )}
        </form>
        {open && query.trim().length >= 2 && (
          <div className="m-pop mt-2 max-h-[min(420px,60vh)] overflow-y-auto rounded-2xl bg-[var(--rw-card)] border border-[var(--rw-border)] shadow-xl p-1.5">
            {!found ? (
              <p className="px-3 py-3 text-[14px] text-[var(--rw-muted)]">Still loading the trains…</p>
            ) : found.trains.length + found.stations.length === 0 ? (
              <p className="px-3 py-3 text-[14px] text-[var(--rw-muted)]">No train or station matches “{query.trim()}”.</p>
            ) : (
              (() => {
                const a = found.stations.map((code) => (
                  <Row key={'s' + code} onClick={() => choose(() => openStation(code))} left={<MapPin className="w-4 h-4 shrink-0 text-[var(--rw-primary)]" aria-hidden="true" />} title={name(code)} sub={[code, stations[code][5]].filter(Boolean).join(' · ')} />
                ));
                const b = found.trains.map((t) => (
                  <Row key={'t' + t.num} onClick={() => choose(() => openTrain(t.num))} left={<TrainBadge train={t} />} title={t.name} sub={`${t.from} to ${t.to}`} />
                ));
                return /^\d/.test(query.trim()) ? [...b, ...a] : [...a, ...b];
              })()
            )}
          </div>
        )}
      </div>

      {aiming && (
        <div role="status" className="m-pop absolute z-20 left-1/2 -translate-x-1/2 top-[72px] md:top-4 md:left-[calc(50%+190px)] w-max max-w-[calc(100%-1.5rem)] flex items-center gap-3 pl-4 pr-2 py-2 rounded-full bg-[#1B2942] text-white text-[14px] shadow-lg">
          Tap a spot on the map
          <button type="button" onClick={() => setAiming(false)} className="h-8 px-3 rounded-full bg-white/15 text-[13px] font-semibold">
            Cancel
          </button>
        </div>
      )}

      {/* Map buttons */}
      <div className="absolute z-10 right-3 top-[72px] md:top-4 flex flex-col gap-2">
        <button type="button" onClick={() => stage.current?.zoom(1)} aria-label="Zoom in" className={`${mapButton} max-md:hidden`}><Plus className="w-4 h-4" /></button>
        <button type="button" onClick={() => stage.current?.zoom(-1)} aria-label="Zoom out" className={`${mapButton} max-md:hidden`}><Minus className="w-4 h-4" /></button>
        <button type="button" onClick={() => { setRiding(false); stage.current?.home(); }} aria-label="Show all of India" title="Show all of India" className={mapButton}><Maximize className="w-4 h-4" /></button>
      </div>

      <div
        ref={panel}
        className={`lm-panel absolute z-20 inset-x-0 bottom-0 md:inset-x-auto md:left-4 md:top-[76px] md:bottom-4 md:w-[368px] flex flex-col rounded-t-[22px] md:rounded-[22px] bg-[var(--rw-card)] border border-[var(--rw-border)] shadow-[0_-8px_30px_rgba(15,23,42,0.16)] md:shadow-[0_12px_34px_rgba(15,23,42,0.16)] ${
          tall ? 'max-md:h-[calc(100%-68px)]' : riding ? 'max-md:h-[150px]' : anything ? 'max-md:h-[46%]' : 'max-md:h-[212px]'
        }`}
      >
        <button
          type="button"
          onClick={() => setTall(!tall)}
          aria-label={tall ? 'Show more of the map' : 'Show more details'}
          aria-expanded={tall}
          className="lm-handle md:hidden shrink-0 h-7 w-full flex items-center justify-center text-[var(--rw-muted)]"
          onPointerDown={(e) => {
            const from = e.clientY;
            const target = e.currentTarget;
            target.setPointerCapture(e.pointerId);
            const end = (up: PointerEvent) => {
              target.removeEventListener('pointerup', end);
              const moved = up.clientY - from;
              if (Math.abs(moved) > 24) {
                setTall(moved < 0);
                target.addEventListener('click', (c) => c.stopImmediatePropagation(), { once: true, capture: true });
              }
            };
            target.addEventListener('pointerup', end);
          }}
        >
          {tall ? <ChevronDown className="w-5 h-5" /> : <ChevronUp className="w-5 h-5" />}
        </button>
        <div ref={scroller} className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 pb-5 md:pt-4">
          {body}
        </div>
      </div>
    </div>
  );
};

export default LiveMapView;
