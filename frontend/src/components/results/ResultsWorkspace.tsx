import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, X, RefreshCw, AlertCircle, ChevronDown, Check, TrainFront, Route } from 'lucide-react';
import { haptic } from '../../utils/haptics';
import type { MultiDateItem, RouteItinerary, StationItem, TrainBusChecked, TrainBusJourney } from '../../types';
import { getMultiDateAvailability, getTrainBus, searchStations } from '../../services/api';
import type { SearchChecked, ViaChecked } from '../../services/api';
import { IRCTC_QUOTAS } from '../../constants';
import { useTheme } from '../../context/ThemeContext';
import { useOnChange, usePageState } from '../../utils/navigation';
import { formatDisplayTime } from '../../utils/time';
import { ResultCard } from './ResultCard';
import { MixedResultCard } from './MixedResultCard';
import { CoverageNote, IncompleteNotice } from './SearchNotes';
import type { ResultCardHandlers } from './ResultCard';
import { LowestFareBanner, lowestJourney, lowestRoute, showLowestCard } from './LowestFare';
import { AiPicks, mergeAiRoutes, useAiSearch } from './AiPicks';
import { FiltersPanel, DEFAULT_FILTERS, countActiveFilters } from './FiltersPanel';
import { QuickFilters } from './QuickFilters';
import type { ResultFilters } from './FiltersPanel';
import {
  classLabel,
  depSortKey,
  forClass,
  formatDayMonth,
  formatLongDate,
  isChange,
  CHANCE_NOTE,
  legArr,
  legDep,
  parseIso,
  timeAgo,
  toIso,
  weekday,
  withLegDates,
  hasConfirmedSeats,
  prettyStation,
  shortDate,
} from './resultUtils';

type RouteView = 'BEST' | 'CONFIRMED' | 'DIRECT' | 'CHANGE' | 'MORE';
type SortKey = 'SCORE' | 'DEPARTURE' | 'DURATION' | 'FARE';

const STALE_AFTER_MIN = 15;
const MAX_COMPARE = 4;
const PAGE = 12;

interface ResultsWorkspaceProps extends ResultCardHandlers {
  fromStation: StationItem | null;
  toStation: StationItem | null;
  journeyDate: string; // YYYY-MM-DD
  searchClass: string;
  quota: string;
  routes: RouteItinerary[];
  isSearching: boolean;
  searchStatusText: string;
  fetchedAt: string | null;
  /** What the normal search checked (the via search passes viaChecked). */
  checked?: SearchChecked | null;
  /** The server can also run an AI check of this search. */
  hasAi?: boolean;
  searchError: string | null;
  editOpen: boolean;
  onEditSearch: () => void;
  editPanel: React.ReactNode;
  onSelectDate: (iso: string) => void;
  onRefresh: () => void;
  /** Via station search: every option goes through this station. */
  viaStation?: StationItem | null;
  /** The traveller picked "City - All Stations": any station of that city will do. */
  viaWholeCity?: boolean;
  viaChecked?: ViaChecked | null;
  /** Opens the normal search for the same trip, when nothing works through the chosen station. */
  onSearchAnyStation?: () => void;
}

