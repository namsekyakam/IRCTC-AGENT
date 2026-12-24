import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { IRCTC_QUOTAS } from '../constants';
import { searchStations } from '../services/api';
import type { StationItem } from '../types';
import { localIsoDate, localIsoDateOffset } from './time';

/**
 * Every screen (homepage, tool pages, each search) is its own step in the browser's history and
 * has its own web address. That is what makes the back swipe, the back button and reload work.
 */

export type Page = 'search' | 'trainbus' | 'emergency' | 'via' | 'seathop' | 'agent' | 'map';

const TOOL_PAGES: Page[] = ['trainbus', 'emergency', 'via', 'seathop', 'agent', 'map'];

/** One submitted search. */
export interface Trip {
  from: StationItem;
  to: StationItem;
  /** YYYY-MM-DD */
  date: string;
  quota: string;
  travelClass: string;
  via?: StationItem;
  trainNo?: string;
}

/** Parts of the live map that have their own address, besides trains and stations. */
export const MAP_PARAMS = ['show', 'date', 'from', 'to', 'sort', 'ride', 'view', 'light', 'camera', 'side', 'km', 'sight'] as const;
export type MapParams = Partial<Record<(typeof MAP_PARAMS)[number], string>>;

/** What is open on the live train map: a train, a station or another panel. Nothing means the start of the map. */
export interface MapPick extends MapParams {
  train?: string;
  /** The day the train left its first station, YYYY-MM-DD. */
  day?: string;
  station?: string;
  /** Longitude and latitude. Kept out of the address, because it can be where the person is. */
  spot?: [number, number];
  /** What the spot is called, and what was typed in the map's search. Kept out of the address too. */
  label?: string;
  query?: string;
}

/** One step in the browser's history. `trip` is null on the homepage and on a tool's empty form. */
export interface Entry {
  key: string;
  page: Page;
  trip: Trip | null;
  /** What the form held when the person searched from it, so going back shows it filled in. */
  draft?: Trip;
  map?: MapPick;
  /** The step before this one is also Safarnama, so a Back button on the page can use it. */
  prev?: boolean;
}

interface HistoryState {
  entry: Entry;
  /** A popup is open on top of the screen: back closes it. */
  overlay?: boolean;
}

export const newKey = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/** "KANPUR - All Stations" means any station of that city. */
export const isWholeCity = (s: StationItem) => /all stations/i.test(s.name);

const flipDate = (d: string) => d.split('-').reverse().join('-'); // YYYY-MM-DD <-> DD-MM-YYYY

export function entryUrl({ page, trip, map }: Pick<Entry, 'page' | 'trip' | 'map'>): string {
  const p = new URLSearchParams();
  if (page !== 'search') p.set('page', page);
  if (trip) {
    if (trip.trainNo) p.set('train', trip.trainNo);
    p.set('from', trip.from.code);
    if (trip.via) {
      p.set('via', trip.via.code);
      if (isWholeCity(trip.via)) p.set('via_city', '1');
    }
    p.set('to', trip.to.code);
    p.set('date', flipDate(trip.date));
    if (page === 'search' || page === 'via') {
      p.set('quota', trip.quota);
      if (trip.travelClass !== 'ALL') p.set('class', trip.travelClass);
    }
  }
  if (page === 'map' && map) {
    if (map.train) p.set('train', map.train);
    if (map.train && map.day) p.set('day', map.day);
    if (map.station) p.set('station', map.station);
    for (const k of MAP_PARAMS) if (map[k]) p.set(k, map[k]);
  }
  const q = p.toString();
  return window.location.pathname + (q ? `?${q}` : '');
}

/** Dates that have passed can't be searched any more: use the next one that can. */
function usableDate(page: Page, iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return page === 'emergency' ? localIsoDate() : localIsoDateOffset(1);
  if (page === 'seathop' || iso >= localIsoDate()) return iso;
  return page === 'emergency' ? localIsoDate() : localIsoDateOffset(1);
}

const historyState = () => window.history.state as HistoryState | null;

export const overlayInHistory = () => !!historyState()?.overlay;

/** The step the browser is on, or null when it wasn't made by this site (a typed or shared link). */
export function historyEntry(): Entry | null {
  const e = historyState()?.entry;
  return e && typeof e.key === 'string' && e.page ? e : null;
}

