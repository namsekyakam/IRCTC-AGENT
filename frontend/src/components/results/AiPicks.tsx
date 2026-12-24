import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, ChevronDown, Sparkles } from 'lucide-react';
import type { RouteItinerary } from '../../types';
import { searchWithAi } from '../../services/api';
import type { AiSearchResponse } from '../../services/api';
import { useTheme } from '../../context/ThemeContext';
import { usePageState } from '../../utils/navigation';
import { formatDisplayTime } from '../../utils/time';
import { haptic } from '../../utils/haptics';
import { dayDiff, dayOffsetLabel, isChange, legArr, legDep, prettyStation } from './resultUtils';

interface AiState {
  key: string;
  loading: boolean;
  failed?: boolean;
  result?: AiSearchResponse;
}

export interface AiSearch {
  loading: boolean;
  failed: boolean;
  result: AiSearchResponse | null;
  found: RouteItinerary[];
}

const NONE: RouteItinerary[] = [];

/** Asks the AI about the search on screen. The normal results never wait for it. */
export function useAiSearch(q: { from?: string; to?: string; date: string; quota: string; travelClass: string; fetchedAt: string | null; ready: boolean }): AiSearch {
  const key = q.from && q.to ? [q.from, q.to, q.date, q.quota, q.travelClass, q.fetchedAt].join('|') : '';
  // Kept with the page, so going back or reloading doesn't ask again.
  const [saved, setSaved] = usePageState<AiState | null>('ai', null);
  const [state, setState] = useState<AiState | null>(saved);

  useEffect(() => {
    if (!q.ready || !key || state?.key === key) return;
    setState({ key, loading: true });
    const finish = (s: AiState) => {
      setState((cur) => (cur?.key === key ? s : cur));
      if (s.result) setSaved(s);
    };
    searchWithAi(q.from!, q.to!, q.date.split('-').reverse().join('-'), q.quota, q.travelClass === 'ALL' ? undefined : q.travelClass)
      .then((result) => finish({ key, loading: false, result }))
      .catch(() => finish({ key, loading: false, failed: true }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.ready, key]);

  const mine = state?.key === key ? state : null;
  const result = mine?.result && mine.result.status !== 'off' ? mine.result : null;
  return { loading: !!mine?.loading, failed: !!mine?.failed || result?.status === 'partial', result, found: result?.routes || NONE };
}

/** The normal results with the journeys the AI's stations brought, in one order. */
export function mergeAiRoutes(routes: RouteItinerary[], found: RouteItinerary[]): RouteItinerary[] {
  if (!found.length) return routes;
  const known = new Set(routes.map((r) => r.id));
  const added = found.filter((r) => !known.has(r.id)).map((r) => ({ ...r, ai_found: true }));
  return [...routes, ...added].sort((a, b) => b.score - a.score).map((r, i) => ({ ...r, rank: i + 1 }));
}

export const AiFoundBadge: React.FC = () => (
  <span className="inline-flex items-center gap-1 h-6 px-2.5 rounded-md bg-[var(--rw-primary-soft)] text-[var(--rw-primary)] text-[11px] font-bold tracking-wide">
    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" /> FOUND BY AI
  </span>
);

const listNames = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

/** Above the results: up to three journeys the AI recommends, and what it checked. */
export const AiPicks: React.FC<{ ai: AiSearch; routes: RouteItinerary[]; renderCard: (it: RouteItinerary) => React.ReactNode }> = ({ ai, routes, renderCard }) => {
  const { use12Hour } = useTheme();
  const [openId, setOpenId] = useState<string | null>(null);
  const picks = useMemo(() => {
    const byId = new Map(routes.map((r) => [r.id, r]));
    return (ai.result?.picks || []).flatMap((p) => {
      const route = byId.get(p.id); // a pick the filters hide is left out
      return route ? [{ route, reasons: p.reasons, cautions: p.cautions || [] }] : [];
    });
  }, [ai.result, routes]);

  if (ai.loading) {
    return (
      <p className="mb-4 rounded-[18px] border border-[var(--rw-border)] bg-[var(--rw-card)] px-4 sm:px-5 py-3 flex items-center gap-2.5 text-[13px] text-[var(--rw-text)]" role="status">
        <Sparkles className="w-4 h-4 shrink-0 text-[var(--rw-primary)] motion-safe:animate-pulse" aria-hidden="true" />
        AI is checking more stations and choosing the best journeys. The results below are ready to use.
      </p>
    );
  }
  if (!ai.result) return null;

  const stations = (ai.result.stations || []).map((s) => prettyStation(s.name));
  const found = ai.found.length;
  const left = ai.result.left_out || 0;
  const note = [
    stations.length > 0 &&
      `AI also checked changes at ${listNames(stations)}${
        found ? ` and found ${found + left} more ${found + left === 1 ? 'journey' : 'journeys'}, marked “Found by AI”${left ? ` (the best ${found} are listed)` : ''}.` : ', and found nothing better there.'
      }`,
    (ai.result.failed_lookups || 0) > 0 && 'Some of those seat checks got no answer.',
    ai.failed && 'The AI could not finish this time. The normal results below are not affected.',
  ].filter(Boolean);
  if (!picks.length && !note.length) return null;

  return (
    <section aria-label="AI picks" className="mb-4 rounded-[18px] border border-[var(--rw-border)] bg-[var(--rw-card)] overflow-hidden">
      {picks.length > 0 && (
        <>
          <h2 className="px-4 sm:px-5 pt-3.5 pb-2 flex items-center gap-2 text-[15px] font-bold text-[var(--rw-text)]">
            <Sparkles className="w-4 h-4 text-[var(--rw-primary)]" aria-hidden="true" /> AI picks for this trip
          </h2>
          <ul>
            {picks.map(({ route: r, reasons, cautions }) => {
              const first = r.legs[0];
              const last = r.legs[r.legs.length - 1];
              const open = openId === r.id;
              const later = dayOffsetLabel(dayDiff(first.dep_date, last.arr_date));
              const trains = [...new Set(r.legs.map((l) => l.train_no))].join(' + ');
              return (
                <li key={r.id} className="border-t border-[var(--rw-border)]">
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => {
                      haptic('select');
                      setOpenId(open ? null : r.id);
                    }}
                    className="w-full text-left px-4 sm:px-5 py-3 flex items-start sm:items-center gap-3 hover:bg-[var(--rw-bg)] transition-colors"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                        <span className="text-[17px] font-bold tabular-nums text-[var(--rw-text)]">
                          {formatDisplayTime(legDep(first), use12Hour)} → {formatDisplayTime(legArr(last), use12Hour)}
                          {later && <span className="ml-1.5 whitespace-nowrap text-[12px] font-semibold text-[var(--rw-amber)]">{later}</span>}
                        </span>
                        <span className="text-[13px] text-[var(--rw-muted)]">
                          {first.from} → {last.to} · {r.total_duration_str} · {isChange(r) ? `${trains}, change at ${prettyStation(first.to_name) || first.to}` : `${prettyStation(first.train_name)} ${trains}`}
                        </span>
                      </span>
                      <span className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                        {reasons.map((t) => (
                          <span key={t} className="inline-flex items-center gap-1 text-[13px] text-[var(--rw-text)]">
                            <Check className="w-3.5 h-3.5 shrink-0 text-[var(--rw-green)]" aria-hidden="true" /> {t}
                          </span>
                        ))}
                        {cautions.map((t) => (
                          <span key={t} className="inline-flex items-center gap-1 text-[13px] text-[var(--rw-amber)]">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> {t}
                          </span>
                        ))}
                      </span>
                    </span>
                    <span className="shrink-0 flex items-center gap-2">
                      {r.best_fare > 0 && <span className="text-[17px] font-bold tabular-nums text-[var(--rw-text)]">₹{r.best_fare.toLocaleString('en-IN')}</span>}
                      <ChevronDown className={`w-5 h-5 text-[var(--rw-muted)] transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
                    </span>
                  </button>
                  {open && <div className="px-2 sm:px-3 pb-3">{renderCard(r)}</div>}
                </li>
              );
            })}
          </ul>
        </>
      )}
      {note.length > 0 && (
        <p className={`px-4 sm:px-5 py-2.5 text-[13px] text-[var(--rw-muted)] ${picks.length ? 'border-t border-[var(--rw-border)]' : ''}`} role="status">
          {note.join(' ')}
        </p>
      )}
    </section>
  );
};
