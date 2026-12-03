import React from 'react';
import { Bot } from 'lucide-react';

export type NavPage = 'search' | 'journeys' | 'tools';

interface WorkspaceNavProps {
  onHome: () => void;
  onSearch: () => void;
  onJourneys: () => void;
  onTools: () => void;
  onPnr: () => void;
  settingsSlot: React.ReactNode;
  onAiAgent: () => void;
  /** 'hero' renders a transparent bar with light text, for use on top of the homepage photo. */
  variant?: 'workspace' | 'hero';
  /** Which page is showing, so its link is marked as current. */
  current?: NavPage;
  /** Label for the search link ("Explore" on the homepage, "Search" elsewhere). */
  searchLabel?: string;
}

export const WorkspaceNav: React.FC<WorkspaceNavProps> = ({
  onHome,
  onSearch,
  onJourneys,
  onTools,
  onPnr,
  settingsSlot,
  onAiAgent,
  variant = 'workspace',
  current = 'search',
  searchLabel = 'Search',
}) => {
  const link = (page: NavPage | null, onClick: () => void, children: React.ReactNode, extra = '') => (
    <button
      type="button"
      aria-current={page && page === current ? 'page' : undefined}
      onClick={onClick}
      className={`rw-nav-link whitespace-nowrap ${page && page === current ? 'rw-nav-active' : ''} ${extra}`}
    >
      {children}
    </button>
  );
  return (
    <header className={variant === 'hero' ? 'rw-nav-hero relative z-20 no-print' : 'bg-[var(--rw-card)] border-b border-[var(--rw-border)] no-print'}>
      <div className={`${variant === 'hero' ? 'px-4 sm:px-8' : 'max-w-[1180px] mx-auto px-4 sm:px-6'} h-16 flex items-center gap-3 sm:gap-6`}>
        <button type="button" onClick={onHome} className="flex items-center gap-2.5 shrink-0" title="Go to home">
          <img src="/favicon.svg" alt="" className="w-9 h-9 rounded-xl" />
          <span className="hidden sm:flex flex-col text-left leading-tight">
            <span className="rw-brand-title text-[17px] font-bold text-[var(--rw-text)]">IRCTC Agent</span>
            <span className="rw-brand-sub text-[11px] text-[var(--rw-muted)]">Journey workspace</span>
          </span>
        </button>

        <nav aria-label="Main" className="relative flex-1 flex items-center justify-start sm:justify-center gap-0 sm:gap-2 min-w-0 overflow-x-auto no-scrollbar">
          {link('search', onSearch, searchLabel, current === 'search' ? 'rw-nav-search' : '')}
          {link(
            'journeys',
            onJourneys,
            <>
              <span className="hidden sm:inline">My journeys</span>
              <span className="sm:hidden">Journeys</span>
            </>
          )}
          {link(
            null,
            onPnr,
            <>
              PNR<span className="hidden sm:inline">&nbsp;status</span>
            </>
          )}
          {link('tools', onTools, 'Tools')}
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
};