/** The screen to open when the site loads: the one that was reloaded, or the one the link asks for. */
export function initialEntry(): { entry: Entry; needsNames: boolean; restored: boolean } {
  const saved = historyEntry();
  if (saved) {
    const trip = saved.trip && { ...saved.trip, date: usableDate(saved.page, saved.trip.date) };
    const sameDate = trip?.date === saved.trip?.date;
    return { entry: { ...saved, trip, key: sameDate ? saved.key : newKey() }, needsNames: false, restored: true };
  }
  const p = new URLSearchParams(window.location.search);
  const asked = p.get('page') as Page | null;
  const page: Page = asked && TOOL_PAGES.includes(asked) ? asked : 'search';
  if (page === 'map') {
    const map: MapPick = {};
    const no = p.get('train')?.trim().toUpperCase();
    const at = p.get('station')?.trim().toUpperCase();
    const day = p.get('day') || '';
    if (no) {
      map.train = no;
      // A run from more than a week ago or ahead isn't on the map: show the current one.
      if (/^\d{4}-\d{2}-\d{2}$/.test(day) && Math.abs(Date.parse(day) - Date.now()) < 7 * 86400000) map.day = day;
    } else if (at) map.station = at;
    for (const k of MAP_PARAMS) {
      const value = p.get(k)?.trim();
      if (value && value.length <= 40) map[k] = value;
    }
    return { entry: { key: newKey(), page, trip: null, map }, needsNames: false, restored: false };
  }
  const station = (name: string): StationItem | undefined => {
    const code = p.get(name)?.trim().toUpperCase();
    return code ? { code, name: code, city: '', state: '' } : undefined;
  };
  const from = station('from');
  const to = station('to');
  const via = station('via');
  if (via && p.get('via_city')) via.name = `${via.code} - All Stations`;
  const trainNo = p.get('train')?.trim() || undefined;
  const complete = from && to && page !== 'agent' && (page !== 'via' || via) && (page !== 'seathop' || trainNo);
  let trip: Trip | null = null;
  if (complete) {
    const quota = p.get('quota')?.toUpperCase();
    const raw = (p.get('date') || '').replace(/\//g, '-');
    trip = {
      from,
      to,
      date: usableDate(page, /^\d{2}-\d{2}-\d{4}$/.test(raw) ? flipDate(raw) : raw),
      quota: IRCTC_QUOTAS.find((q) => q.code === quota)?.code || 'GN',
      travelClass: p.get('class')?.toUpperCase() || 'ALL',
      ...(page === 'via' ? { via } : {}),
      ...(page === 'seathop' ? { trainNo } : {}),
    };
  }
  return { entry: { key: newKey(), page, trip }, needsNames: !!trip, restored: false };
}

/** The full station for a code. One we can't look up keeps the name it came with. */
export async function loadStation(code: string, name = code): Promise<StationItem> {
  const list = await searchStations(code).catch(() => [] as StationItem[]);
  return list.find((x) => x.code === code && !isWholeCity(x)) || { code, name, city: '', state: '' };
}

/** Links only carry station codes. Looks up the full stations; a code that can't be found stays as it is. */
export async function withStationNames(trip: Trip): Promise<Trip> {
  const full = async (s: StationItem): Promise<StationItem> => {
    const list = await searchStations(s.code).catch(() => [] as StationItem[]);
    const same = list.filter((x) => x.code === s.code);
    return same.find((x) => isWholeCity(x) === isWholeCity(s)) || (isWholeCity(s) ? s : same[0] || list[0] || s);
  };
  const [from, to, via] = await Promise.all([full(trip.from), full(trip.to), trip.via ? full(trip.via) : undefined]);
  return { ...trip, from, to, ...(via ? { via } : {}) };
}

export function writeEntry(entry: Entry, how: 'push' | 'replace') {
  const state: HistoryState = { entry };
  // A popup's own step is reused, so going back from the new screen doesn't stop at a closed popup.
  if (how === 'push' && !overlayInHistory()) window.history.pushState(state, '', entryUrl(entry));
  else window.history.replaceState(state, '', entryUrl(entry));
}

/** Keeps what was typed in a tool's form on its own step, before its results get a new one. */
export function saveDraft(draft: Trip) {
  const state = historyState();
  if (state?.entry && !state.entry.trip) window.history.replaceState({ ...state, entry: { ...state.entry, draft } }, '');
}

export function pushOverlay() {
  window.history.pushState({ ...historyState(), overlay: true }, '');
}

// ---------------------------------------------------------------------------
// What each step had on screen: results, filters, scroll. Kept in memory for going back,
// and in this tab's storage for reload.
// ---------------------------------------------------------------------------
const PREFIX = 'safarnama:';
const RESULTS = `${PREFIX}results:`;
const KEEP_RESULTS = 6;
const memory = new Map<string, unknown>();

function read<T>(name: string): T | undefined {
  if (memory.has(name)) return memory.get(name) as T;
  try {
    const raw = sessionStorage.getItem(name);
    if (raw === null) return undefined;
    const value = JSON.parse(raw) as T;
    memory.set(name, value);
    return value;
  } catch {
    return undefined;
  }
}

function write(name: string, value: unknown) {
  memory.set(name, value);
  try {
    sessionStorage.setItem(name, JSON.stringify(value));
  } catch {
    // Storage is full or blocked: going back still works from memory, reload searches again.
  }
}

function forget(name: string) {
  memory.delete(name);
  try {
    sessionStorage.removeItem(name);
  } catch {
    // Nothing stored.
  }
}

interface SavedResult<T> {
  at: number;
  data: T;
}

export const savedResult = <T,>(key: string): T | null => read<SavedResult<T>>(RESULTS + key)?.data ?? null;

function saveResult(key: string, data: unknown) {
  try {
    const old = Object.keys(sessionStorage)
      .filter((k) => k.startsWith(RESULTS) && k !== RESULTS + key)
      .map((k) => [k, read<SavedResult<unknown>>(k)?.at ?? 0] as const)
      .sort((a, b) => b[1] - a[1]);
    old.slice(KEEP_RESULTS - 1).forEach(([k]) => sessionStorage.removeItem(k));
  } catch {
    // Storage is blocked.
  }
  write(RESULTS + key, { at: Date.now(), data });
}

/** On reload, seats seen more than `maxMinutes` ago are checked again instead of shown. */
export function dropOldResult(key: string, maxMinutes: number) {
  const saved = read<SavedResult<unknown>>(RESULTS + key);
  if (saved && Date.now() - saved.at > maxMinutes * 60000) forget(RESULTS + key);
}

const running = new Map<string, Promise<unknown>>();

/** Runs a step's search once, even if the person leaves and comes back while it is loading. */
export function loadResult<T>(key: string, search: () => Promise<T>): Promise<T> {
  const current = running.get(key) as Promise<T> | undefined;
  if (current) return current;
  const p = search()
    .then((data) => {
      saveResult(key, data);
      return data;
    })
    .finally(() => running.delete(key));
  running.set(key, p);
  return p;
}

// Filters, sort and similar choices on a results page
const viewName = (key: string, name: string) => `${PREFIX}view:${key}:${name}`;

export const EntryKeyContext = createContext('');

/** Like useState, but the value is still there after going back to this screen or reloading it. */
export function usePageState<T>(name: string, initial: T) {
  const key = useContext(EntryKeyContext);
  const [value, setValue] = useState<T>(() => read<T>(viewName(key, name)) ?? initial);
  useEffect(() => {
    write(viewName(key, name), value);
  }, [key, name, value]);
  return [value, setValue] as const;
}

/** A new search from a results page keeps the choices named here. */
export function carryPageState(fromKey: string, toKey: string, names: string[]) {
  names.forEach((n) => {
    const v = read(viewName(fromKey, n));
    if (v !== undefined) write(viewName(toKey, n), v);
  });
}

/** Runs when one of `values` changes, but not when the screen first shows (its saved choices must survive that). */
export function useOnChange(run: () => void, values: unknown[]) {
  const last = useRef(values);
  useEffect(() => {
    const changed = values.some((v, i) => !Object.is(v, last.current[i]));
    last.current = values;
    if (changed) run();
  });
}

// Scroll position
export const saveScroll = (key: string) => write(`${PREFIX}scroll:${key}`, Math.round(window.scrollY));
export const savedScroll = (key: string) => read<number>(`${PREFIX}scroll:${key}`) ?? 0;

/** Scrolls to `y`, waiting briefly for the page to become tall enough. Stops if the person scrolls. */
export function restoreScroll(y: number) {
  const until = Date.now() + 1500;
  let stopped = false;
  const stop = () => {
    stopped = true;
  };
  const events = ['wheel', 'touchstart', 'keydown', 'mousedown'] as const;
  events.forEach((e) => window.addEventListener(e, stop, { passive: true, once: true }));
  const step = () => {
    if (!stopped) window.scrollTo(0, y);
    if (stopped || Math.abs(window.scrollY - y) <= 2 || Date.now() > until) {
      events.forEach((e) => window.removeEventListener(e, stop));
      return;
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  return stop;
}
