import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ArrowRightLeft,
  Search,
  Info,
  ExternalLink,
  X,
  Sun,
  Moon,
  Zap,
  RotateCcw,
  Menu,
  Bot,
  Clock as ClockIcon,
} from 'lucide-react';
import { StationInput } from './components/StationInput';
import { HeroSection } from './components/HeroSection';
import { IRCTC_QUOTAS } from './constants';
import { PnrStatusModal } from './components/PnrStatusModal';
import { TrackTrainModal } from './components/TrackTrainModal';
import { AmbientRouteCanvas } from './components/AmbientRouteCanvas';
import { BootLoader } from './components/BootLoader';
import { TrainScheduleModal } from './components/TrainScheduleModal';
import { CoachSeatVisualizerModal } from './components/CoachSeatVisualizerModal';
import { FareBreakdownModal } from './components/FareBreakdownModal';
import { WatchdogModal } from './components/WatchdogModal';
import { ExportShareModal } from './components/ExportShareModal';
import { InteractiveTrainCanvas } from './components/InteractiveTrainCanvas';
import { AgentChatView } from './components/AgentChat/AgentChatView';
import { VacancyFinderView } from './components/VacancyFinderView';
import { ResultsWorkspace } from './components/results/ResultsWorkspace';
import { WorkspaceNav } from './components/results/WorkspaceNav';
import { ToastProvider, useToast } from './components/Toast';
import { useTheme, ACCENT_PRESETS, UI_THEMES } from './context/ThemeContext';
import { searchRoutesREST, searchStations } from './services/api';
import type { RouteItinerary, StationItem } from './types';

interface RecentSearchItem {
  from: StationItem;
  to: StationItem;
  date: string;
}

function getTomorrowDateStr(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().split('T')[0];
}

const TODAY_ISO = new Date().toISOString().split('T')[0];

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

