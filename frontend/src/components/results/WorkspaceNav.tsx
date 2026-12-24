import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Bot } from 'lucide-react';
import type { StationItem } from '../../types';
import { formatLongDate } from './resultUtils';

interface RecentItem {
  from: StationItem;
  to: StationItem;
  date: string;
}

interface WorkspaceNavProps {
  onHome: () => void;
  onSearch: () => void;
  recent: RecentItem[];
  onOpenRecent: (r: RecentItem) => void;
  onPnr: () => void;
  tools: { label: string; onClick: () => void }[];
  settingsSlot: React.ReactNode;
  onAiAgent: () => void;
  /** 'hero' renders a transparent bar with light text, for use on top of the homepage photo. */
  variant?: 'workspace' | 'hero';
  activeLabel?: string;
  /** Which page is showing: the first nav link is highlighted only on the search pages. */
  page?: 'search' | 'agent' | 'seathop' | 'trainbus' | 'emergency' | 'via' | 'map';
  /** Number of seat alerts whose seats have opened up (shown as a badge on Tools). */
  toolsBadge?: number;
}

/** Small click-outside / Escape aware dropdown. */
const Dropdown: React.FC<{
  label: string;
  short?: string;
  children: (close: () => void) => React.ReactNode;
  align?: 'left' | 'right';
  badge?: number;
}> = ({ label, short, children, align = 'left', badge = 0 }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return (
    <div className="relative" ref={ref}>
      <button type="button" aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen((o) => !o)} className="rw-nav-link">
        {short ? (
          <>
            <span className="hidden sm:inline">{label}</span>
            <span className="sm:hidden">{short}</span>
          </>
        ) : (
          label
        )}
        {badge > 0 && (
          <span className="ml-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--rw-green)] text-white text-[11px] font-bold inline-flex items-center justify-center" aria-label={`${badge} new`}>
            {badge}
          </span>
        )}
        <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
      {open && (
        <div
          role="menu"
          className={`absolute ${align === 'right' ? 'right-0' : 'left-0'} top-full mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--rw-border)] bg-[var(--rw-card)] p-1.5 shadow-xl z-50`}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
};

const MenuItem: React.FC<{ onClick: () => void; children: React.ReactNode }> = ({ onClick, children }) => (
  <button type="button" role="menuitem" onClick={onClick} className="w-full text-left px-3 py-2.5 rounded-xl text-[14px] text-[var(--rw-text)] hover:bg-[var(--rw-bg)]">
    {children}
  </button>
);

export const WorkspaceNav: React.FC<WorkspaceNavProps> = ({
  onHome,
  onSearch,
  recent,
  onOpenRecent,
  onPnr,
  tools,
  settingsSlot,
  onAiAgent,
  variant = 'workspace',
  activeLabel = 'Search',
  page = 'search',
  toolsBadge = 0,
}) => (
  <header className={variant === 'hero' ? 'rw-nav-hero relative z-20 no-print' : 'bg-[var(--rw-card)] border-b border-[var(--rw-border)] no-print'}>
    <div className="max-w-[1180px] mx-auto px-4 sm:px-6 h-16 flex items-center gap-3 sm:gap-6">
      <button type="button" onClick={onHome} className="flex items-center shrink-0" title="Go to home" aria-label="Safarnama, go to home">
        {variant === 'hero' ? (
          <>
            <img src="/safarnama-mark-light.png" alt="" className="h-9 w-auto sm:hidden" />
            <img src="/safarnama-logo-light.png" alt="" className="hidden sm:block h-14 w-auto" />
          </>
        ) : (
          <>
            {/* Dark navy logo on light themes, white version on the dark theme */}
            <img src="/safarnama-mark.png" alt="" className="h-9 w-auto sm:hidden dark:hidden" />
            <img src="/safarnama-mark-light.png" alt="" className="h-9 w-auto hidden dark:block dark:sm:hidden" />
            <img src="/safarnama-logo.png" alt="" className="hidden sm:block dark:sm:hidden h-14 w-auto" />
            <img src="/safarnama-logo-light.png" alt="" className="hidden dark:sm:block h-14 w-auto" />
          </>
        )}
      </button>

      {variant === 'hero' ? (
        <nav aria-label="Main" className="flex-1 flex items-center justify-end gap-0 sm:gap-2 min-w-0 overflow-x-auto no-scrollbar">
          {tools.map((t) => (
            <button key={t.label} type="button" onClick={t.onClick} className="rw-nav-link whitespace-nowrap">
              {t.label}
              {toolsBadge > 0 && t.label.startsWith('Seat alerts') && (
                <span className="ml-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--rw-green)] text-white text-[11px] font-bold inline-flex items-center justify-center" aria-label={`${toolsBadge} open`}>
                  {toolsBadge}
                </span>
              )}
            </button>
          ))}
        </nav>
      ) : (
        <nav aria-label="Main" className="flex-1 flex items-center justify-start sm:justify-center gap-0 sm:gap-2 min-w-0 overflow-x-auto no-scrollbar">
          {page === 'search' ? (
            <button type="button" aria-current="page" onClick={onSearch} className="rw-nav-link rw-nav-active hidden sm:inline-flex">
              {activeLabel}
            </button>
          ) : (
            <button type="button" onClick={onSearch} className="rw-nav-link hidden sm:inline-flex">
              Search
            </button>
          )}
          {page === 'seathop' && (
            <span aria-current="page" className="rw-nav-link rw-nav-active hidden sm:inline-flex">
              Seat-hop finder
            </span>
          )}
          {(page === 'trainbus' || page === 'emergency') && (
            <span aria-current="page" className="rw-nav-link rw-nav-active hidden sm:inline-flex">
              {page === 'trainbus' ? 'Train + Bus' : 'Reach anyhow'}
            </span>
          )}
          {page === 'via' && (
            <span aria-current="page" className="rw-nav-link rw-nav-active hidden sm:inline-flex">
              Via station
            </span>
          )}
          {page === 'map' && (
            <span aria-current="page" className="rw-nav-link rw-nav-active hidden sm:inline-flex">
              Live map
            </span>
          )}
          <Dropdown label="My journeys" short="Journeys">
            {(close) =>
              recent.length === 0 ? (
                <p className="px-3 py-3 text-[13px] text-[var(--rw-muted)]">Your recent searches will appear here.</p>
              ) : (
                <>
                  <p className="px-3 pt-2 pb-1 text-[11px] uppercase tracking-wide text-[var(--rw-muted)]">Recent searches</p>
                  {recent.map((r) => (
                    <MenuItem
                      key={`${r.from.code}-${r.to.code}-${r.date}`}
                      onClick={() => {
                        close();
                        onOpenRecent(r);
                      }}
                    >
                      <span className="block font-medium">
                        {r.from.name} → {r.to.name}
                      </span>
                      <span className="block text-[12px] text-[var(--rw-muted)]">{formatLongDate(r.date)}</span>
                    </MenuItem>
                  ))}
                </>
              )
            }
          </Dropdown>
          <button type="button" onClick={onPnr} className="rw-nav-link whitespace-nowrap">
            PNR<span className="hidden sm:inline">&nbsp;status</span>
          </button>
          <Dropdown label="Tools" align="right" badge={toolsBadge}>
            {(close) =>
              tools.map((t) => (
                <MenuItem
                  key={t.label}
                  onClick={() => {
                    close();
                    t.onClick();
                  }}
                >
                  {t.label}
                </MenuItem>
              ))
            }
          </Dropdown>
        </nav>
      )}

      <div className="shrink-0 flex items-center gap-2">
        {variant !== 'hero' && (
        <button
          type="button"
          onClick={onAiAgent}
          aria-current={page === 'agent' ? 'page' : undefined}
          className="rw-ai-btn inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-[13px] font-semibold"
          title="Ask the AI agent"
        >
          <Bot className="w-4 h-4" aria-hidden="true" />
          <span className="hidden sm:inline">AI agent</span>
          <span className="sr-only sm:hidden">AI agent</span>
        </button>
        )}
        {settingsSlot}
      </div>
    </div>
  </header>
);
