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
}

/** Small click-outside / Escape aware dropdown. */
const Dropdown: React.FC<{ label: string; short?: string; children: (close: () => void) => React.ReactNode; align?: 'left' | 'right' }> = ({
  label,
  short,
  children,
  align = 'left',
}) => {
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
}) => (
  <header className={variant === 'hero' ? 'rw-nav-hero relative z-20 no-print' : 'bg-[var(--rw-card)] border-b border-[var(--rw-border)] no-print'}>
    <div className={`${variant === 'hero' ? 'px-4 sm:px-8' : 'max-w-[1180px] mx-auto px-4 sm:px-6'} h-16 flex items-center gap-3 sm:gap-6`}>
      <button type="button" onClick={onHome} className="flex items-center gap-2.5 shrink-0" title="Go to home">
        <img src="/favicon.svg" alt="" className="w-9 h-9 rounded-xl" />
        <span className="hidden sm:flex flex-col text-left leading-tight">
          <span className="rw-brand-title text-[17px] font-bold text-[var(--rw-text)]">IRCTC Agent</span>
          <span className="rw-brand-sub text-[11px] text-[var(--rw-muted)]">Journey workspace</span>
        </span>
      </button>

      <nav aria-label="Main" className="flex-1 flex items-center justify-start sm:justify-center gap-0 sm:gap-2 min-w-0 overflow-x-auto no-scrollbar">
        <button type="button" aria-current="page" onClick={onSearch} className="rw-nav-link rw-nav-active hidden sm:inline-flex">
          {activeLabel}
        </button>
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
        <Dropdown label="Tools" align="right">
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

      <div className="shrink-0 flex items-center gap-2">
        <button
          type="button"
          onClick={onAiAgent}
          className="rw-ai-btn inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-[13px] font-semibold"
          title="Ask the AI agent"
        >
          <Bot className="w-4 h-4" aria-hidden="true" />
          <span className="hidden sm:inline">AI agent</span>
          <span className="sr-only sm:hidden">AI agent</span>
        </button>
        {settingsSlot}
      </div>
    </div>
  </header>
);