// ---------------------------------------------------------------------------
// Date selector: five dates around the selected one. Availability summaries are
// shown only when the backend returns them for that date.
// ---------------------------------------------------------------------------
const DateSelector: React.FC<{
  fromCode: string;
  toCode: string;
  selected: string;
  quota: string;
  disabled: boolean;
  onSelect: (iso: string) => void;
  /** The summaries count direct trains, which a via station search doesn't show. */
  hideSummaries?: boolean;
}> = ({ fromCode, toCode, selected, quota, disabled, onSelect, hideSummaries = false }) => {
  const [summaries, setSummaries] = useState<Record<string, MultiDateItem>>({});

  const dates = useMemo(() => {
    const sel = parseIso(selected) || new Date();
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const start = new Date(sel);
    start.setDate(start.getDate() - 2);
    if (start < today) start.setTime(today.getTime());
    return Array.from({ length: 5 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return toIso(d);
    });
  }, [selected]);

  useEffect(() => {
    let cancelled = false;
    setSummaries({});
    if (hideSummaries) return;
    const startIso = dates[0];
    const p = startIso.split('-');
    getMultiDateAvailability(fromCode, toCode, `${p[2]}-${p[1]}-${p[0]}`, 5, quota)
      .then((res) => {
        if (cancelled) return;
        const map: Record<string, MultiDateItem> = {};
        (res.dates || []).forEach((d) => (map[d.iso_date] = d));
        setSummaries(map);
      })
      .catch(() => {
        /* Summaries are optional; dates still work without them. */
      });
    return () => {
      cancelled = true;
    };
  }, [fromCode, toCode, quota, dates, hideSummaries]);

  const summaryText = (d?: MultiDateItem): string | null => {
    if (!d) return null;
    if (d.unknown) return "Couldn't check";
    if (d.total_direct_trains === 0) return 'No direct trains';
    if (d.confirmed_trains > 0) return `${d.confirmed_trains} direct with seats`;
    if (d.rac_trains > 0) return `RAC on ${d.rac_trains} direct`;
    return 'Direct: waitlist or closed';
  };

  return (
    <div className="rounded-[18px] border border-[var(--rw-border)] bg-[var(--rw-card)] p-2.5 sm:p-3">
      <div role="radiogroup" aria-label="Journey date" className="flex gap-2 sm:gap-2.5 overflow-x-auto no-scrollbar">
        {dates.map((iso) => {
          const isSel = iso === selected;
          const sum = summaries[iso];
          const text = summaryText(sum);
          return (
            <button
              key={iso}
              type="button"
              role="radio"
              aria-checked={isSel}
              disabled={disabled && !isSel}
              onClick={() => !isSel && onSelect(iso)}
              className={`flex-1 min-w-[132px] text-left rounded-xl border px-3.5 py-2.5 transition-colors ${
                isSel
                  ? 'border-[var(--rw-primary)] border-2 bg-[var(--rw-primary-soft)]'
                  : 'border-[var(--rw-border)] hover:border-[var(--rw-primary)] disabled:opacity-60'
              }`}
            >
              <span className="flex items-center justify-between gap-2">
                <span className={`text-[12px] ${isSel ? 'text-[var(--rw-primary)]' : 'text-[var(--rw-muted)]'}`}>{weekday(iso)}</span>
                <span className={`text-[12px] ${isSel ? 'text-[var(--rw-primary)] font-semibold' : 'text-[var(--rw-muted)]'}`}>
                  {isSel ? 'Selected' : 'View'}
                </span>
              </span>
              <span className={`block text-[17px] font-semibold ${isSel ? 'text-[var(--rw-primary)]' : 'text-[var(--rw-text)]'}`}>{formatDayMonth(iso)}</span>
              {text && (
                <span className="block text-[11px] text-[var(--rw-muted)] mt-0.5 truncate">
                  {text}
                  {sum && sum.lowest_fare > 0 ? ` · from ₹${sum.lowest_fare.toLocaleString('en-IN')}` : ''}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Comparison tray (only shown when two or more options are selected)
// ---------------------------------------------------------------------------
const CompareTray: React.FC<{ items: RouteItinerary[]; onRemove: (id: string) => void; onClear: () => void }> = ({ items, onRemove, onClear }) => {
  const { use12Hour } = useTheme();
  const [open, setOpen] = useState(true);
  const fmt = (t: string) => (t ? formatDisplayTime(t, use12Hour) : 'Not available');

  return (
    <div className="fixed bottom-0 inset-x-0 z-40 px-3 sm:px-6 pb-3 pointer-events-none" role="region" aria-label="Comparison">
      <div className="max-w-[1120px] mx-auto pointer-events-auto rounded-[18px] border border-[var(--rw-border)] bg-[var(--rw-card)] shadow-[0_8px_30px_rgba(27,41,66,0.14)]">
        <div className="flex items-center justify-between gap-3 px-4 py-2.5">
          <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="text-[14px] font-semibold text-[var(--rw-text)]">
            Comparing {items.length} options {open ? '' : '· Show'}
          </button>
          <button type="button" onClick={onClear} className="inline-flex items-center gap-1 text-[13px] text-[var(--rw-muted)] hover:text-[var(--rw-text)] p-1.5" aria-label="Close comparison and clear selection">
            <X className="w-4 h-4" aria-hidden="true" /> Clear
          </button>
        </div>
        {open && (
          <div className="relative overflow-auto border-t border-[var(--rw-border)] max-h-[38vh]">
            <table className="w-full text-[13px] min-w-[560px]">
              <thead>
                <tr className="text-left text-[var(--rw-muted)]">
                  <th scope="col" className="font-medium px-4 py-2">Option</th>
                  <th scope="col" className="font-medium px-2 py-2">Departs</th>
                  <th scope="col" className="font-medium px-2 py-2">Arrives</th>
                  <th scope="col" className="font-medium px-2 py-2">Duration</th>
                  <th scope="col" className="font-medium px-2 py-2">Changes</th>
                  <th scope="col" className="font-medium px-2 py-2">Fare from</th>
                  <th scope="col" className="px-2 py-2"><span className="sr-only">Remove</span></th>
                </tr>
              </thead>
              <tbody>
                {items.map((it) => {
                  const first = it.legs[0];
                  const last = it.legs[it.legs.length - 1];
                  return (
                    <tr key={it.id} className="border-t border-[var(--rw-border)] text-[var(--rw-text)]">
                      <td className="px-4 py-2 font-medium max-w-[220px] truncate">
                        {isChange(it) ? `Via ${first?.to_name || it.hub}` : `${first?.train_name} ${first?.train_no}`}
                      </td>
                      <td className="px-2 py-2 tabular-nums">{first ? `${fmt(legDep(first))} ${first.from}` : 'Not available'}</td>
                      <td className="px-2 py-2 tabular-nums">{last ? `${fmt(legArr(last))} ${last.to}` : 'Not available'}</td>
                      <td className="px-2 py-2">{it.total_duration_str || 'Not available'}</td>
                      <td className="px-2 py-2">{isChange(it) ? `1 change${it.layover_str ? `, ${it.layover_str} wait` : ''}` : 'None'}</td>
                      <td className="px-2 py-2 tabular-nums">{it.best_fare > 0 ? `₹${it.best_fare.toLocaleString('en-IN')}` : 'Not available'}</td>
                      <td className="px-2 py-2 text-right">
                        <button type="button" onClick={() => onRemove(it.id)} className="p-1 text-[var(--rw-muted)] hover:text-[var(--rw-text)]" aria-label="Remove from comparison">
                          <X className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

interface MoreJourneys {
  key: string;
  loading: boolean;
  journeys: TrainBusJourney[];
  checked?: TrainBusChecked;
  error?: string;
}

// ---------------------------------------------------------------------------
// Main results workspace
// ---------------------------------------------------------------------------
export const ResultsWorkspace: React.FC<ResultsWorkspaceProps> = (props) => {
  const {
    fromStation,
    toStation,
    journeyDate,
    searchClass,
    quota,
    routes: searchedRoutes,
    isSearching,
    searchStatusText,
    fetchedAt,
    checked = null,
    hasAi = false,
    searchError,
    editOpen,
    onEditSearch,
    editPanel,
    onSelectDate,
    onRefresh,
    viaStation = null,
    viaWholeCity = false,
    viaChecked = null,
    onSearchAnyStation,
    ...handlers
  } = props;

  const [view, setView] = usePageState<RouteView>('view', 'BEST');
  const [sortBy, setSortBy] = usePageState<SortKey>('sort', 'SCORE');
  const [filters, setFilters] = usePageState<ResultFilters>('filters', { ...DEFAULT_FILTERS, travelClass: searchClass });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [expandedId, setExpandedId] = usePageState<string | null>('expanded', null);
  const [visible, setVisible] = usePageState('visible', PAGE);
  const [now, setNow] = useState(() => Date.now());
  const [stationNames, setStationNames] = useState<Record<string, string>>({});
  // Journeys with 2 to 4 changes, every train confirmed. Fetched only when the person asks
  // for 3 or more trains, because it runs many more live seat searches.
  const [savedMore, setSavedMore] = usePageState<MoreJourneys | null>('more', null);
  const [more, setMore] = useState<MoreJourneys | null>(savedMore);
  useEffect(() => {
    if (more && !more.loading && !more.error) setSavedMore(more);
  }, [more, setSavedMore]);

  // The AI looks at more stations and picks journeys, after the normal results are on screen.
  const ai = useAiSearch({
    from: fromStation?.code,
    to: toStation?.code,
    date: journeyDate,
    quota,
    travelClass: filters.travelClass,
    fetchedAt,
    ready: hasAi && !viaStation && !isSearching && !searchError && !!fetchedAt,
  });
  const rawRoutes = useMemo(() => mergeAiRoutes(searchedRoutes, ai.found), [searchedRoutes, ai.found]);

  // Older API responses don't carry station names. Look up any missing ones by code.
  useEffect(() => {
    const missing = new Set<string>();
    rawRoutes.forEach((r) =>
      r.legs.forEach((l) => {
        if (!l.from_name && !stationNames[l.from]) missing.add(l.from);
        if (!l.to_name && !stationNames[l.to]) missing.add(l.to);
      })
    );
    if (missing.size === 0) return;
    let cancelled = false;
    Promise.all(
      Array.from(missing)
        .slice(0, 40)
        .map((code) =>
          searchStations(code)
            .then((list) => [code, list.find((x) => x.code.toUpperCase() === code.toUpperCase())?.name] as const)
            .catch(() => [code, undefined] as const)
        )
    ).then((pairs) => {
      if (cancelled) return;
      const add: Record<string, string> = {};
      pairs.forEach(([c, n]) => {
        if (n) add[c] = n;
      });
      if (Object.keys(add).length) setStationNames((m) => ({ ...m, ...add }));
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rawRoutes]);

  // Routes with dates and station names filled in where the API left them out.
  const routes = useMemo(
    () =>
      rawRoutes.map((r) => {
        const withDates = withLegDates(r, journeyDate);
        return {
          ...withDates,
          legs: withDates.legs.map((l) => ({
            ...l,
            from_name: l.from_name || stationNames[l.from] || null,
            to_name: l.to_name || stationNames[l.to] || null,
          })),
        };
      }),
    [rawRoutes, journeyDate, stationNames]
  );

  // Keep the class filter in step with the class chosen in the search.
  useOnChange(() => {
    setFilters((f) => ({ ...f, travelClass: searchClass }));
  }, [searchClass]);

  // New results: clear selections that refer to old options.
  useOnChange(() => {
    setCompareIds([]);
    setExpandedId(null);
    setVisible(PAGE);
  }, [searchedRoutes]);

  useOnChange(() => {
    setVisible(PAGE);
  }, [view, sortBy, filters]);

  // Re-render the freshness label every 30 seconds.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => setNow(Date.now()), [fetchedAt]);

  const moreKey = fromStation && toStation ? `${fromStation.code}|${toStation.code}|${journeyDate}|${quota}|${viaStation ? `${viaStation.code}|${viaWholeCity}` : ''}` : '';
  const wantMore = filters.maxLegs >= 3 && !isSearching && !!moreKey;
  useEffect(() => {
    if (!wantMore || (more && more.key === moreKey && !more.error)) return;
    const key = moreKey;
    setMore({ key, loading: true, journeys: [] });
    getTrainBus(fromStation!.code, toStation!.code, journeyDate, 'trains', 5, quota, viaStation ? { code: viaStation.code, wholeCity: viaWholeCity } : undefined)
      .then((r) => setMore((m) => (m && m.key === key ? { key, loading: false, journeys: r.journeys || [], checked: r.checked } : m)))
      .catch((e: unknown) =>
        setMore((m) => (m && m.key === key ? { key, loading: false, journeys: [], error: e instanceof Error ? e.message : 'Search failed' } : m))
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantMore, moreKey]);

  // Every confirmed journey with 2 or more trains, so the tab holds the cheap two-train ones too.
  const moreJourneys = useMemo(() => {
    if (filters.maxLegs < 3 || !more || more.key !== moreKey) return [];
    const q = filters.trainText.toLowerCase().trim();
    return more.journeys.filter((j) => {
      if (j.leg_count > filters.maxLegs) return false;
      if (filters.departure !== 'ALL') {
        const h = parseInt(j.dep.slice(11, 13), 10);
        if (filters.departure === 'MORNING' && (h < 4 || h >= 12)) return false;
        if (filters.departure === 'AFTERNOON' && (h < 12 || h >= 17)) return false;
        if (filters.departure === 'NIGHT' && h < 17 && h >= 4) return false;
      }
      if (filters.maxDurationHours > 0 && j.total_minutes > filters.maxDurationHours * 60) return false;
      if (q && !j.legs.some((l) => l.mode === 'train' && (l.train_no.toLowerCase().includes(q) || l.train_name.toLowerCase().includes(q)))) return false;
      return true;
    }).sort((a, b) =>
      sortBy === 'DURATION'
        ? a.total_minutes - b.total_minutes
        : sortBy === 'FARE'
        ? (a.train_fare || 1e9) - (b.train_fare || 1e9)
        : sortBy === 'DEPARTURE'
        ? a.dep.localeCompare(b.dep)
        : a.rank - b.rank
    );
  }, [more, moreKey, filters, sortBy]);
  // How many of them the normal results don't already have.
  const extraCount = useMemo(() => {
    const known = new Set(routes.filter(hasConfirmedSeats).map((r) => r.legs.map((l) => l.train_no).join('>')));
    return moreJourneys.filter((j) => !known.has(j.legs.map((l) => (l.mode === 'train' ? l.train_no : '')).join('>'))).length;
  }, [moreJourneys, routes]);
  const moreLoading = filters.maxLegs >= 3 && (!more || more.key !== moreKey || more.loading);

  // Filters apply straight away. Asking for 3 or more trains opens their tab, where the
  // longer search shows its progress and then its results.
  const applyFilters = (f: ResultFilters) => {
    if (f.maxLegs >= 3 && filters.maxLegs < 3) setView('MORE');
    setFilters(f);
  };

  const tryMoreTrains = () => {
    setFilters((f) => ({ ...f, maxLegs: 5 }));
    setView('MORE');
  };

  // Leaving "3 or more trains" while on its tab: go back to the best options.
  useEffect(() => {
    if (filters.maxLegs < 3 && view === 'MORE') setView('BEST');
  }, [filters.maxLegs, view, setView]);

  const hubs = useMemo(() => {
    const m = new Map<string, string | null | undefined>();
    routes.forEach((r) => {
      if (r.type === '1_TRANSFER' && r.hub) m.set(r.hub, r.legs[0]?.to_name);
    });
    return Array.from(m, ([code, name]) => ({ code, name }));
  }, [routes]);

  // Apply panel filters (everything except the Direct / 1 change view).
  const filtered = useMemo(() => {
    const f = filters;
    const q = f.trainText.toLowerCase().trim();
    return routes.map((r) => forClass(r, f.travelClass)).filter((it) => {
      if (!f.includeTicketTricks && it.lifehack_type) return false;
      if (f.onlyAvailable && it.booking_confidence !== 'CONFIRMED') return false;
      if (f.category !== 'ALL') {
        const ok = it.primary_category === f.category || it.legs.some((l) => l.category?.category === f.category);
        if (!ok) return false;
      }
      if (f.hub !== 'ALL' && it.hub !== f.hub) return false;
      if (f.sameStationOnly && it.inter_station_transfer) return false;
      if (f.minLayoverMinutes > 0 && it.type === '1_TRANSFER' && it.layover_minutes < f.minLayoverMinutes) return false;
      if (f.travelClass !== 'ALL' && !it.legs.every((l) => Object.keys(l.seats || {}).includes(f.travelClass))) return false;
      if (f.maxDurationHours > 0 && (!it.total_duration_minutes || it.total_duration_minutes > f.maxDurationHours * 60)) return false;
      if (f.maxFare > 0 && (!(it.best_fare > 0) || it.best_fare > f.maxFare)) return false;
      if (f.departure !== 'ALL' && it.legs[0]) {
        const hour = parseInt(legDep(it.legs[0]).split(':')[0], 10);
        if (!Number.isNaN(hour)) {
          if (f.departure === 'MORNING' && (hour < 4 || hour >= 12)) return false;
          if (f.departure === 'AFTERNOON' && (hour < 12 || hour >= 17)) return false;
          if (f.departure === 'NIGHT' && hour < 17 && hour >= 4) return false;
        }
      }
      if (q && !it.legs.some((l) => l.train_no.toLowerCase().includes(q) || l.train_name.toLowerCase().includes(q))) return false;
      if (f.maxLegs === 1 && isChange(it)) return false;
      return true;
    });
  }, [routes, filters]);

  // The cheapest confirmed journey found, over every tab. The longer search has no class
  // filter, so with a class chosen each list is judged on its own.
  const lowestNormal = useMemo(() => lowestRoute(filtered), [filtered]);
  const lowestMore = useMemo(() => lowestJourney(moreJourneys), [moreJourneys]);
  const classChosen = filters.travelClass !== 'ALL';
  const moreWins = !!lowestMore && (classChosen ? view === 'MORE' : !lowestNormal || lowestMore.fare < lowestNormal.fare);
  const lowest = moreWins ? lowestMore : classChosen && view === 'MORE' ? null : lowestNormal;
  const [jump, setJump] = useState(0);
  const showLowest = () => {
    if (showLowestCard()) return;
    setView(moreWins ? 'MORE' : 'CONFIRMED');
    setSortBy('FARE');
    setJump((n) => n + 1);
  };
  useEffect(() => {
    if (jump) showLowestCard();
  }, [jump]);

  const counts = useMemo(
    () => ({
      BEST: filtered.length,
      CONFIRMED: filtered.filter(hasConfirmedSeats).length,
      DIRECT: filtered.filter((r) => !isChange(r)).length,
      CHANGE: filtered.filter(isChange).length,
      MORE: moreJourneys.length,
    }),
    [filtered, moreJourneys]
  );

  const shown = useMemo(() => {
    const list = filtered.filter((r) =>
      view === 'DIRECT' ? !isChange(r) : view === 'CHANGE' ? isChange(r) : view === 'CONFIRMED' ? hasConfirmedSeats(r) : true
    );
    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sortBy === 'DURATION') return (a.total_duration_minutes || 1e9) - (b.total_duration_minutes || 1e9);
      if (sortBy === 'FARE') return (a.best_fare > 0 ? a.best_fare : 1e9) - (b.best_fare > 0 ? b.best_fare : 1e9);
      if (sortBy === 'DEPARTURE') return depSortKey(a).localeCompare(depSortKey(b));
      return a.rank - b.rank;
    });
    return sorted;
  }, [filtered, view, sortBy]);

  // Journeys the class filter alone removes, because one of the trains doesn't have that class.
  const withoutClass =
    filters.travelClass === 'ALL' ? 0 : routes.filter((r) => !r.legs.every((l) => filters.travelClass in (l.seats || {}))).length;

  const activeFilterCount = countActiveFilters(filters, searchClass);
  const compareItems = compareIds.map((id) => routes.find((r) => r.id === id)).filter(Boolean) as RouteItinerary[];

  const toggleCompare = useCallback((id: string) => {
    setCompareIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : ids.length >= MAX_COMPARE ? ids : [...ids, id]));
  }, []);

  const fetchedMs = fetchedAt ? Date.parse(fetchedAt) : NaN;
  const isStale = !Number.isNaN(fetchedMs) && now - fetchedMs > STALE_AFTER_MIN * 60000;
  const freshness = timeAgo(fetchedAt, now);

  const quotaName = IRCTC_QUOTAS.find((q) => q.code === quota)?.label.replace(/\s*\(.*\)$/, '').replace(/\s+Quota$/i, '') || quota;
  const routeLine = `${prettyStation(fromStation?.name) || fromStation?.code || ''} → ${prettyStation(toStation?.name) || toStation?.code || ''}`;
  const viaName = viaStation ? prettyStation(viaStation.name) || viaStation.code : '';

  const segBtn = (id: RouteView, label: string) => (
    <button
      key={id}
      type="button"
      aria-pressed={view === id}
      onClick={() => {
        if (view !== id) haptic('select');
        setView(id);
      }}
      className={`m-press shrink-0 h-10 px-4 sm:px-5 rounded-full border text-[14px] transition-colors inline-flex items-center gap-1.5 ${
        id === 'CONFIRMED'
          ? view === id
            ? 'bg-[var(--rw-green)] border-[var(--rw-green)] text-white font-semibold'
            : 'bg-[var(--rw-green-soft)] border-[var(--rw-green-border)] text-[var(--rw-green)] font-semibold hover:border-[var(--rw-green)]'
          : view === id
          ? 'bg-[var(--rw-primary)] border-[var(--rw-primary)] text-white font-semibold'
          : 'bg-[var(--rw-card)] border-[var(--rw-border)] text-[var(--rw-text)] hover:border-[var(--rw-primary)]'
      }`}
    >
      {id === 'CONFIRMED' && <Check className="w-4 h-4" aria-hidden="true" />}
      {label} · {isSearching || (id === 'MORE' && moreLoading) ? '…' : counts[id]}
    </button>
  );

  const summaryField = ({ label, children, className = '' }: { label: string; children: React.ReactNode; className?: string }) => (
    <div className={`min-w-0 ${className}`}>
      <span className="block text-[13px] text-[var(--rw-muted)] mb-0.5">{label}</span>
      <span className="block text-[15px] sm:text-[16px] font-medium text-[var(--rw-text)] truncate">{children}</span>
    </div>
  );

  const station = ({ s }: { s: StationItem | null }) => (
    <span className="flex items-center gap-2 min-w-0">
      <span className="truncate font-semibold" title={s?.name}>{prettyStation(s?.name) || 'Not set'}</span>
      {s?.code && (
        <span className="shrink-0 text-[12px] font-medium px-2 py-0.5 rounded-full bg-[var(--rw-chip)] text-[var(--rw-muted)]">{s.code}</span>
      )}
    </span>
  );

  const classesInResults = useMemo(() => {
    const order = ['1A', '2A', '3A', '3E', 'SL', 'CC', 'EC', '2S'];
    const found = new Set<string>();
    routes.forEach((r) => r.legs.forEach((l) => Object.keys(l.seats || {}).forEach((c) => found.add(c))));
    return order.filter((c) => found.has(c));
  }, [routes]);
  return (
    <>
    {/* 2. Journey summary on a coloured band (modify-search bar) */}
    <div
      className="no-print"
      style={{ background: 'linear-gradient(180deg, #0e1e54 0%, #1a2d6b 100%)' }}
    >
      <div className="max-w-[1180px] mx-auto px-4 sm:px-6 pt-4 pb-5 sm:pt-5 sm:pb-6">
      <section
        aria-label="Your search"
        className="z-30 rounded-[18px] border border-white/20 bg-[var(--rw-card)] shadow-[0_8px_24px_rgba(5,12,40,0.25)] px-4 sm:px-6 py-3 sm:py-4"
      >
        {editOpen ? (
          <div className="flex items-center justify-between gap-3 mb-4">
            <h2 className="text-[17px] font-bold text-[var(--rw-text)]">Modify search</h2>
            <button
              type="button"
              onClick={onEditSearch}
              aria-label="Close and keep the current search"
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full text-[14px] text-[var(--rw-muted)] hover:text-[var(--rw-text)] hover:bg-[var(--rw-bg)]"
            >
              <X className="w-4 h-4" aria-hidden="true" /> Cancel
            </button>
          </div>
        ) : (
          <>
        {/* Mobile: compact two-line summary */}
        <button
          type="button"
          onClick={onEditSearch}
          aria-expanded={editOpen}
          aria-label={editOpen ? 'Close search editor' : 'Edit search'}
          className="w-full text-left flex items-center justify-between gap-3 md:hidden"
        >
          <div className="min-w-0">
            <p className="text-[15px] font-semibold text-[var(--rw-text)] truncate">
              {fromStation?.code} <ArrowRight className="inline w-3.5 h-3.5 mx-0.5 text-[var(--rw-primary)]" aria-label="to" /> {toStation?.code}
              <span className="font-normal text-[var(--rw-muted)]"> · {viaStation ? `via ${viaName}` : routeLine}</span>
            </p>
            <p className="text-[13px] text-[var(--rw-muted)] truncate">
              {shortDate(journeyDate) || formatLongDate(journeyDate)} · {classLabel(searchClass)} · {quotaName}
            </p>
          </div>
          <span className="rw-btn-secondary shrink-0 w-10 h-10 rounded-xl inline-flex items-center justify-center">
            <ChevronDown className={`w-5 h-5 transition-transform ${editOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
          </span>
        </button>
        {/* Tablet and desktop */}
        <button
          type="button"
          onClick={onEditSearch}
          aria-expanded={editOpen}
          title={editOpen ? 'Close search editor' : 'Click to edit your search'}
          className="w-full text-left hidden md:flex md:flex-wrap lg:flex-nowrap items-center gap-x-6 gap-y-3 rounded-xl hover:bg-[var(--rw-bg)] -mx-2 px-2 py-1 transition-colors"
        >
          {viaStation ? (
            <div className="flex items-start gap-3 min-w-0 flex-[6_1_520px]">
              {[['From', fromStation], ['Via', viaStation], ['To', toStation]].map(([label, s], i) => {
                const stn = s as StationItem | null;
                return (
                  <React.Fragment key={label as string}>
                    {i > 0 && <ArrowRight className="w-5 h-5 shrink-0 mt-6 text-[var(--rw-primary)]" aria-hidden="true" />}
                    <div className="min-w-0 flex-1">
                      <span className="block text-[13px] text-[var(--rw-muted)] mb-0.5">
                        {label as string} · {stn?.code}
                      </span>
                      <span className="block text-[15px] sm:text-[16px] font-semibold leading-snug text-[var(--rw-text)] line-clamp-2">{prettyStation(stn?.name)}</span>
                    </div>
                  </React.Fragment>
                );
              })}
            </div>
          ) : (
          <div className="flex items-center gap-4 min-w-0 flex-[3_1_440px]">
            {summaryField({ label: "From", className: "flex-1", children: <>
              {station({ s: fromStation })}
            </> })}
            <ArrowRight className="w-5 h-5 shrink-0 mt-4 text-[var(--rw-primary)]" aria-hidden="true" />
            {summaryField({ label: "To", className: "flex-1", children: <>
              {station({ s: toStation })}
            </> })}
          </div>
          )}
          <div className="hidden lg:block w-px self-stretch bg-[var(--rw-border)]" />
          {summaryField({ label: "Travel date", className: "flex-[1_1_120px]", children: <>
            {shortDate(journeyDate) || formatLongDate(journeyDate)}
          </> })}
          <div className="hidden lg:block w-px self-stretch bg-[var(--rw-border)]" />
          {summaryField({ label: viaStation ? `Class · ${quotaName}` : "Class", className: "flex-[1_1_130px]", children: <>
            {classLabel(searchClass)}
          </> })}
          {!viaStation && <>
          <div className="hidden lg:block w-px self-stretch bg-[var(--rw-border)]" />
          {summaryField({ label: "Quota", className: "flex-[1_1_110px]", children: <>
            {quotaName}
          </> })}
          </>}
          <span className="shrink-0 h-11 px-6 rounded-full text-white text-[14px] font-bold uppercase tracking-wide ml-auto inline-flex items-center gap-1.5 shadow-md" style={{ background: 'linear-gradient(90deg, var(--rw-primary), color-mix(in srgb, var(--rw-primary) 70%, #22d3ee))' }}>
            Modify search
            <ChevronDown className="w-5 h-5" aria-hidden="true" />
          </span>
        </button>
          </>
        )}
        {editOpen && <div>{editPanel}</div>}
      </section>
      </div>
    </div>

    <div className="max-w-[1180px] mx-auto px-4 sm:px-6" style={{ paddingBottom: compareItems.length >= 2 ? 300 : 40 }}>

      {/* 3. Heading and data freshness */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mt-7 sm:mt-8 mb-4">
        <div>
          <h1 className="text-[26px] sm:text-[30px] font-bold tracking-tight text-[var(--rw-text)] leading-tight">{viaStation ? `Trains via ${viaName}` : 'Choose your train'}</h1>
          <p className="text-[14px] text-[var(--rw-muted)] mt-1" aria-live="polite">
            {isSearching
              ? `Searching ${routeLine}…`
              : searchError
              ? `Couldn't load options for ${routeLine}`
              : `${routes.length} ${routes.length === 1 ? 'option' : 'options'} for ${routeLine}`}
          </p>
        </div>
        {!isSearching && freshness && (
          <div
            className={`self-start sm:self-auto inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[12px] ${
              isStale ? 'bg-[var(--rw-amber-soft)] text-[var(--rw-amber)]' : 'bg-[var(--rw-green-soft)] text-[var(--rw-green)]'
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${isStale ? 'bg-[var(--rw-amber)]' : 'bg-[var(--rw-green)]'}`} aria-hidden="true" />
            <span>
              {isStale ? `Availability checked ${freshness}, may have changed` : `Availability checked ${freshness}`}
            </span>
            {isStale && (
              <button type="button" onClick={onRefresh} className="inline-flex items-center gap-1 font-semibold underline underline-offset-2">
                <RefreshCw className="w-3 h-3" aria-hidden="true" /> Refresh
              </button>
            )}
          </div>
        )}
      </div>

      {/* 4. Date selector */}
      {fromStation && toStation && (
        <DateSelector
          fromCode={fromStation.code}
          toCode={toStation.code}
          selected={journeyDate}
          quota={quota}
          disabled={isSearching}
          onSelect={onSelectDate}
          hideSummaries={!!viaStation}
        />
      )}

      <div className="mt-5 mb-3">
        <QuickFilters
          value={filters}
          onChange={applyFilters}
          onMore={() => setFiltersOpen(true)}
          onReset={() => {
            setFilters({ ...DEFAULT_FILTERS, travelClass: searchClass });
            setView('BEST');
          }}
          activeCount={activeFilterCount}
          classes={classesInResults}
          viaSearch={!!viaStation}
        />
      </div>
      <div>
      {/* 5. Route controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
        <div className="flex gap-2 overflow-x-auto no-scrollbar" role="group" aria-label="Route type">
          {segBtn('BEST', 'Best options')}
          {segBtn('CONFIRMED', 'Confirmed')}
          {!viaStation && segBtn('DIRECT', 'Direct')}
          {!viaStation && filters.maxLegs !== 1 && segBtn('CHANGE', '1 change')}
          {filters.maxLegs >= 3 && segBtn('MORE', `Up to ${filters.maxLegs} trains`)}
        </div>
        <div className="flex gap-2">
          <label className="flex-1 md:flex-none flex items-center gap-2 h-10 pl-3.5 pr-2 rounded-xl border border-[var(--rw-border)] bg-[var(--rw-card)] min-w-0">
            <span className="text-[13px] text-[var(--rw-muted)] shrink-0">Sort by</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="flex-1 min-w-0 bg-transparent text-[14px] font-medium text-[var(--rw-text)] focus:outline-none"
            >
              <option value="SCORE">Recommended</option>
              <option value="DEPARTURE">Earliest departure</option>
              <option value="DURATION">Shortest journey</option>
              <option value="FARE">Lowest fare</option>
            </select>
          </label>
        </div>
      </div>

      {/* 6. Results list */}
      {!isSearching && !searchError && view !== 'MORE' && <IncompleteNotice checked={viaStation ? viaChecked : checked} onRetry={onRefresh} />}
      {!isSearching && !searchError && view !== 'MORE' && withoutClass > 0 && (
        <p className="mb-4 text-[13px] text-[var(--rw-muted)]">
          {withoutClass} {withoutClass === 1 ? 'option is' : 'options are'} not shown because a train on it has no {classLabel(filters.travelClass)}.{' '}
          <button
            type="button"
            onClick={() => setFilters((f) => ({ ...f, travelClass: 'ALL' }))}
            className="font-semibold text-[var(--rw-primary)] hover:underline"
          >
            Show all classes
          </button>
        </p>
      )}
      {viaStation && !isSearching && !searchError && view !== 'MORE' && filters.maxLegs < 3 && routes.length > 0 && counts.CONFIRMED === 0 && (
        <div className="mb-4 rounded-2xl border border-[var(--rw-amber-border)] bg-[var(--rw-amber-soft)] px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3">
          <Route className="w-5 h-5 shrink-0 text-[var(--rw-amber)]" aria-hidden="true" />
          <p className="flex-1 text-[14px] text-[var(--rw-text)]">
            {routes.some(hasConfirmedSeats) ? (
              <b>There are confirmed journeys via {viaName}, but your class or filters hide them.</b>
            ) : (
              <>
                <b>No confirmed journey via {viaName} with 2 trains.</b> The options below are RAC or waitlist on at least one train. We can look for journeys
                with up to 5 trains that still change at {viaName}, or change at any station.
              </>
            )}
          </p>
          {onSearchAnyStation && !routes.some(hasConfirmedSeats) && (
            <div className="shrink-0 flex flex-wrap gap-2">
              <button type="button" onClick={tryMoreTrains} className="rw-btn-primary h-10 px-4 rounded-xl text-[14px] font-semibold">
                Try up to 5 trains
              </button>
              <button type="button" onClick={onSearchAnyStation} className="rw-btn-secondary h-10 px-4 rounded-xl text-[14px] font-semibold">
                Search any station
              </button>
            </div>
          )}
        </div>
      )}
      {(!viaStation || filters.maxLegs >= 3) && !isSearching && !searchError && view !== 'MORE' && routes.length > 0 && (
        <MoreChangesHint
          maxLegs={filters.maxLegs}
          noConfirmed={counts.CONFIRMED === 0}
          loading={moreLoading}
          count={extraCount}
          checked={more?.checked}
          viaName={viaName}
          onTry={tryMoreTrains}
          onView={() => setView('MORE')}
        />
      )}
      {!isSearching && !searchError && (
        <LowestFareBanner lowest={lowest} className={classChosen && !moreWins ? classLabel(filters.travelClass) : undefined} onShow={showLowest} />
      )}
      {!viaStation && !isSearching && !searchError && view !== 'MORE' && (
        <AiPicks
          ai={ai}
          routes={filtered}
          renderCard={(it) => (
            <ResultCard
              itinerary={it}
              searchedClass={searchClass}
              quota={quota}
              compared={compareIds.includes(it.id)}
              compareDisabled={compareIds.length >= MAX_COMPARE}
              onToggleCompare={() => toggleCompare(it.id)}
              expanded={expandedId === it.id}
              onToggleDetails={() => setExpandedId((cur) => (cur === it.id ? null : it.id))}
              {...handlers}
            />
          )}
        />
      )}
      <div className="space-y-4" aria-busy={isSearching}>
        {view === 'MORE' && !isSearching ? (
          <MoreChangesList
            loading={moreLoading}
            error={more?.error}
            checked={more?.checked}
            viaName={viaName}
            key={`${filters.maxLegs}-${jump}`}
            lowestId={lowest && lowestMore?.fare === lowest.fare ? lowestMore.id : undefined}
            maxLegs={filters.maxLegs}
            journeys={moreJourneys}
            expandedId={expandedId}
            onToggle={(id) => setExpandedId((cur) => (cur === id ? null : id))}
            onRetry={() => setMore(null)}
            handlers={handlers}
          />
        ) : isSearching ? (
          <>
            <div className="rounded-[18px] border border-[var(--rw-border)] bg-[var(--rw-card)] px-4 sm:px-5 py-3.5 space-y-2.5">
              <p className="text-[13px] font-medium text-[var(--rw-text)]" role="status">
                {searchStatusText || 'Checking trains and availability…'}
              </p>
              <div className="m-track" aria-hidden="true">
                <div className="m-track-runner">
                  <span className="m-track-train">
                    <TrainFront className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
            </div>
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                style={{ '--i': i } as React.CSSProperties}
                className="m-rise m-shimmer rounded-[18px] border border-[var(--rw-border)] bg-[var(--rw-card)] p-5 space-y-4"
              >
                <div className="h-5 w-64 max-w-full rounded bg-[var(--rw-chip)]" />
                <div className="h-14 rounded-xl bg-[var(--rw-chip)]" />
              </div>
            ))}
          </>
        ) : searchError ? (
          <div className="rounded-[18px] border border-[var(--rw-border)] bg-[var(--rw-card)] p-8 text-center">
            <AlertCircle className="w-7 h-7 mx-auto text-[var(--rw-red)]" aria-hidden="true" />
            <h2 className="mt-2 text-[17px] font-semibold text-[var(--rw-text)]">We couldn't load train options</h2>
            <p className="mt-1 text-[14px] text-[var(--rw-muted)]">{searchError}</p>
            <button type="button" onClick={onRefresh} className="mt-4 rw-btn-primary">
              Try again
            </button>
          </div>
        ) : shown.length === 0 ? (
          <div className="rounded-[18px] border border-[var(--rw-border)] bg-[var(--rw-card)] p-8 text-center">
            <h2 className="text-[17px] font-semibold text-[var(--rw-text)]">
              {routes.length > 0 ? 'No options match your filters' : viaStation ? `No journey found via ${viaName}` : 'No trains found for this date'}
            </h2>
            <p className="mt-1 text-[14px] text-[var(--rw-muted)]">
              {routes.length > 0
                ? 'Try fewer filters or a different route type.'
                : viaStation
                ? viaCheckedText(viaChecked, viaName, prettyStation(fromStation?.name), prettyStation(toStation?.name))
                : 'Try another date above, or edit your search.'}
            </p>
            {routes.length === 0 && viaStation && onSearchAnyStation && (
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button type="button" onClick={tryMoreTrains} className="rw-btn-primary">
                  Try up to 5 trains
                </button>
                <button type="button" onClick={onSearchAnyStation} className="rw-btn-secondary h-10 px-5 rounded-xl text-[14px] font-semibold">
                  Search any station
                </button>
              </div>
            )}
            {routes.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setFilters({ ...DEFAULT_FILTERS, travelClass: 'ALL' });
                  setView('BEST');
                }}
                className="mt-4 rw-btn-secondary h-10 px-5 rounded-xl text-[14px] font-semibold"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <>
            {shown.slice(0, visible).map((it, idx) => (
              <div key={`${view}-${sortBy}-${it.id}`} className="m-rise" style={{ '--i': Math.min(idx % 10, 8) } as React.CSSProperties}>
              <ResultCard
                itinerary={it}
                searchedClass={searchClass}
                quota={quota}
                lowest={it.id === lowestNormal?.id && lowestNormal.fare === lowest?.fare}
                compared={compareIds.includes(it.id)}
                compareDisabled={compareIds.length >= MAX_COMPARE}
                onToggleCompare={() => toggleCompare(it.id)}
                expanded={expandedId === it.id}
                onToggleDetails={() => setExpandedId((cur) => (cur === it.id ? null : it.id))}
                {...handlers}
              />
              </div>
            ))}
            {visible < shown.length && (
              <div className="flex flex-col items-center gap-1.5 pt-2">
                <button type="button" onClick={() => setVisible((v) => v + 10)} className="rw-btn-secondary h-10 px-6 rounded-xl text-[14px] font-semibold">
                  Show more options
                </button>
                <span className="text-[12px] text-[var(--rw-muted)]">
                  Showing {Math.min(visible, shown.length)} of {shown.length}
                </span>
              </div>
            )}
            <CoverageNote kind={viaStation ? 'via' : 'trains'} checked={viaStation ? viaChecked : checked} />
          </>
        )}
      </div>
      </div>

      <footer className="mt-10 pt-4 border-t border-[var(--rw-border)] flex flex-col sm:flex-row justify-between gap-2 text-[12px] text-[var(--rw-muted)]">
        <span>
          Availability and fares come from live railway data and can change. Always confirm on the official IRCTC site before booking. {CHANCE_NOTE}
        </span>
      </footer>

      <FiltersPanel open={filtersOpen} value={filters} baseClass={searchClass} hubs={hubs} onApply={applyFilters} onClose={() => setFiltersOpen(false)} viaSearch={!!viaStation} />

      {compareItems.length >= 2 && (
        <CompareTray items={compareItems} onRemove={(id) => setCompareIds((ids) => ids.filter((x) => x !== id))} onClear={() => setCompareIds([])} />
      )}
    </div>
    </>
  );
};


/** Shown above the normal results: a nudge when nothing is confirmed, or a count of the extra journeys. */
const MoreChangesHint: React.FC<{
  maxLegs: number;
  noConfirmed: boolean;
  loading: boolean;
  count: number;
  checked?: TrainBusChecked;
  /** Via station search: the station every journey changes at. */
  viaName?: string;
  onTry: () => void;
  onView: () => void;
}> = ({ maxLegs, noConfirmed, loading, count, checked, viaName, onTry, onView }) => {
  if (maxLegs < 3) {
    if (!noConfirmed) return null;
    return (
      <div className="mb-4 rounded-2xl border border-[var(--rw-amber-border)] bg-[var(--rw-amber-soft)] px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3">
        <Route className="w-5 h-5 shrink-0 text-[var(--rw-amber)]" aria-hidden="true" />
        <p className="flex-1 text-[14px] text-[var(--rw-text)]">
          <b>No confirmed seats with a direct train or one change.</b> We can look for journeys with up to 5 trains where every train has a confirmed seat.
        </p>
        <button type="button" onClick={onTry} className="rw-btn-primary shrink-0 h-10 px-4 rounded-xl text-[14px] font-semibold">
          Find confirmed journeys
        </button>
      </div>
    );
  }
  if (!loading && count === 0) {
    return (
      <div className="mb-4 rounded-2xl border border-[var(--rw-amber-border)] bg-[var(--rw-amber-soft)] px-4 py-3 flex items-start gap-3" role="status">
        <Route className="w-5 h-5 shrink-0 mt-0.5 text-[var(--rw-amber)]" aria-hidden="true" />
        <p className="flex-1 text-[14px] text-[var(--rw-text)]">
          <b>No extra confirmed journeys{viaName ? ` via ${viaName}` : ''}.</b> {checkedText(checked, viaName)}
        </p>
      </div>
    );
  }
  return (
    <div className="mb-4 rounded-2xl border border-[var(--rw-green-border)] bg-[var(--rw-green-soft)] px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3">
      <Route className="w-5 h-5 shrink-0 text-[var(--rw-green)]" aria-hidden="true" />
      <p className="flex-1 text-[14px] text-[var(--rw-text)]" role="status">
        {loading ? (
          'Checking more towns and changes along the way for journeys where every train has a confirmed seat…'
        ) : (
          <>
            <b>
              {count} more confirmed {count === 1 ? 'journey' : 'journeys'}
              {viaName ? ` via ${viaName}` : ''}
            </b>{' '}
            found by checking more towns and changes along the way. Every train has a confirmed seat right now.
          </>
        )}
      </p>
      {!loading && (
        <button type="button" onClick={onView} className="rw-btn-secondary shrink-0 h-10 px-4 rounded-xl text-[14px] font-semibold">
          See them
        </button>
      )}
    </div>
  );
};

/** The "Up to N trains" tab: train-only journeys of 2 to 5 trains, every train confirmed. */
const MoreChangesList: React.FC<{
  loading: boolean;
  error?: string;
  checked?: TrainBusChecked;
  /** Via station search: the station every journey changes at. */
  viaName?: string;
  maxLegs: number;
  journeys: TrainBusJourney[];
  /** The journey to highlight as the lowest fare. */
  lowestId?: string;
  expandedId: string | null;
  onToggle: (id: string) => void;
  onRetry: () => void;
  handlers: Omit<ResultCardHandlers, 'onOpenExportShare'>;
}> = ({ loading, error, checked, viaName, maxLegs, journeys, lowestId, expandedId, onToggle, onRetry, handlers }) => {
  const [visible, setVisible] = useState(10);
  const [size, setSize] = useState(0); // 0 = every number of trains
  if (loading) {
    return (
      <div className="rounded-[18px] border border-[var(--rw-border)] bg-[var(--rw-card)] px-4 sm:px-5 py-3.5 space-y-2.5">
        <p className="text-[13px] font-medium text-[var(--rw-text)]" role="status">
          Finding journeys with up to {maxLegs} trains{viaName ? ` that change at ${viaName}` : ''}: checking live seats on trains through big junctions along the way. This can take up to a minute.
        </p>
        <div className="m-track" aria-hidden="true">
          <div className="m-track-runner">
            <span className="m-track-train">
              <TrainFront className="w-3.5 h-3.5" />
            </span>
          </div>
        </div>
      </div>
    );
  }
  if (error) {
    return (
      <div className="rounded-[18px] border border-[var(--rw-border)] bg-[var(--rw-card)] p-8 text-center">
        <AlertCircle className="w-7 h-7 mx-auto text-[var(--rw-red)]" aria-hidden="true" />
        <h2 className="mt-2 text-[17px] font-semibold text-[var(--rw-text)]">We couldn't finish this search</h2>
        <p className="mt-1 text-[14px] text-[var(--rw-muted)]">{error}</p>
        <button type="button" onClick={onRetry} className="mt-4 rw-btn-primary">
          Try again
        </button>
      </div>
    );
  }
  if (journeys.length === 0) {
    return (
      <div className="rounded-[18px] border border-[var(--rw-border)] bg-[var(--rw-card)] p-8 text-center">
        <h2 className="text-[17px] font-semibold text-[var(--rw-text)]">No confirmed journey {viaName ? `via ${viaName} ` : ''}with {!viaName ? `up to ${maxLegs}` : maxLegs === 3 ? '3' : `3 to ${maxLegs}`} trains</h2>
        <p className="mt-1 text-[14px] text-[var(--rw-muted)] max-w-[640px] mx-auto">{checkedText(checked, viaName)}</p>
        <button type="button" onClick={onRetry} className="mt-4 rw-btn-secondary h-10 px-5 rounded-xl text-[14px] font-semibold">
          Search again
        </button>
      </div>
    );
  }
  // Say what each extra train brings, so going from 3 to 4 or 5 never looks like nothing happened.
  const all = journeys;
  const sizes = Array.from({ length: maxLegs - 1 }, (_, i) => i + 2)
    .map((n) => ({ n, count: all.filter((j) => j.leg_count === n).length }))
    .filter((s) => s.n >= 3 || s.count > 0);
  const list = size && sizes.some((s) => s.n === size && s.count > 0) ? all.filter((j) => j.leg_count === size) : all;
  const none = sizes.filter((s) => s.count === 0).map((s) => s.n);
  return (
    <>
      <IncompleteNotice checked={checked} onRetry={onRetry} />
      <div>
        <div className="flex gap-2 overflow-x-auto no-scrollbar" role="group" aria-label="Number of trains">
          {[{ n: 0, count: all.length }, ...sizes].map((s) => (
            <button
              key={s.n}
              type="button"
              aria-pressed={size === s.n}
              disabled={s.count === 0}
              onClick={() => {
                setSize(s.n);
                setVisible(10);
              }}
              className={`m-press shrink-0 h-9 px-3.5 rounded-full border text-[13px] transition disabled:opacity-60 ${
                size === s.n
                  ? 'border-[var(--rw-primary)] bg-[var(--rw-primary-soft)] text-[var(--rw-primary)] font-semibold'
                  : 'border-[var(--rw-border)] bg-[var(--rw-card)] text-[var(--rw-text)] hover:border-[var(--rw-primary)]'
              }`}
            >
              {s.n ? `${s.n} trains` : 'All'} · {s.count}
            </button>
          ))}
        </div>
        {none.length > 0 && (
          <p className="mt-2 text-[13px] text-[var(--rw-muted)]" role="status">
            We checked, and found no confirmed journey with exactly {none.join(' or ')} trains on this date.
          </p>
        )}
      </div>
      {list.slice(0, visible).map((j, idx) => (
        <div key={j.id} className="m-rise" style={{ '--i': Math.min(idx % 10, 8) } as React.CSSProperties}>
          <MixedResultCard
            journey={j}
            mode="trains"
            lowest={j.id === lowestId}
            expanded={expandedId === j.id}
            onToggleDetails={() => onToggle(j.id)}
            onOpenSchedule={handlers.onOpenSchedule}
            onOpenCoachLayout={handlers.onOpenCoachLayout}
            onOpenFareBreakdown={handlers.onOpenFareBreakdown}
            onOpenWatchdog={handlers.onOpenWatchdog}
          />
        </div>
      ))}
      {visible < list.length && (
        <div className="flex flex-col items-center gap-1.5 pt-2">
          <button type="button" onClick={() => setVisible((v) => v + 10)} className="rw-btn-secondary h-10 px-6 rounded-xl text-[14px] font-semibold">
            Show more options
          </button>
          <span className="text-[12px] text-[var(--rw-muted)]">
            Showing {Math.min(visible, list.length)} of {list.length}
          </span>
        </div>
      )}
      <CoverageNote kind={viaName ? 'viaChain' : 'chain'} checked={checked} />
    </>
  );
};

/** Says which part of a via-station journey is missing, so the traveller knows what to change. */
function viaCheckedText(c: ViaChecked | null, via: string, from: string, to: string): string {
  if (!c) return 'Try another date above, or a different station.';
  if (c.answered < c.searches) return 'The railway data source did not answer every search, so this result is incomplete. Please search again in a minute.';
  if (c.first_trains === 0 && c.second_trains === 0) return `We found no trains to or from ${via} for this trip on this date. Try another date above, or a bigger junction nearby.`;
  if (c.first_trains === 0) return `No train goes from ${from} to ${via} on this date. Try another date above, or a different station.`;
  if (c.second_trains === 0) return `Trains reach ${via}, but none goes on to ${to} that day or the next. Try a different station.`;
  return `Trains run on both parts, but their seats are full or the timings don't connect at ${via}. Try another date above, or a different station.`;
}

/** Plain words for what the longer search checked, so an empty result is never silent. */
function checkedText(c?: TrainBusChecked, via?: string): string {
  if (!c) return 'Try another date above, or Train + Bus.';
  if (c.train_searches > 0 && c.searches_answered < c.train_searches / 2) {
    return `The railway data source answered only ${c.searches_answered} of ${c.train_searches} searches, so this result is incomplete. Please search again in a minute.`;
  }
  if (c.trains_seen === 0) return 'We found no trains between the junctions on this route. Try another date above, or Train + Bus.';
  if (via) {
    return `We checked ${c.trains_seen} trains to and from ${via} and ${c.towns} big junctions around it, and ${c.trains_confirmed} had a confirmed seat, but none link up into a journey of 3 or more trains that changes at ${via} with every train confirmed. Try another date above, or a different station.`;
  }
  return `We checked ${c.trains_seen} trains through ${c.towns} big junctions on the way, and ${c.trains_confirmed} had a confirmed seat, but none link up into a journey where every train is confirmed and each wait is 12 hours or less. If you can wait longer, use Via station. Try another date above, or Train + Bus.`;
}
