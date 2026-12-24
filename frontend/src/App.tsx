import React, { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react';
import {
  Search,
  Info,
  ExternalLink,
  X,
  Sun,
  Moon,
  Menu,
  Clock as ClockIcon,
  TrainFront,
  Shuffle,
  Bus,
  Siren,
  Waypoints,
  Ticket,
  MapPinned,
  Bot,
  Vibrate,
  Download,
  ArrowUp,
  WifiOff,
} from 'lucide-react';
import { HeroSection, SearchFieldsGrid } from './components/HeroSection';
import { PnrStatusModal } from './components/PnrStatusModal';
import { BootLoader } from './components/BootLoader';
import { TrainScheduleModal } from './components/TrainScheduleModal';
import { CoachSeatVisualizerModal } from './components/CoachSeatVisualizerModal';
import { FareBreakdownModal } from './components/FareBreakdownModal';
import { WatchdogModal } from './components/WatchdogModal';
import { ExportShareModal } from './components/ExportShareModal';
import { SeatAlertsModal } from './components/SeatAlertsModal';
import { HomeHighlights } from './components/HomeHighlights';
import { Modal } from './components/ui/Modal';
import { AgentChatView } from './components/AgentChat/AgentChatView';
import { VacancyFinderView } from './components/VacancyFinderView';
import { TrainBusView } from './components/TrainBusView';
import { ViaStationView } from './components/ViaStationView';
import { ResultsWorkspace } from './components/results/ResultsWorkspace';
import { WorkspaceNav } from './components/results/WorkspaceNav';
import { ToastProvider, useToast } from './components/Toast';
import { useTheme, ACCENT_PRESETS, UI_THEMES } from './context/ThemeContext';
import { searchRoutesREST, searchStations, checkSeatAlerts } from './services/api';
import type { SearchResponse } from './services/api';
import type { RouteItinerary, StationItem, WatchdogAlertItem } from './types';
import { localIsoDate, localIsoDateOffset } from './utils/time';
import { loadSeatAlerts, saveSeatAlerts, removeSeatAlert, isAlertExpired } from './utils/seatAlerts';
import { haptic, hapticsSupported, setHapticsEnabled } from './utils/haptics';
import {
  EntryKeyContext,
  carryPageState,
  dropOldResult,
  entryUrl,
  historyEntry,
  initialEntry,
  loadResult,
  loadStation,
  newKey,
  overlayInHistory,
  pushOverlay,
  restoreScroll,
  saveDraft,
  saveScroll,
  savedResult,
  savedScroll,
  withStationNames,
  writeEntry,
} from './utils/navigation';
import type { Entry, MapPick, Page, Trip } from './utils/navigation';
import { useOnline, useInstallPrompt, useHapticsSetting, useScrolledPast } from './utils/appExtras';

// The map and its library are only downloaded when the map is opened.
const LiveMapView = lazy(() => import('./railmap/LiveMapView'));
import { MapLoading } from './railmap/MapLoading';

interface RecentSearchItem {
  from: StationItem;
  to: StationItem;
  date: string;
}

function getTomorrowDateStr(): string {
  return localIsoDateOffset(1);
}

function formatDateToDDMMYYYY(dateStr: string): string {
  if (!dateStr) return '';
  const clean = dateStr.includes('T') ? dateStr.split('T')[0] : dateStr;
  const separator = clean.includes('-') ? '-' : clean.includes('/') ? '/' : '';
  if (!separator) return clean;
  const parts = clean.split(separator);
  if (parts.length === 3) {
    if (parts[0].length === 4) {
      // YYYY-MM-DD -> DD-MM-YYYY
      return `${parts[2].padStart(2, '0')}-${parts[1].padStart(2, '0')}-${parts[0]}`;
    }
    if (parts[2].length === 4) {
      // Already DD-MM-YYYY
      return `${parts[0].padStart(2, '0')}-${parts[1].padStart(2, '0')}-${parts[2]}`;
    }
  }
  return clean;
}

function loadRecentSearches(): RecentSearchItem[] {
  try {
    const list = JSON.parse(localStorage.getItem('irctc_agent_recent_searches') || '[]');
    return Array.isArray(list) ? list.filter((r) => r?.from && r?.to).slice(0, 5) : [];
  } catch {
    return [];
  }
}

/** After a reload, seats checked longer ago than this are checked again. */
const RELOAD_KEEPS_MINUTES = 10;

const NO_PICK: MapPick = {};

const TOOL_MODES = { agent: 'AGENT', seathop: 'VACANCY', trainbus: 'TRAINBUS', emergency: 'EMERGENCY', via: 'VIA', map: 'MAP', search: 'OPTIMIZER' } as const;

const MainApp: React.FC = () => {
  const { showToast } = useToast();
  const { toggleTheme, isDark, use12Hour, toggleTimeFormat, uiTheme, setUiTheme, accentColor, setAccentColor } = useTheme();

  // Boot sequence state: Display the iconic train boot loader on page refresh/load
  // (not when a results or tool page is reloaded: that should come straight back).
  const [start] = useState(initialEntry);
  const [isBooting, setIsBooting] = useState<boolean>(!(start.restored && (start.entry.trip || start.entry.page !== 'search')));

  // Menu bar dropdown state
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // The screen being shown. Each one is a step in the browser's history, so back, forward and reload work.
  const [nav, setNav] = useState<Entry>(start.entry);
  const navRef = useRef(nav);
  const [isMapDialogOpen, setIsMapDialogOpen] = useState(false);
  // A link only has station codes, so its search waits for the station names.
  const [isOpeningLink, setIsOpeningLink] = useState(start.needsNames);
  const activeMode = TOOL_MODES[nav.page];
  const hasSearched = nav.page === 'search' && !!nav.trip;

  // Close menu on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsMenuOpen(false);
      }
    };
    if (isMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isMenuOpen]);

  // Search parameters
  // Without a search in the address, start from the last trip searched (stations only, the date stays tomorrow).
  const [recentSearches, setRecentSearches] = useState<RecentSearchItem[]>(loadRecentSearches);
  const [fromStation, setFromStation] = useState<StationItem | null>(recentSearches[0]?.from ?? null);
  const [toStation, setToStation] = useState<StationItem | null>(recentSearches[0]?.to ?? null);
  const [journeyDate, setJourneyDate] = useState<string>(getTomorrowDateStr());
  const [quota, setQuota] = useState('GN');
  // Class chosen in the search form (sent to the API and shown in the summary strip).
  const [searchClass, setSearchClass] = useState('ALL');

  // Search state & results
  const [routes, setRoutes] = useState<RouteItinerary[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchStatusText, setSearchStatusText] = useState('');
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [searchChecked, setSearchChecked] = useState<SearchResponse['checked'] | null>(null);
  const [searchHasAi, setSearchHasAi] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [isEditOpen, setIsEditOpen] = useState(false);

  const [isPnrModalOpen, setIsPnrModalOpen] = useState(false);

  // Modal states
  const [activeScheduleTrain, setActiveScheduleTrain] = useState<{
    no: string;
    name: string;
    boarding: string;
    alighting: string;
    view?: 'LIST' | 'MAP' | 'LIVE';
  } | null>(null);

  const [activeCoachTrain, setActiveCoachTrain] = useState<{
    no: string;
    name: string;
  } | null>(null);

  const [activeFareBreakdown, setActiveFareBreakdown] = useState<{
    fare: number;
    travelClass: string;
    trainNo: string;
    trainName: string;
  } | null>(null);

  const [activeWatchdog, setActiveWatchdog] = useState<{
    trainNo: string;
    trainName: string;
    fromStn: string;
    toStn: string;
    travelClass: string;
    date?: string;
    quota?: string;
  } | null>(null);

  const [activeExportShare, setActiveExportShare] = useState<RouteItinerary | null>(null);
  // The via station page keeps its own trip, so sharing from there passes the names and date along.
  const [shareTrip, setShareTrip] = useState<{ from: string; to: string; date: string } | null>(null);

  // UI state
  const [isHowItWorksOpen, setIsHowItWorksOpen] = useState(false);

  // Seat alerts (kept in this browser, checked while the site is open)
  const [seatAlerts, setSeatAlerts] = useState<WatchdogAlertItem[]>(() => loadSeatAlerts());
  const [isSeatAlertsOpen, setIsSeatAlertsOpen] = useState(false);
  const [isCheckingAlerts, setIsCheckingAlerts] = useState(false);

  useEffect(() => {
    const sync = () => setSeatAlerts(loadSeatAlerts());
    window.addEventListener('seat-alerts-changed', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('seat-alerts-changed', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const runSeatAlertCheck = useCallback(
    async (manual = false) => {
      const current = loadSeatAlerts();
      const toCheck = current.filter((a) => a.status !== 'TRIGGERED' && !isAlertExpired(a));
      if (toCheck.length === 0) {
        if (manual) showToast('Nothing to check right now.', 'info');
        return;
      }
      setIsCheckingAlerts(true);
      try {
        const checked = await checkSeatAlerts(toCheck);
        const byId = new Map(checked.map((a) => [a.id, a]));
        const merged = current.map((a) => {
          const c = byId.get(a.id);
          return c ? { ...a, status: c.status, last_checked: c.last_checked, last_seen_seats: c.last_seen_seats, triggered_at: c.triggered_at } : a;
        });
        saveSeatAlerts(merged);
        const opened = checked.filter((a) => a.status === 'TRIGGERED');
        opened.forEach((a) => {
          const msg = `Seats open on ${a.train_no} (${a.from_stn} → ${a.to_stn}, ${a.travel_class}): ${a.last_seen_seats}`;
          showToast(msg, 'success');
          if ('Notification' in window && Notification.permission === 'granted') {
            try {
              new Notification('Safarnama: seats are open', { body: msg, icon: '/safarnama-icon-192.png' });
            } catch {
              // Some phones only allow notifications from a service worker.
            }
          }
        });
        if (manual && opened.length === 0) showToast('Checked. No change yet, we will keep watching.', 'info');
      } catch {
        if (manual) showToast("Couldn't check alerts right now. Please try again.", 'error');
      } finally {
        setIsCheckingAlerts(false);
      }
    },
    [showToast]
  );

  // Check soon after opening the site, then every 10 minutes while it stays open.
  useEffect(() => {
    const first = window.setTimeout(() => runSeatAlertCheck(), 8000);
    const every = window.setInterval(() => runSeatAlertCheck(), 10 * 60 * 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(every);
    };
  }, [runSeatAlertCheck]);

  const openedAlertCount = seatAlerts.filter((a) => a.status === 'TRIGGERED' && !isAlertExpired(a)).length;

  // Small app touches: vibration setting, install prompt, offline notice, back-to-top.
  const hapticsOn = useHapticsSetting();
  const { canInstall, install } = useInstallPrompt();
  const online = useOnline();
  const scrolledFar = useScrolledPast(900);
  const wasOffline = useRef(false);
  useEffect(() => {
    if (!online) {
      wasOffline.current = true;
      haptic('warning');
    } else if (wasOffline.current) {
      wasOffline.current = false;
      showToast('You are back online.', 'info');
    }
  }, [online, showToast]);

  const handleBootComplete = useCallback(() => {
    setIsBooting(false);
  }, []);

  // Swap Stations
  const handleSwap = () => {
    haptic('tap');
    const temp = fromStation;
    setFromStation(toStation);
    setToStation(temp);
  };

  // Save recent search
  const saveRecentSearch = useCallback((from: StationItem, to: StationItem, date: string) => {
    setRecentSearches((prev) => {
      const updated = [
        { from, to, date },
        ...prev.filter(
          (s) => !(s.from.code === from.code && s.to.code === to.code)
        ),
      ].slice(0, 5);
      try {
        localStorage.setItem('irctc_agent_recent_searches', JSON.stringify(updated));
      } catch {
        // Ignore storage errors
      }
      return updated;
    });
  }, []);

  // --- Moving between screens -------------------------------------------------
  /** Puts a train search on screen: from what was kept for it, or by searching now. */
  const showSearch = useCallback(
    async (entry: Entry) => {
      const trip = entry.trip;
      if (!trip) return;
      setFromStation(trip.from);
      setToStation(trip.to);
      setJourneyDate(trip.date);
      setQuota(trip.quota);
      setSearchClass(trip.travelClass);
      setIsEditOpen(false);
      setSearchError(null);

      const show = (resp: SearchResponse | null) => {
        setRoutes(resp?.routes || []);
        setFetchedAt(resp?.fetched_at || null);
        setSearchChecked(resp?.checked || null);
        setSearchHasAi(!!resp?.ai);
      };
      const kept = savedResult<SearchResponse>(entry.key);
      show(kept);
      setIsSearching(!kept);
      if (kept) return;

      setSearchStatusText('Checking direct trains, same-train splits and connections through nearby junctions…');
      const stillHere = () => navRef.current.key === entry.key;
      try {
        const resp = await loadResult(entry.key, async () => {
          const r = await searchRoutesREST(trip.from.code, trip.to.code, formatDateToDDMMYYYY(trip.date), trip.quota, trip.travelClass !== 'ALL' ? trip.travelClass : undefined);
          if (r.status !== 'success') throw new Error('The search did not return any results. Please try again.');
          return r;
        });
        if (!stillHere()) return;
        haptic((resp.routes || []).length ? 'success' : 'warning');
        show(resp);
      } catch (err: any) {
        if (!stillHere()) return;
        console.error('Search failure:', err);
        setSearchError(err?.message || 'Search failed. Please try again.');
        showToast(err?.message || 'Search failed. Please try again.', 'error');
      }
      setIsSearching(false);
      setSearchStatusText('');
    },
    [showToast]
  );

  const lastSearch = useRef<Entry | null>(null);
  const showEntry = useCallback(
    (entry: Entry) => {
      navRef.current = entry;
      setNav(entry);
      if (entry.page !== 'search') return;
      if (entry.trip) {
        lastSearch.current = entry;
        showSearch(entry);
      } else {
        setIsSearching(false);
      }
    },
    [showSearch]
  );

  const closePopups = useCallback(() => {
    setIsPnrModalOpen(false);
    setActiveScheduleTrain(null);
    setActiveCoachTrain(null);
    setActiveFareBreakdown(null);
    setActiveWatchdog(null);
    setActiveExportShare(null);
    setIsSeatAlertsOpen(false);
    setIsHowItWorksOpen(false);
    setIsMapDialogOpen(false);
  }, []);

  /** Opens a screen as the next step in the browser's history. The same search again replaces its step. */
  const openEntry = useCallback(
    (page: Page, trip: Trip | null, key = newKey(), more: Pick<Entry, 'map' | 'draft'> = {}) => {
      const cur = navRef.current;
      const entry: Entry = { key, page, trip, prev: true, ...more };
      const same = entryUrl(cur) === entryUrl(entry);
      if (same && !trip) return;
      if (same) entry.prev = cur.prev;
      saveScroll(cur.key);
      if (trip && cur.page === page) {
        if (cur.trip) carryPageState(cur.key, key, ['view', 'sort', 'filters', 'more', 'starts', 'departure', 'maxLegs', 'trainsOnly']);
        else saveDraft(trip);
      }
      closePopups();
      writeEntry(entry, same ? 'replace' : 'push');
      showEntry(entry);
      // Seat-hop shows its results under the form, so the page stays where it is.
      if (!same && !(page === 'seathop' && cur.page === 'seathop')) window.scrollTo(0, 0);
    },
    [closePopups, showEntry]
  );
  const openPage = (page: Page) => openEntry(page, null);
  /** Opens the live map, on a train if one is given. */
  const openMap = useCallback((map: MapPick = {}) => openEntry('map', null, undefined, { map }), [openEntry]);
  /** The map tells which panel it opened. Each is a step, so back returns to the one before. */
  const stepMap = useCallback(
    (map: MapPick, how: 'push' | 'replace') => {
      const cur = navRef.current;
      // A dialog's own step is reused, which leaves the panel under it as the step before.
      const pushed = how === 'push' || overlayInHistory();
      const entry: Entry = { key: newKey(), page: 'map', trip: null, map, prev: pushed || cur.prev };
      closePopups();
      writeEntry(entry, how);
      navRef.current = entry;
      setNav(entry);
      return { key: entry.key, pushed };
    },
    [closePopups]
  );

  // First load: open the screen in the address, exactly as it was if this is a reload.
  useEffect(() => {
    window.history.scrollRestoration = 'manual';
    const { entry } = start;
    let gone = false;
    const open = (e: Entry) => {
      window.history.replaceState({ ...window.history.state, entry: e }, '', entryUrl(e));
      showEntry(e);
    };
    if (start.needsNames && entry.trip) {
      withStationNames(entry.trip).then((trip) => {
        if (gone) return;
        setIsOpeningLink(false);
        // Not if the person already went somewhere else.
        if (navRef.current.key !== entry.key) return;
        if (entry.page === 'search') saveRecentSearch(trip.from, trip.to, trip.date);
        open({ ...entry, trip });
      });
    } else {
      dropOldResult(entry.key, RELOAD_KEEPS_MINUTES);
      open(entry);
      if (start.restored) restoreScroll(savedScroll(entry.key));
    }
    return () => {
      gone = true;
    };
  }, [start, showEntry, saveRecentSearch]);

  // Back and forward (buttons, swipe, or keyboard).
  useEffect(() => {
    let stopScroll: (() => void) | undefined;
    const onPop = () => {
      closePopups();
      const cur = navRef.current;
      const entry = historyEntry();
      if (!entry) {
        // A step this site didn't make: a jump inside the page (#main) or a hand-typed address.
        if (window.location.pathname + window.location.search === entryUrl(cur)) {
          window.history.replaceState({ entry: cur }, '');
          return;
        }
        window.location.reload();
        return;
      }
      if (entry.key === cur.key && entry.page === cur.page) return; // Only a popup closed.
      const y = savedScroll(entry.key);
      stopScroll?.();
      showEntry(entry);
      stopScroll = restoreScroll(y);
    };
    let waiting = 0;
    const onScroll = () => {
      if (waiting) return;
      waiting = window.setTimeout(() => {
        waiting = 0;
        saveScroll(navRef.current.key);
      }, 150);
    };
    const onHide = () => saveScroll(navRef.current.key);
    window.addEventListener('popstate', onPop);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pagehide', onHide);
    return () => {
      window.clearTimeout(waiting);
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pagehide', onHide);
    };
  }, [closePopups, showEntry]);

  // Popups are a step too, so going back closes the popup and keeps the screen behind it.
  const popupOpen =
    isMapDialogOpen ||
    isPnrModalOpen ||
    isSeatAlertsOpen ||
    isHowItWorksOpen ||
    !!(activeScheduleTrain || activeCoachTrain || activeFareBreakdown || activeWatchdog || activeExportShare);
  const popupWasOpen = useRef<boolean | null>(null);
  useEffect(() => {
    if (popupWasOpen.current === popupOpen) return;
    popupWasOpen.current = popupOpen;
    if (popupOpen && !overlayInHistory()) pushOverlay();
    else if (!popupOpen && overlayInHistory()) window.history.back();
  }, [popupOpen]);

  // Reset Search & Recommendations
  const handleResetSearch = useCallback(() => {
    setFromStation(null);
    setToStation(null);
    setJourneyDate(getTomorrowDateStr());
    setQuota('GN');
    setSearchClass('ALL');
    openEntry('search', null);
    window.scrollTo({ top: 0 });
  }, [openEntry]);

  // Execute Search
  const executeSearch = useCallback(
    (src: StationItem | null, dst: StationItem | null, date: string, qCode: string, cls: string = searchClass) => {
      if (!src || !dst) {
        showToast('Please select both Origin and Destination stations', 'error');
        return;
      }
      if (src.code === dst.code) {
        showToast('Origin and Destination stations cannot be identical', 'error');
        return;
      }

      saveRecentSearch(src, dst, date);
      openEntry('search', { from: src, to: dst, date, quota: qCode, travelClass: cls || 'ALL' });
    },
    [searchClass, showToast, saveRecentSearch, openEntry]
  );

  const handleSearchSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    haptic('tap');
    executeSearch(fromStation, toStation, journeyDate, quota);
  };

  // Date strip selection handler
  const handleDateStripSelect = (isoDate: string) => {
    haptic('select');
    setJourneyDate(isoDate);
    if (fromStation && toStation) {
      executeSearch(fromStation, toStation, isoDate, quota);
    }
  };

  const cardHandlers = {
    onOpenSchedule: (no: string, name: string, boarding: string, alighting: string, view?: 'LIST' | 'MAP' | 'LIVE') =>
      setActiveScheduleTrain({ no, name, boarding, alighting, view }),
    onOpenCoachLayout: (no: string, name: string) => setActiveCoachTrain({ no, name }),
    onOpenFareBreakdown: (fare: number, cls: string, no: string, name: string) =>
      setActiveFareBreakdown({ fare, travelClass: cls, trainNo: no, trainName: name }),
    onOpenWatchdog: (no: string, name: string, fromStn: string, toStn: string, cls: string, legDate?: string) =>
      setActiveWatchdog({ trainNo: no, trainName: name, fromStn, toStn, travelClass: cls, date: legDate }),
    onOpenExportShare: (itin: RouteItinerary) => {
      setShareTrip(null);
      setActiveExportShare(itin);
    },
  };

  const showWorkspace = activeMode === 'OPTIMIZER' && hasSearched;
  const showHome = activeMode === 'OPTIMIZER' && !hasSearched;

  // Tab title says what is on screen, so shared links and browser tabs are easy to tell apart.
  useEffect(() => {
    const base = 'Safarnama';
    let title = `${base} — Find a confirmed train seat`;
    if (activeMode === 'AGENT') title = `AI travel agent · ${base}`;
    else if (activeMode === 'VACANCY') title = `Seat-hop finder · ${base}`;
    else if (activeMode === 'TRAINBUS') title = `Train + Bus · ${base}`;
    else if (activeMode === 'EMERGENCY') title = `Reach anyhow · ${base}`;
    else if (activeMode === 'MAP') title = `${nav.map?.train ? `Train ${nav.map.train}` : nav.map?.station ? `${nav.map.station} station` : nav.map?.ride ? 'Scenic train ride' : 'Live train map'} · ${base}`;
    else if (activeMode === 'VIA') title = `Via station · ${base}`;
    else if (hasSearched && fromStation && toStation) {
      const d = new Date(`${journeyDate}T00:00:00`);
      const day = Number.isNaN(d.getTime()) ? '' : `, ${d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}`;
      title = `${fromStation.code} → ${toStation.code}${day} · ${base}`;
    }
    document.title = title;
  }, [activeMode, hasSearched, fromStation, toStation, journeyDate, nav.map]);

  // Phone status bar colour follows light or dark mode.
  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', isDark ? '#0b1220' : '#ffffff');
  }, [isDark]);

  // Desktop shortcut: press "/" to jump to the From box (or open Modify search on the results page).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (activeMode !== 'OPTIMIZER') return;
      e.preventDefault();
      if (hasSearched) {
        setIsEditOpen(true);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      document.querySelector<HTMLInputElement>('form[aria-label="Search trains"] input')?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeMode, hasSearched]);

  // Settings menu (shared by the home header and the results navigation)
  const menuRow =
    'w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-[14px] text-[var(--rw-text)] hover:bg-[var(--rw-bg)] transition cursor-pointer';
  const menuValue = 'text-[12px] px-2 py-0.5 rounded-md bg-[var(--rw-chip)] text-[var(--rw-muted)] font-medium';
  const settingsMenu = (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => setIsMenuOpen((prev) => !prev)}
        title="Settings"
        aria-label="Settings"
        aria-expanded={isMenuOpen}
        className="rw-settings-btn h-9 w-9 sm:w-auto sm:px-3 rounded-xl border border-[var(--rw-border)] bg-[var(--rw-card)] text-[var(--rw-text)] hover:border-[var(--rw-primary)] inline-flex items-center justify-center gap-1.5 text-[13px] font-medium transition"
      >
        {isMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
        <span className="hidden sm:inline">Settings</span>
      </button>

      {isMenuOpen && (
        <div
          className="fixed inset-0 bg-black/30 z-40 sm:hidden"
          onClick={() => setIsMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {isMenuOpen && (
        <div className="absolute right-0 top-full mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--rw-border)] bg-[var(--rw-card)] p-1.5 shadow-xl z-50 animate-slide-up">
          <p className="px-3 pt-2 pb-1 text-[11px] uppercase tracking-wide text-[var(--rw-muted)]">Display</p>
          <button type="button" onClick={toggleTheme} className={menuRow}>
            <span className="flex items-center gap-2.5">
              {isDark ? <Sun className="w-4 h-4 text-[var(--rw-muted)]" /> : <Moon className="w-4 h-4 text-[var(--rw-muted)]" />}
              Appearance
            </span>
            <span className={menuValue}>{isDark ? 'Dark' : 'Light'}</span>
          </button>
          <button type="button" onClick={toggleTimeFormat} className={menuRow}>
            <span className="flex items-center gap-2.5">
              <ClockIcon className="w-4 h-4 text-[var(--rw-muted)]" />
              Time format
            </span>
            <span className={menuValue}>{use12Hour ? '12-hour' : '24-hour'}</span>
          </button>
          {hapticsSupported() && (
            <button type="button" role="switch" aria-checked={hapticsOn} onClick={() => setHapticsEnabled(!hapticsOn)} className={menuRow}>
              <span className="flex items-center gap-2.5">
                <Vibrate className="w-4 h-4 text-[var(--rw-muted)]" />
                Vibration on tap
              </span>
              <span className={menuValue}>{hapticsOn ? 'On' : 'Off'}</span>
            </button>
          )}
          {canInstall && (
            <button
              type="button"
              onClick={() => {
                setIsMenuOpen(false);
                install();
              }}
              className={menuRow}
            >
              <span className="flex items-center gap-2.5">
                <Download className="w-4 h-4 text-[var(--rw-muted)]" />
                Install Safarnama app
              </span>
              <span className={menuValue}>Free</span>
            </button>
          )}

          <div className="px-3 py-2.5">
            <span className="block text-[13px] mb-2">Accent colour</span>
            <div className="flex items-center gap-2">
              {ACCENT_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  title={p.label}
                  aria-label={`${p.label} accent`}
                  aria-pressed={accentColor === p.value}
                  onClick={() => setAccentColor(p.id)}
                  className="w-6 h-6 rounded-full transition ring-offset-2 ring-offset-[var(--rw-card)]"
                  style={{ backgroundColor: p.value, boxShadow: accentColor === p.value ? `0 0 0 2px var(--rw-card), 0 0 0 4px ${p.value}` : undefined }}
                />
              ))}
            </div>
          </div>

          <div className="px-3 py-2.5">
            <span className="block text-[13px] mb-2">Theme</span>
            <div className="grid grid-cols-2 gap-1.5">
              {UI_THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  title={t.description}
                  aria-pressed={uiTheme === t.id}
                  onClick={() => setUiTheme(t.id)}
                  className={`flex items-center gap-2 px-2.5 py-2 rounded-xl border text-[12px] transition ${
                    uiTheme === t.id
                      ? 'border-[var(--rw-primary)] bg-[var(--rw-primary-soft)] text-[var(--rw-primary)] font-semibold'
                      : 'border-[var(--rw-border)] hover:border-[var(--rw-primary)]'
                  }`}
                >
                  <span className="flex -space-x-1">
                    {t.preview.map((c, i) => (
                      <span key={i} className="w-3 h-3 rounded-full border border-black/10" style={{ backgroundColor: c }} />
                    ))}
                  </span>
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="my-1 border-t border-[var(--rw-border)]" />
          <button
            type="button"
            onClick={() => {
              setIsHowItWorksOpen(true);
              setIsMenuOpen(false);
            }}
            className={menuRow}
          >
            <span className="flex items-center gap-2.5">
              <Info className="w-4 h-4 text-[var(--rw-muted)]" />
              How it works
            </span>
          </button>
          <a href="https://www.irctc.co.in" target="_blank" rel="noopener noreferrer" onClick={() => setIsMenuOpen(false)} className={menuRow}>
            <span className="flex items-center gap-2.5">
              <ExternalLink className="w-4 h-4 text-[var(--rw-muted)]" />
              Book on official IRCTC
            </span>
          </a>
        </div>
      )}
    </div>
  );

  // Shared navigation (used on every page)
  const goHome = () => {
    handleResetSearch();
  };
  const openRecent = (r: RecentSearchItem) => {
    // Old searches may have a date that has passed: search tomorrow instead.
    const date = r.date && r.date >= localIsoDate() ? r.date : getTomorrowDateStr();
    executeSearch(r.from, r.to, date, quota);
  };
  const navProps = {
    onHome: goHome,
    recent: recentSearches,
    onOpenRecent: openRecent,
    onPnr: () => setIsPnrModalOpen(true),
    onAiAgent: () => openPage('agent'),
    tools: [
      { label: 'Live train map (track a train)', onClick: () => openMap() },
      { label: 'Seat-hop finder', onClick: () => openPage('seathop') },
      { label: 'Train + Bus', onClick: () => openPage('trainbus') },
      { label: 'Reach anyhow (urgent travel)', onClick: () => openPage('emergency') },
      { label: 'Via station (choose where you change)', onClick: () => openPage('via') },
      {
        label: openedAlertCount > 0 ? `Seat alerts (${openedAlertCount} open)` : `Seat alerts${seatAlerts.length ? ` (${seatAlerts.length})` : ''}`,
        onClick: () => setIsSeatAlertsOpen(true),
      },
      { label: 'How it works', onClick: () => setIsHowItWorksOpen(true) },
    ],
    settingsSlot: settingsMenu,
    toolsBadge: openedAlertCount,
  };

  // Edit search panel (results page): reuses the existing search fields and handlers.
  const editSearchPanel = (
    <form onSubmit={handleSearchSubmit} className="space-y-4" aria-label="Modify search">
      <SearchFieldsGrid
        fromStation={fromStation}
        toStation={toStation}
        setFromStation={setFromStation}
        setToStation={setToStation}
        handleSwap={handleSwap}
        journeyDate={journeyDate}
        setJourneyDate={setJourneyDate}
        quota={quota}
        setQuota={setQuota}
        travelClass={searchClass}
        setTravelClass={setSearchClass}
      />
      <div className="flex justify-end">
        <button
          type="submit"
          disabled={isSearching}
          className="w-full sm:w-auto h-12 px-8 rounded-full text-white text-[16px] font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60 shadow-md"
          style={{ background: 'linear-gradient(90deg, var(--rw-primary), color-mix(in srgb, var(--rw-primary) 70%, #22d3ee))' }}
        >
          <Search className="w-4 h-4" aria-hidden="true" />
          {isSearching ? 'Searching…' : 'Search trains'}
        </button>
      </div>
    </form>
  );

  return (
    <>
      {isBooting && <BootLoader onComplete={handleBootComplete} />}

      <div
        className={`rw ${isBooting ? '' : 'm-ready'} ${activeMode === 'AGENT' || activeMode === 'MAP' ? 'h-screen h-[100dvh] overflow-hidden' : 'min-h-screen'} flex flex-col`}
      >
        <a href="#main" className="rw-skip-link">Skip to main content</a>
        {showWorkspace ? (
          <WorkspaceNav {...navProps} onSearch={() => setIsEditOpen(true)} />
        ) : showHome || activeMode === 'MAP' ? null : (
          <WorkspaceNav
            {...navProps}
            page={activeMode === 'AGENT' ? 'agent' : activeMode === 'TRAINBUS' ? 'trainbus' : activeMode === 'EMERGENCY' ? 'emergency' : activeMode === 'VIA' ? 'via' : 'seathop'}
            onSearch={() => {
              // Back to the last train search made here, or the homepage form.
              const last = lastSearch.current;
              openEntry('search', last?.trip || null, last?.key);
            }}
          />
        )}

        {/* Main Body */}
        <EntryKeyContext.Provider value={nav.key}>
        {isOpeningLink ? (
          <main key="opening" id="main" tabIndex={-1} className="flex-1 w-full">
            <p role="status" className="py-24 text-center text-[15px] text-[var(--rw-muted)]">Opening your search…</p>
          </main>
        ) : activeMode === 'AGENT' ? (
          <main key="agent" id="main" tabIndex={-1} className="m-page flex-1 w-full mx-auto flex flex-col min-h-0 overflow-hidden">
            <AgentChatView
              onOpenSchedule={(tNo, tName, b, a) =>
                setActiveScheduleTrain({ no: tNo, name: tName, boarding: b, alighting: a })
              }
              onOpenCoachLayout={(tNo, tName) =>
                setActiveCoachTrain({ no: tNo, name: tName })
              }
              onOpenFareBreakdown={(f, tc, tNo, tName) =>
                setActiveFareBreakdown({ fare: f, travelClass: tc, trainNo: tNo, trainName: tName })
              }
              onOpenWatchdog={(tNo, tName, fStn, tStn, tc, legDate) =>
                setActiveWatchdog({ trainNo: tNo, trainName: tName, fromStn: fStn, toStn: tStn, travelClass: tc, date: legDate })
              }
              onOpenExportShare={cardHandlers.onOpenExportShare}
              onSwitchToOptimizer={(orig, dest) => {
                openPage('search');
                if (orig && dest) {
                  Promise.all([searchStations(orig), searchStations(dest)]).then(([fromMatches, toMatches]) => {
                    if (fromMatches && fromMatches.length > 0) setFromStation(fromMatches[0]);
                    if (toMatches && toMatches.length > 0) setToStation(toMatches[0]);
                  });
                }
              }}
            />
          </main>
        ) : activeMode === 'MAP' ? (
          // The map has its own top bar, so it gets the whole screen.
          <main key="map" id="main" tabIndex={-1} className="flex-1 w-full flex flex-col min-h-0 overflow-hidden">
            <Suspense fallback={<MapLoading />}>
              <LiveMapView
                pick={nav.map || NO_PICK}
                stepKey={nav.key}
                hasPrevious={!!nav.prev}
                onStep={stepMap}
                dialogOpen={isMapDialogOpen}
                onDialog={setIsMapDialogOpen}
                covered={popupOpen && !isMapDialogOpen}
                onHome={() => openPage('search')}
                onLiveStatus={(no, name) => setActiveScheduleTrain({ no, name, boarding: '', alighting: '', view: 'LIVE' })}
                onSearchFrom={async (code, name) => {
                  setFromStation(await loadStation(code, name));
                  openPage('search');
                }}
                onFindSeats={async (trainNo, from, to, date) => {
                  const [a, b] = await Promise.all([loadStation(from), loadStation(to)]);
                  openEntry('seathop', null, undefined, { draft: { trainNo, from: a, to: b, date, quota: 'GN', travelClass: 'ALL' } });
                }}
              />
            </Suspense>
          </main>
        ) : activeMode === 'VACANCY' ? (
          <main key="vacancy" id="main" tabIndex={-1} className="m-page flex-1 w-full">
            <VacancyFinderView key={nav.key} entry={nav} onSearch={(trip) => openEntry('seathop', trip)} />
          </main>
        ) : activeMode === 'VIA' ? (
          <main key="via" id="main" tabIndex={-1} className="m-page flex-1 w-full">
            <ViaStationView
              key={nav.key}
              entry={nav}
              onSearch={(trip) => openEntry('via', trip)}
              initialFrom={fromStation}
              initialTo={toStation}
              initialDate={journeyDate}
              initialQuota={quota}
              initialClass={searchClass}
              onSearchAnyStation={(from, to, date, q, cls) => {
                executeSearch(from, to, date, q, cls);
              }}
              onOpenSchedule={cardHandlers.onOpenSchedule}
              onOpenCoachLayout={cardHandlers.onOpenCoachLayout}
              onOpenFareBreakdown={cardHandlers.onOpenFareBreakdown}
              onOpenWatchdog={(no, name, fromStn, toStn, cls, legDate, q) =>
                setActiveWatchdog({ trainNo: no, trainName: name, fromStn, toStn, travelClass: cls, date: legDate, quota: q })
              }
              onShare={(itin, trip) => {
                setShareTrip(trip);
                setActiveExportShare(itin);
              }}
            />
          </main>
        ) : activeMode === 'TRAINBUS' || activeMode === 'EMERGENCY' ? (
          <main key={activeMode} id="main" tabIndex={-1} className="m-page flex-1 w-full">
            <TrainBusView
              key={nav.key}
              entry={nav}
              onSearch={(trip) => openEntry(nav.page, trip)}
              mode={activeMode === 'EMERGENCY' ? 'emergency' : 'mixed'}
              initialFrom={fromStation}
              initialTo={toStation}
              initialDate={journeyDate}
              onOpenSchedule={cardHandlers.onOpenSchedule}
              onOpenCoachLayout={cardHandlers.onOpenCoachLayout}
              onOpenFareBreakdown={cardHandlers.onOpenFareBreakdown}
              onOpenWatchdog={cardHandlers.onOpenWatchdog}
            />
          </main>
        ) : (
          <>
          {!hasSearched && (
            <HeroSection
              fromStation={fromStation}
              toStation={toStation}
              setFromStation={setFromStation}
              setToStation={setToStation}
              handleSwap={handleSwap}
              journeyDate={journeyDate}
              setJourneyDate={setJourneyDate}
              quota={quota}
              setQuota={setQuota}
              travelClass={searchClass}
              setTravelClass={setSearchClass}
              onSubmit={handleSearchSubmit}
              isSearching={isSearching}
              nav={
                <WorkspaceNav
                  {...navProps}
                  variant="hero"
                  // The search card tabs already cover Trains, Train + Bus, Reach anyhow, Via station, Seat-hop, PNR, Live map and the AI agent,
                  // so the homepage bar only links what the tabs don't.
                  tools={[
                    { label: seatAlerts.length ? `Seat alerts (${seatAlerts.length})` : 'Seat alerts', onClick: () => setIsSeatAlertsOpen(true) },
                    { label: 'How it works', onClick: () => setIsHowItWorksOpen(true) },
                  ]}
                  onSearch={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                />
              }
              tabs={[
                { label: 'Trains', icon: TrainFront, active: true },
                { label: 'Train + Bus', icon: Bus, onClick: () => openPage('trainbus') },
                { label: 'Reach anyhow', icon: Siren, onClick: () => openPage('emergency') },
                { label: 'Via station', icon: Waypoints, onClick: () => openPage('via') },
                { label: 'Seat-hop', icon: Shuffle, onClick: () => openPage('seathop') },
                { label: 'PNR status', icon: Ticket, onClick: () => setIsPnrModalOpen(true) },
                { label: 'Live map', icon: MapPinned, onClick: () => openMap() },
                { label: 'AI agent', icon: Bot, onClick: () => openPage('agent') },
              ]}
            />
          )}
          {hasSearched ? (
            <main key="results" id="main" tabIndex={-1} className="m-page flex-1 w-full">
              <ResultsWorkspace
                key={nav.key}
                fromStation={fromStation}
                toStation={toStation}
                journeyDate={journeyDate}
                searchClass={searchClass}
                quota={quota}
                routes={routes}
                isSearching={isSearching}
                searchStatusText={searchStatusText}
                fetchedAt={fetchedAt}
                checked={searchChecked}
                hasAi={searchHasAi}
                searchError={searchError}
                editOpen={isEditOpen}
                onEditSearch={() => setIsEditOpen((o) => !o)}
                editPanel={editSearchPanel}
                onSelectDate={handleDateStripSelect}
                onRefresh={() => executeSearch(fromStation, toStation, journeyDate, quota)}
                {...cardHandlers}
              />
            </main>
          ) : (
            <main key="home" id="main" tabIndex={-1} className="flex-1 w-full">
              <HomeHighlights
                recent={recentSearches}
                onOpenRecent={openRecent}
                onPickRoute={(from, to) => {
                  setFromStation(from);
                  setToStation(to);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            </main>
          )}
        </>
      )}
        </EntryKeyContext.Provider>

        {!online && (
          <div role="status" className="m-pop fixed z-[60] top-3 left-1/2 -translate-x-1/2 max-w-[calc(100vw-1.5rem)] whitespace-nowrap flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#1B2942] text-white text-[13px] font-medium shadow-lg no-print">
            <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
            You're offline · seats can't update
          </div>
        )}

        {scrolledFar && activeMode !== 'AGENT' && activeMode !== 'MAP' && (
          <button
            type="button"
            onClick={() => {
              haptic('tap');
              window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
            }}
            aria-label="Back to top"
            title="Back to top"
            className="m-totop m-pop m-press fixed z-30 right-4 sm:right-6 bottom-5 w-11 h-11 rounded-full bg-[var(--rw-card)] text-[var(--rw-text)] border border-[var(--rw-border)] shadow-[0_8px_24px_rgba(15,23,42,0.18)] flex items-center justify-center hover:border-[var(--rw-primary)] hover:text-[var(--rw-primary)] no-print"
          >
            <ArrowUp className="w-5 h-5" aria-hidden="true" />
          </button>
        )}

        {isPnrModalOpen && <PnrStatusModal onClose={() => setIsPnrModalOpen(false)} />}

        {/* Modal: Train Schedule & Platform Stops */}
        {activeScheduleTrain && (
          <TrainScheduleModal
            trainNo={activeScheduleTrain.no}
            trainName={activeScheduleTrain.name}
            boardingCode={activeScheduleTrain.boarding}
            alightingCode={activeScheduleTrain.alighting}
            initialView={activeScheduleTrain.view}
            onOpenMap={nav.map?.train === activeScheduleTrain.no ? undefined : () => openMap({ train: activeScheduleTrain.no })}
            onClose={() => setActiveScheduleTrain(null)}
          />
        )}

        {/* Modal: Coach Composition & Berth Seat Map */}
        {activeCoachTrain && (
          <CoachSeatVisualizerModal
            trainNo={activeCoachTrain.no}
            trainName={activeCoachTrain.name}
            isOpen={true}
            onClose={() => setActiveCoachTrain(null)}
          />
        )}

        {/* Modal: Official Fare Breakdown */}
        {activeFareBreakdown && (
          <FareBreakdownModal
            isOpen={true}
            fare={activeFareBreakdown.fare}
            travelClass={activeFareBreakdown.travelClass}
            trainNo={activeFareBreakdown.trainNo}
            trainName={activeFareBreakdown.trainName}
            onClose={() => setActiveFareBreakdown(null)}
          />
        )}

        {/* Modal: Seat Watchdog Alert Subscription */}
        {activeWatchdog && (
          <WatchdogModal
            isOpen={true}
            trainNo={activeWatchdog.trainNo}
            trainName={activeWatchdog.trainName}
            doj={activeWatchdog.date || journeyDate}
            fromStn={activeWatchdog.fromStn}
            toStn={activeWatchdog.toStn}
            travelClass={activeWatchdog.travelClass}
            quota={activeWatchdog.quota || quota}
            onClose={() => setActiveWatchdog(null)}
          />
        )}

        {/* Modal: Export & WhatsApp Travel Card */}
        {activeExportShare && (
          <ExportShareModal
            isOpen={true}
            itinerary={activeExportShare}
            fromName={shareTrip?.from || fromStation?.name || activeExportShare.origin}
            toName={shareTrip?.to || toStation?.name || activeExportShare.destination}
            doj={shareTrip?.date || journeyDate}
            onClose={() => setActiveExportShare(null)}
          />
        )}

        {isSeatAlertsOpen && (
          <SeatAlertsModal
            alerts={seatAlerts}
            isChecking={isCheckingAlerts}
            onCheckNow={() => runSeatAlertCheck(true)}
            onRemove={removeSeatAlert}
            onClose={() => setIsSeatAlertsOpen(false)}
          />
        )}

        {/* "How It Works" Modal */}
        {isHowItWorksOpen && (
          <Modal
            title="How Safarnama works"
            subtitle="Seven ways it finds a journey you can actually take"
            icon={<Info className="w-5 h-5" />}
            onClose={() => setIsHowItWorksOpen(false)}
            width="max-w-lg"
            footer={
              <button type="button" onClick={() => setIsHowItWorksOpen(false)} className="rw-btn-primary">
                Got it
              </button>
            }
          >
            <ol className="space-y-4">
              {[
                ['Direct trains, live', 'Checks every direct train between your stations, with live seat status and fares for each class.'],
                ['Same-train split', 'When the full journey is waitlisted, it looks for two tickets on the same train, split at a station on the way, so you keep your seat without changing trains.'],
                ['Board from the start', "Sometimes seats are free if you book from the train's starting station and board at yours. It shows you when that works."],
                ['One change, done safely', 'Finds two-train journeys through big junctions, with enough time to change and a cab estimate if the second train leaves from another station.'],
                ['Train + Bus', 'Mixes trains and government buses in any order, up to 5 legs, using live train seats and published state transport bus timetables. Private buses open on redBus.'],
                ['Reach anyhow', 'For urgent travel: tries every mix of trains and buses and only uses trains with a confirmed seat right now, with backup buses for every bus leg.'],
                ['Via station', 'You choose the station where you want to change. It only shows journeys through that station, with confirmed seats first.'],
              ].map(([title, text], i) => (
                <li key={title} className="flex gap-3">
                  <span className="w-7 h-7 shrink-0 rounded-full bg-[var(--rw-primary-soft)] text-[var(--rw-primary)] text-[13px] font-bold flex items-center justify-center">
                    {i + 1}
                  </span>
                  <div>
                    <p className="text-[15px] font-semibold">{title}</p>
                    <p className="text-[14px] text-[var(--rw-muted)] leading-relaxed">{text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Modal>
        )}

        {/* Footer on every page except the full-screen AI agent and map */}
        {activeMode !== 'AGENT' && activeMode !== 'MAP' && (
          <footer className="border-t border-[var(--rw-border)] mt-10 no-print">
            <div className="max-w-[1180px] mx-auto px-4 sm:px-6 py-7 flex flex-col sm:flex-row gap-4 sm:items-center sm:justify-between text-[13px] text-[var(--rw-muted)]">
              <div className="flex items-center gap-2.5">
                <img src="/safarnama-logo.png" alt="Safarnama" className="h-10 w-auto dark:hidden" />
                <img src="/safarnama-logo-light.png" alt="Safarnama" className="h-10 w-auto hidden dark:block" />
                <span>
                  <strong className="text-[var(--rw-text)]">Safarnama is an independent information site.</strong> It is not affiliated with,
                  endorsed by or run by IRCTC or Indian Railways. Tickets are booked only on the official IRCTC website or app.
                </span>
              </div>
              <a
                href="https://www.irctc.co.in"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-[var(--rw-primary)] font-medium hover:underline shrink-0"
              >
                Book on official IRCTC <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            </div>
            <div className="border-t border-[var(--rw-border)]">
              <div className="max-w-[1180px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row gap-2 sm:items-center sm:justify-between text-[13px] text-[var(--rw-muted)]">
                <span>
                  Designed by <span className="font-semibold text-[var(--rw-text)]">Aditya Meghwal</span>
                  {' · '}
                  <a
                    href="https://www.instagram.com/adityameghwall/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-[var(--rw-primary)] hover:underline"
                  >
                    <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <rect x="3" y="3" width="18" height="18" rx="5" />
                      <circle cx="12" cy="12" r="4" />
                      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
                    </svg>
                    @adityameghwall
                    <span className="sr-only"> on Instagram (opens in a new tab)</span>
                  </a>
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="inline-flex items-center h-6 px-2.5 rounded-full bg-[var(--rw-primary-soft)] text-[var(--rw-primary)] text-[12px] font-bold">Version 6</span>
                  <span className="inline-flex items-center h-6 px-2.5 rounded-full bg-[var(--rw-amber-soft)] text-[var(--rw-amber)] text-[12px] font-semibold">Still under development</span>
                </span>
              </div>
            </div>
          </footer>
        )}
      </div>
    </>
  );
};

export const App: React.FC = () => {
  return (
    <ToastProvider>
      <MainApp />
    </ToastProvider>
  );
};

export default App;