function formatDDMMYYYYToISO(dateStr: string): string {
  if (!dateStr) return '';
  const clean = dateStr.includes('T') ? dateStr.split('T')[0] : dateStr;
  const separator = clean.includes('-') ? '-' : clean.includes('/') ? '/' : '';
  if (!separator) return clean;
  const parts = clean.split(separator);
  if (parts.length === 3) {
    if (parts[2].length === 4) {
      // DD-MM-YYYY -> YYYY-MM-DD
      return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
    }
    if (parts[0].length === 4) {
      // Already YYYY-MM-DD
      return `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
    }
  }
  return clean;
}

const MainApp: React.FC = () => {
  const { showToast } = useToast();
  const { toggleTheme, isDark, use12Hour, toggleTimeFormat, uiTheme, setUiTheme, accentColor, setAccentColor } = useTheme();

  // Boot sequence state: Display the iconic train boot loader on page refresh/load
  const [isBooting, setIsBooting] = useState<boolean>(true);

  // Menu bar dropdown state
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Active App Mode: 'OPTIMIZER' (Direct Search Engine - Default) or 'AGENT' (AI Chat Copilot)
  const [activeMode, setActiveMode] = useState<'AGENT' | 'OPTIMIZER' | 'VACANCY'>('OPTIMIZER');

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
  const [fromStation, setFromStation] = useState<StationItem | null>(null);
  const [toStation, setToStation] = useState<StationItem | null>(null);
  const [journeyDate, setJourneyDate] = useState<string>(getTomorrowDateStr());
  const [quota, setQuota] = useState('GN');
  // Class chosen in the search form (sent to the API and shown in the summary strip).
  const [searchClass, setSearchClass] = useState('ALL');

  // Search state & results
  const [routes, setRoutes] = useState<RouteItinerary[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchStatusText, setSearchStatusText] = useState('');
  const [hasSearched, setHasSearched] = useState(false);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [isEditOpen, setIsEditOpen] = useState(false);

  const [isPnrModalOpen, setIsPnrModalOpen] = useState(false);
  const [isTrackModalOpen, setIsTrackModalOpen] = useState(false);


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
  } | null>(null);

  const [activeExportShare, setActiveExportShare] = useState<RouteItinerary | null>(null);

  // UI state
  const [isHowItWorksOpen, setIsHowItWorksOpen] = useState(false);
  const [recentSearches, setRecentSearches] = useState<RecentSearchItem[]>([]);

  const handleBootComplete = useCallback(() => {
    setIsBooting(false);
  }, []);

  // URL Query Sync on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const fromCode = params.get('from');
    const toCode = params.get('to');
    const dateParam = params.get('date');
    const quotaParam = params.get('quota');

    if (quotaParam) setQuota(quotaParam);
    if (dateParam) {
      if (dateParam.includes('-') && dateParam.split('-')[0].length === 2) {
        setJourneyDate(formatDDMMYYYYToISO(dateParam));
      } else {
        setJourneyDate(dateParam);
      }
    }

    if (fromCode && toCode) {
      Promise.all([searchStations(fromCode), searchStations(toCode)])
        .then(([fromMatches, toMatches]) => {
          if (fromMatches && fromMatches.length > 0) setFromStation(fromMatches[0]);
          if (toMatches && toMatches.length > 0) setToStation(toMatches[0]);
        })
        .catch(console.error);
    }
  }, []);

  // Load recent searches from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem('irctc_agent_recent_searches');
      if (stored) {
        setRecentSearches(JSON.parse(stored).slice(0, 5));
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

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

  // Swap Stations
  const handleSwap = () => {
    const temp = fromStation;
    setFromStation(toStation);
    setToStation(temp);
  };

  // Reset Search & Recommendations
  const handleResetSearch = useCallback(() => {
    setFromStation(null);
    setToStation(null);
    setJourneyDate(getTomorrowDateStr());
    setQuota('GN');
    setSearchClass('ALL');
    setRoutes([]);
    setHasSearched(false);
    setFetchedAt(null);
    setSearchError(null);
    setIsEditOpen(false);
    window.history.replaceState(null, '', window.location.pathname);
    showToast('Search reset successfully', 'info');
  }, [showToast]);

  // Execute Search
  const executeSearch = useCallback(
    async (src: StationItem | null, dst: StationItem | null, date: string, qCode: string, cls: string = searchClass) => {
      if (!src || !dst) {
        showToast('Please select both Origin and Destination stations', 'error');
        return;
      }
      if (src.code === dst.code) {
        showToast('Origin and Destination stations cannot be identical', 'error');
        return;
      }

      setIsSearching(true);
      setSearchStatusText('Checking direct trains and connections with live availability…');
      setRoutes([]);
      setHasSearched(true);
      setSearchError(null);
      setFetchedAt(null);
      setIsEditOpen(false);

      const formattedDate = formatDateToDDMMYYYY(date);

      // Update URL search query
      const urlParams = new URLSearchParams({
        from: src.code,
        to: dst.code,
        date: formattedDate,
        quota: qCode,
      });
      window.history.replaceState(null, '', `?${urlParams.toString()}`);

      try {
        saveRecentSearch(src, dst, date);
        setSearchStatusText('Checking direct trains, same-train splits and connections through nearby junctions…');

        const resp = await searchRoutesREST(src.code, dst.code, formattedDate, qCode, cls !== 'ALL' ? cls : undefined);

        if (resp.status === 'success') {
          setRoutes(resp.routes || []);
          setFetchedAt(resp.fetched_at || null);
        } else {
          setSearchError('The search did not return any results. Please try again.');
        }
      } catch (err: any) {
        console.error('Search failure:', err);
        setSearchError(err?.message || 'Search failed. Please try again.');
        showToast(err?.message || 'Search failed. Please try again.', 'error');
      } finally {
        setIsSearching(false);
        setSearchStatusText('');
      }
    },
    [searchClass, showToast, saveRecentSearch]
  );

  const handleSearchSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    executeSearch(fromStation, toStation, journeyDate, quota);
  };

  // Date strip selection handler
  const handleDateStripSelect = (isoDate: string) => {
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
    onOpenWatchdog: (no: string, name: string, fromStn: string, toStn: string, cls: string) =>
      setActiveWatchdog({ trainNo: no, trainName: name, fromStn, toStn, travelClass: cls }),
    onOpenExportShare: (itin: RouteItinerary) => setActiveExportShare(itin),
  };

  const showWorkspace = activeMode === 'OPTIMIZER' && hasSearched;

  // Settings menu (shared by the home header and the results navigation)
  const settingsMenu = (

                <div className="relative" ref={menuRef}>
                  <button
                    type="button"
                    onClick={() => setIsMenuOpen((prev) => !prev)}
                    title="Menu & Settings"
                    aria-label="Toggle menu"
                    className="p-1.5 sm:px-3 sm:py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:border-zinc-900 dark:hover:border-zinc-100 text-zinc-800 dark:text-zinc-200 transition bg-white dark:bg-zinc-900 active:scale-95 flex items-center gap-1.5 cursor-pointer shadow-xs relative z-50"
                  >
                    {isMenuOpen ? <X className="w-4 h-4 text-zinc-700 dark:text-zinc-300" /> : <Menu className="w-4 h-4 text-zinc-700 dark:text-zinc-300" />}
                    <span className="hidden sm:inline text-xs font-mono font-bold">Settings</span>
                  </button>

                  {/* Backdrop overlay on mobile */}
                  {isMenuOpen && (
                    <div
                      className="fixed inset-0 bg-black/40 backdrop-blur-2xs z-40 sm:hidden"
                      onClick={() => setIsMenuOpen(false)}
                      aria-hidden="true"
                    />
                  )}

                  {/* Dropdown Menu */}
                  {isMenuOpen && (
                    <div className="absolute right-0 top-full mt-2 w-64 max-w-[calc(100vw-2rem)] glass-card bg-white/98 dark:bg-zinc-900/98 backdrop-blur-md border border-zinc-200 dark:border-zinc-800 rounded-2xl p-1.5 shadow-2xl z-50 animate-slide-up divide-y divide-zinc-100 dark:divide-zinc-800 ring-1 ring-black/5 dark:ring-white/10">
                      {/* Search Experience Mode Switcher */}
                      <div className="py-1 space-y-1">
                        <div className="px-3 py-1 text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400">
                          Search Mode
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveMode('OPTIMIZER');
                            setIsMenuOpen(false);
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-mono font-medium transition cursor-pointer ${
                            activeMode === 'OPTIMIZER'
                              ? 'bg-orange-500/10 text-orange-600 dark:text-orange-400 font-bold border border-orange-500/20'
                              : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <Zap className="w-4 h-4 text-amber-500" />
                            <span>Direct Optimizer (Default)</span>
                          </span>
                          {activeMode === 'OPTIMIZER' && <span className="w-2 h-2 rounded-full bg-emerald-500" />}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setActiveMode('AGENT');
                            setIsMenuOpen(false);
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-mono font-medium transition cursor-pointer ${
                            activeMode === 'AGENT'
                              ? 'bg-orange-500/10 text-orange-600 dark:text-orange-400 font-bold border border-orange-500/20'
                              : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <Bot className="w-4 h-4 text-orange-500" />
                            <span>IRCTC AGENT (AI Chat)</span>
                          </span>
                          {activeMode === 'AGENT' && <span className="w-2 h-2 rounded-full bg-emerald-500" />}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setActiveMode('VACANCY');
                            setIsMenuOpen(false);
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-mono font-medium transition cursor-pointer ${
                            activeMode === 'VACANCY'
                              ? 'bg-orange-500/10 text-orange-600 dark:text-orange-400 font-bold border border-orange-500/20'
                              : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <Search className="w-4 h-4 text-emerald-500" />
                            <span>Seat-Hop Finder</span>
                          </span>
                          {activeMode === 'VACANCY' && <span className="w-2 h-2 rounded-full bg-emerald-500" />}
                        </button>
                      </div>

                      <div className="py-1 space-y-0.5">
                        {/* Theme Toggle Inside Menu Bar */}
                        <button
                          type="button"
                          onClick={() => {
                            toggleTheme();
                          }}
                          className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-mono font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-zinc-600" />}
                            <span>Theme</span>
                          </span>
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 font-bold">
                            {isDark ? 'Dark' : 'Light'}
                          </span>
                        </button>

                        {/* 12hr / 24hr Time Format Toggle */}
                        <button
                          type="button"
                          onClick={toggleTimeFormat}
                          className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-mono font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            <ClockIcon className="w-4 h-4 text-zinc-600 dark:text-zinc-400" />
                            <span>Time Format</span>
                          </span>
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 font-bold">
                            {use12Hour ? '12-Hour (AM/PM)' : '24-Hour'}
                          </span>
                        </button>

                        {/* Accent Colour Picker */}
                        <div className="px-3 py-2">
                          <span className="text-[10px] font-mono uppercase text-zinc-400 font-bold block mb-1.5">Accent Colour</span>
                          <div className="flex items-center gap-2">
                            {ACCENT_PRESETS.map(p => (
                              <button
                                key={p.id}
                                type="button"
                                title={p.label}
                                onClick={() => setAccentColor(p.id)}
                                className="w-5 h-5 rounded-full border-2 transition"
                                style={{ backgroundColor: p.value, borderColor: accentColor === p.value ? '#18181b' : 'transparent' }}
                              />
                            ))}
                          </div>
                        </div>

                        {/* UI Theme Presets */}
                        <div className="px-3 py-2">
                          <span className="text-[10px] font-mono uppercase text-zinc-400 font-bold block mb-1.5">App Theme</span>
                          <div className="grid grid-cols-3 gap-1.5">
                            {UI_THEMES.map(t => (
                              <button
                                key={t.id}
                                type="button"
                                title={t.description}
                                onClick={() => setUiTheme(t.id)}
                                className={`flex flex-col items-center gap-1 p-1.5 rounded-lg border text-[10px] font-mono transition ${
                                  uiTheme === t.id ? 'border-zinc-900 dark:border-white bg-zinc-100 dark:bg-zinc-800' : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
                                }`}
                              >
                                <span className="flex gap-0.5">
                                  {t.preview.map((c, i) => (
                                    <span key={i} className="w-2.5 h-2.5 rounded-full border border-black/10" style={{ backgroundColor: c }} />
                                  ))}
                                </span>
                                {t.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* How To Know / How It Works Button Inside Menu Bar */}
                        <button
                          type="button"
                          onClick={() => {
                            setIsHowItWorksOpen(true);
                            setIsMenuOpen(false);
                          }}
                          className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-mono font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            <Info className="w-4 h-4 text-zinc-600 dark:text-zinc-400" />
                            <span>How It Works</span>
                          </span>
                          <span className="text-[10px] text-zinc-400 font-mono font-medium">Guide</span>
                        </button>
                      </div>

                      <div className="pt-1">
                        {/* Official IRCTC Link */}
                        <a
                          href="https://www.irctc.co.in"
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => setIsMenuOpen(false)}
                          className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-mono font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
                        >
                          <span className="flex items-center gap-2">
                            <ExternalLink className="w-3.5 h-3.5 text-zinc-400" />
                            <span>Official IRCTC</span>
                          </span>
                        </a>
                      </div>
                    </div>
                  )}
                </div>
  );

  // Edit search panel (results page): reuses the existing search fields and handlers.
  const editSearchPanel = (
    <form
      onSubmit={handleSearchSubmit}
      className="rounded-[18px] border border-[var(--rw-border)] bg-[var(--rw-card)] p-4 sm:p-6 space-y-4"
      aria-label="Edit search"
    >
      <div className="grid grid-cols-1 md:grid-cols-11 gap-3 items-end">
        <div className="md:col-span-5">
          <StationInput label="From Station" value={fromStation} onChange={setFromStation} placeholder="Search origin station or city..." />
        </div>
        <div className="md:col-span-1 flex items-center justify-center">
          <button
            type="button"
            onClick={handleSwap}
            title="Swap origin and destination"
            aria-label="Swap origin and destination"
            className="rw-btn-secondary w-10 h-10 rounded-xl flex items-center justify-center"
          >
            <ArrowRightLeft className="w-4 h-4 rotate-90 md:rotate-0" />
          </button>
        </div>
        <div className="md:col-span-5">
          <StationInput label="To Station" value={toStation} onChange={setToStation} placeholder="Search destination station or city..." />
        </div>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <label className="col-span-2 md:col-span-1 block">
          <span className="block text-[12px] font-medium text-[var(--rw-muted)] mb-1.5">Journey date</span>
          <input
            type="date"
            value={journeyDate}
            min={TODAY_ISO}
            onChange={(e) => setJourneyDate(e.target.value)}
            className="w-full h-11 px-3 rounded-xl border border-[var(--rw-border)] bg-[var(--rw-card)] text-[15px] text-[var(--rw-text)]"
          />
        </label>
        <label className="block">
          <span className="block text-[12px] font-medium text-[var(--rw-muted)] mb-1.5">Quota</span>
          <select
            value={quota}
            onChange={(e) => setQuota(e.target.value)}
            className="w-full h-11 px-3 rounded-xl border border-[var(--rw-border)] bg-[var(--rw-card)] text-[15px] text-[var(--rw-text)]"
          >
            {IRCTC_QUOTAS.map((q) => (
              <option key={q.code} value={q.code}>
                {q.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="block text-[12px] font-medium text-[var(--rw-muted)] mb-1.5">Class</span>
          <select
            value={searchClass}
            onChange={(e) => setSearchClass(e.target.value)}
            className="w-full h-11 px-3 rounded-xl border border-[var(--rw-border)] bg-[var(--rw-card)] text-[15px] text-[var(--rw-text)]"
          >
            <option value="ALL">All classes</option>
            <option value="1A">AC First Class (1A)</option>
            <option value="2A">AC 2 Tier (2A)</option>
            <option value="3A">AC 3 Tier (3A)</option>
            <option value="3E">AC 3 Economy (3E)</option>
            <option value="SL">Sleeper (SL)</option>
            <option value="CC">AC Chair Car (CC)</option>
            <option value="2S">Second Sitting (2S)</option>
          </select>
        </label>
        <div className="col-span-2 md:col-span-1 flex items-end">
          <button
            type="submit"
            disabled={isSearching}
            className="w-full h-11 rounded-xl bg-[var(--rw-primary)] text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <Search className="w-4 h-4" aria-hidden="true" />
            {isSearching ? 'Searching…' : 'Search trains'}
          </button>
        </div>
      </div>
    </form>
  );

  return (
    <>
      {isBooting && <BootLoader onComplete={handleBootComplete} />}

      <div
        className={`${activeMode === 'AGENT' ? 'h-screen h-[100dvh] overflow-hidden' : 'min-h-screen'} ${showWorkspace ? 'rw' : 'text-zinc-900 dark:text-zinc-100'} flex flex-col font-sans`}
        style={showWorkspace ? undefined : { backgroundColor: 'var(--surface-bg)' }}
      >
        {showWorkspace ? (
          <WorkspaceNav
            onHome={handleResetSearch}
            onSearch={() => setIsEditOpen(true)}
            recent={recentSearches}
            onOpenRecent={(r) => {
              setFromStation(r.from);
              setToStation(r.to);
              setJourneyDate(r.date);
              executeSearch(r.from, r.to, r.date, quota);
            }}
            onPnr={() => setIsPnrModalOpen(true)}
            tools={[
              { label: 'Track a train (live status)', onClick: () => setIsTrackModalOpen(true) },
              { label: 'Seat-hop finder', onClick: () => setActiveMode('VACANCY') },
              { label: 'Ask the AI agent', onClick: () => setActiveMode('AGENT') },
              { label: 'How it works', onClick: () => setIsHowItWorksOpen(true) },
            ]}
            settingsSlot={settingsMenu}
          />
        ) : (

        <header className="relative border-b border-zinc-200/80 dark:border-zinc-800/80 glass-card bg-white/80 dark:bg-zinc-950/80 backdrop-blur-md sticky top-0 z-40 no-print transition-all">
          {/* Three.js Ambient Particle Grid Canvas (isolated overflow) */}
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            <AmbientRouteCanvas
              isSearching={isSearching}
              className="w-full h-full opacity-30 dark:opacity-20 pointer-events-none"
            />
          </div>

          <div className="relative max-w-6xl mx-auto px-3.5 sm:px-6 py-3 sm:py-4">
            <div className="flex items-center justify-between gap-3">
              {/* Brand & Tagline - Doubles as Home Button */}
              <button
                type="button"
                onClick={() => {
                  setActiveMode('OPTIMIZER');
                  handleResetSearch();
                }}
                title="Go to Home"
                className="flex items-center gap-2 sm:gap-2.5 min-w-0 cursor-pointer group"
              >
                <span className="w-8 h-8 sm:w-10 sm:h-10 flex items-center justify-center shrink-0 transition group-hover:opacity-90">
                  <img src="/favicon.svg" alt="IRCTC AGENT" className="w-full h-full object-contain" />
                </span>
                <div className="flex flex-col min-w-0 text-left">
                  <h1 className="text-base sm:text-xl md:text-2xl font-black tracking-tight font-mono text-zinc-950 dark:text-white leading-tight">
                    IRCTC AGENT
                  </h1>
                  <p className="text-[11px] sm:text-xs font-mono text-zinc-500 dark:text-zinc-400 font-medium leading-tight truncate">
                    Book Your Last Available Ticket.
                  </p>
                </div>
              </button>

              {/* Navigation Menu Bar */}
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                {/* 8,566 Stations - Desktop only */}
                <span className="hidden md:inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 font-mono text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  8,566 STATIONS
                </span>

                {/* Reset Search Button in Header */}
                {(fromStation || toStation || hasSearched) && (
                  <button
                    type="button"
                    onClick={handleResetSearch}
                    title="Reset search and return to initial view"
                    className="p-1.5 sm:px-3 sm:py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:border-zinc-900 dark:hover:border-zinc-100 text-xs font-mono font-medium text-zinc-700 dark:text-zinc-300 transition bg-white dark:bg-zinc-900 active:scale-95 flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                    <span className="hidden sm:inline">Reset</span>
                  </button>
                )}

                {/* Menu Bar with Search Mode, Theme, and How It Works */}
                {settingsMenu}
              </div>
            </div>
          </div>
        </header>
        )}

        {/* Main Body */}
        {activeMode === 'AGENT' ? (
          <main className="flex-1 w-full mx-auto flex flex-col min-h-0 overflow-hidden">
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
              onOpenWatchdog={(tNo, tName, fStn, tStn, tc) =>
                setActiveWatchdog({ trainNo: tNo, trainName: tName, fromStn: fStn, toStn: tStn, travelClass: tc })
              }
              onOpenExportShare={(it) => setActiveExportShare(it)}
              onSwitchToOptimizer={(orig, dest) => {
                setActiveMode('OPTIMIZER');
                if (orig && dest) {
                  Promise.all([searchStations(orig), searchStations(dest)]).then(([fromMatches, toMatches]) => {
                    if (fromMatches && fromMatches.length > 0) setFromStation(fromMatches[0]);
                    if (toMatches && toMatches.length > 0) setToStation(toMatches[0]);
                  });
                }
              }}
            />
          </main>
        ) : activeMode === 'VACANCY' ? (
          <main className="flex-1 w-full">
            <VacancyFinderView />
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
              onSubmit={handleSearchSubmit}
              isSearching={isSearching}
            />
          )}
          {hasSearched ? (
            <main className="flex-1 w-full">
              <ResultsWorkspace
                fromStation={fromStation}
                toStation={toStation}
                journeyDate={journeyDate}
                searchClass={searchClass}
                quota={quota}
                routes={routes}
                isSearching={isSearching}
                searchStatusText={searchStatusText}
                fetchedAt={fetchedAt}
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
            <main className="flex-1 max-w-6xl w-full mx-auto px-3.5 sm:px-6 py-4 sm:py-6 space-y-4 sm:space-y-5">
              {/* Realistic 3D Interactive Moving Train Visualizer (before search) - Hidden on mobile screens */}
              <div className="hidden md:block max-w-4xl mx-auto w-full space-y-4 animate-slide-up">
                <InteractiveTrainCanvas isDark={isDark} />
              </div>
            </main>
          )}
        </>
      )}

        {isPnrModalOpen && <PnrStatusModal onClose={() => setIsPnrModalOpen(false)} />}

        {isTrackModalOpen && (
          <TrackTrainModal
            onClose={() => setIsTrackModalOpen(false)}
            onTrack={(no, name) => {
              setIsTrackModalOpen(false);
              setActiveScheduleTrain({ no, name, boarding: '', alighting: '', view: 'LIVE' });
            }}
          />
        )}

        {/* Modal: Train Schedule & Platform Stops */}
        {activeScheduleTrain && (
          <TrainScheduleModal
            trainNo={activeScheduleTrain.no}
            trainName={activeScheduleTrain.name}
            boardingCode={activeScheduleTrain.boarding}
            alightingCode={activeScheduleTrain.alighting}
            initialView={activeScheduleTrain.view}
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
            doj={journeyDate}
            fromStn={activeWatchdog.fromStn}
            toStn={activeWatchdog.toStn}
            travelClass={activeWatchdog.travelClass}
            quota={quota}
            onClose={() => setActiveWatchdog(null)}
          />
        )}

        {/* Modal: Export & WhatsApp Travel Card */}
        {activeExportShare && (
          <ExportShareModal
            isOpen={true}
            itinerary={activeExportShare}
            fromName={fromStation?.name || activeExportShare.origin}
            toName={toStation?.name || activeExportShare.destination}
            doj={journeyDate}
            onClose={() => setActiveExportShare(null)}
          />
        )}

        {/* "How It Works" Modal */}
        {isHowItWorksOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs">
            <div className="bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 animate-slide-up">
              <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-3">
                <div className="flex items-center gap-2">
                  <span className="p-1.5 rounded bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 font-mono text-xs font-bold">
                    <Info className="w-4 h-4" />
                  </span>
                  <h3 className="font-mono font-bold text-sm uppercase text-zinc-950 dark:text-white">
                    How IRCTC AGENT Works
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsHowItWorksOpen(false)}
                  className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3 text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed font-sans">
                <div className="flex items-start gap-2.5">
                  <span className="font-mono font-bold text-zinc-950 dark:text-white bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5 rounded text-[10px]">
                    01
                  </span>
                  <p>
                    <strong>Live Direct Search:</strong> Queries all direct Indian Railways trains between your
                    origin and destination for real-time seat availability across all 8 IRCTC travel quotas.
                  </p>
                </div>

                <div className="flex items-start gap-2.5">
                  <span className="font-mono font-bold text-zinc-950 dark:text-white bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5 rounded text-[10px]">
                    02
                  </span>
                  <p>
                    <strong>Same-Train Split Trick:</strong> When end-to-end tickets are waitlisted, discovers intermediate
                    station split tickets on the <em>exact same train</em>, letting you travel on the same physical seat without changing trains!
                  </p>
                </div>

                <div className="flex items-start gap-2.5">
                  <span className="font-mono font-bold text-zinc-950 dark:text-white bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5 rounded text-[10px]">
                    03
                  </span>
                  <p>
                    <strong>Alternate Boarding Lifehack:</strong> Books from the train's originating terminal where General Quota
                    is abundantly confirmed, while officially boarding at your local station with zero penalty.
                  </p>
                </div>

                <div className="flex items-start gap-2.5">
                  <span className="font-mono font-bold text-zinc-950 dark:text-white bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5 rounded text-[10px]">
                    04
                  </span>
                  <p>
                    <strong>Corridor Geometry & Safety:</strong> Evaluates comfortable 1-transfer connections across junction hubs
                    with cross-terminal taxi buffer calculation and 5-day availability comparison.
                  </p>
                </div>
              </div>

              <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 flex justify-end">
                <button
                  type="button"
                  onClick={() => setIsHowItWorksOpen(false)}
                  className="px-4 py-2 bg-zinc-950 dark:bg-white hover:bg-zinc-800 dark:hover:bg-zinc-200 text-white dark:text-zinc-950 font-mono text-xs font-bold rounded-lg transition"
                >
                  Got It
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Footer (Rendered only on Direct Optimizer / Seat-Hop Finder modes, hidden in Agent Chat full screen) */}
        {((activeMode === 'OPTIMIZER' && !hasSearched) || activeMode === 'VACANCY') && (
          <footer className="border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 py-6 mt-12 text-center text-xs font-mono text-zinc-500 dark:text-zinc-400 no-print">
            <div className="max-w-6xl mx-auto px-4 space-y-3">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-zinc-900 dark:text-white">IRCTC AGENT</span>
                  <span>&bull;</span>
                  <span>v2.0</span>
                  <span>&bull;</span>
                  <span className="font-medium text-zinc-700 dark:text-zinc-300">@dlife</span>
                </div>

                <div className="flex items-center gap-4 text-zinc-600 dark:text-zinc-400">
                  <a
                    href="https://www.irctc.co.in"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-zinc-950 dark:hover:text-white transition flex items-center gap-1"
                  >
                    <span>Official IRCTC Portal</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
              <p className="text-[11px] text-zinc-400 dark:text-zinc-600 max-w-2xl mx-auto">
                IRCTC AGENT is an independent, experimental personal project. It is not affiliated with, endorsed by, or an official
                service of Indian Railways or IRCTC. Always verify booking details on the official IRCTC portal.
              </p>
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
