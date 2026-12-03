import React from 'react';
import { ArrowRight, History, Search, Trash2, X } from 'lucide-react';
import type { StationItem } from '../../types';
import { formatLongDate, parseIso, toIso } from '../results/resultUtils';

export interface RecentJourney {
  from: StationItem;
  to: StationItem;
  date: string;
}

interface JourneysPageProps {
  recent: RecentJourney[];
  onOpen: (r: RecentJourney) => void;
  onRemove: (r: RecentJourney) => void;
  onClear: () => void;
  onNewSearch: () => void;
}

/** "My journeys": recent searches saved on this device, ready to run again. */
export const JourneysPage: React.FC<JourneysPageProps> = ({ recent, onOpen, onRemove, onClear, onNewSearch }) => {
  const todayIso = toIso(new Date());
  return (
    <div className="max-w-[880px] mx-auto px-4 sm:px-6 pt-7 sm:pt-10 pb-12">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
        <div>
          <h1 className="text-[26px] sm:text-[30px] font-bold tracking-tight text-[var(--rw-text)]">My journeys</h1>
          <p className="text-[14px] text-[var(--rw-muted)] mt-1">Your recent searches, saved only in this browser. Open one to search it again with fresh availability.</p>
        </div>
        {recent.length > 0 && (
          <button type="button" onClick={onClear} className="rw-btn-ghost">
            <Trash2 className="w-4 h-4" aria-hidden="true" /> Clear all
          </button>
        )}
      </div>

      {recent.length === 0 ? (
        <div className="rounded-[18px] border border-[var(--rw-border)] bg-[var(--rw-card)] p-8 text-center">
          <History className="w-8 h-8 mx-auto text-[var(--rw-muted)]" aria-hidden="true" />
          <h2 className="mt-3 text-[17px] font-semibold text-[var(--rw-text)]">No journeys yet</h2>
          <p className="mt-1 text-[14px] text-[var(--rw-muted)]">Searches you make will show up here so you can run them again in one click.</p>
          <button type="button" onClick={onNewSearch} className="mt-5 rw-btn-primary">
            <Search className="w-4 h-4" aria-hidden="true" /> Start a search
          </button>
        </div>
      ) : (
        <ul className="space-y-3">
          {recent.map((r) => {
            const past = !!parseIso(r.date) && r.date < todayIso;
            return (
              <li
                key={`${r.from.code}-${r.to.code}-${r.date}`}
                className="rounded-[18px] border border-[var(--rw-border)] bg-[var(--rw-card)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5"
              >
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[16px] sm:text-[17px] font-semibold text-[var(--rw-text)]">
                    <span className="break-words">{r.from.name}</span>
                    <span className="text-[12px] font-bold text-[var(--rw-primary)]">{r.from.code}</span>
                    <ArrowRight className="w-4 h-4 text-[var(--rw-primary)]" aria-label="to" />
                    <span className="break-words">{r.to.name}</span>
                    <span className="text-[12px] font-bold text-[var(--rw-primary)]">{r.to.code}</span>
                  </p>
                  <p className="text-[13px] text-[var(--rw-muted)] mt-1">
                    {formatLongDate(r.date)}
                    {past && <span className="ml-2 text-[var(--rw-amber)] font-medium">Date has passed, we'll search from today</span>}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button type="button" onClick={() => onOpen(r)} className="rw-btn-primary">
                    <Search className="w-4 h-4" aria-hidden="true" /> Search again
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemove(r)}
                    className="w-10 h-10 inline-flex items-center justify-center rounded-xl text-[var(--rw-muted)] hover:bg-[var(--rw-bg)] hover:text-[var(--rw-text)]"
                    aria-label={`Remove ${r.from.name} to ${r.to.name} from my journeys`}
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
