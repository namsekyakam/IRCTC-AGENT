import React from 'react';
import { CloudOff, SearchX, Filter, RotateCcw, WifiOff, ServerCrash } from 'lucide-react';
import type { SearchErrorKind } from '../services/api';

/**
 * One place for every "nothing to show" outcome, so the three cases the user
 * cares about are never confused:
 *  - data unavailable (provider/network/server failed: we do not know)
 *  - no trains       (provider answered, nothing runs on this route/date)
 *  - filtered out    (results exist but the active filters hide them)
 */
type PanelKind = SearchErrorKind | 'no-trains' | 'filtered';

const COPY: Record<PanelKind, { icon: React.ElementType; title: string; body: string }> = {
  provider: {
    icon: CloudOff,
    title: 'Train data is unavailable right now',
    body: 'The availability provider did not respond, so we cannot say whether trains or seats exist. This is not the same as “no trains”.',
  },
  network: {
    icon: WifiOff,
    title: 'Could not reach the server',
    body: 'Check your internet connection, then retry.',
  },
  server: {
    icon: ServerCrash,
    title: 'Something went wrong on our side',
    body: 'The search did not finish. Retrying usually helps.',
  },
  'no-trains': {
    icon: SearchX,
    title: 'No trains found for this route and date',
    body: 'The provider answered but returned no direct or one-transfer options. Try a nearby date or a different station in the same city.',
  },
  filtered: {
    icon: Filter,
    title: 'No results match your filters',
    body: 'Results were found, but the current filters hide all of them.',
  },
};

interface SearchStatePanelProps {
  kind: PanelKind;
  detail?: string;
  onRetry?: () => void;
  onClearFilters?: () => void;
}

export const SearchStatePanel: React.FC<SearchStatePanelProps> = ({ kind, detail, onRetry, onClearFilters }) => {
  const { icon: Icon, title, body } = COPY[kind];
  const isError = kind === 'provider' || kind === 'network' || kind === 'server';

  return (
    <div
      role={isError ? 'alert' : 'status'}
      className="rounded-2xl border p-8 sm:p-10 text-center space-y-3"
      style={{ borderColor: 'var(--warm-border)', backgroundColor: 'var(--card-bg)' }}
    >
      <Icon className="w-8 h-8 mx-auto" style={{ color: isError ? 'var(--signal)' : 'var(--muted)' }} aria-hidden="true" />
      <h3 className="text-base sm:text-lg font-semibold" style={{ color: 'var(--ink)' }}>
        {title}
      </h3>
      <p className="text-sm max-w-md mx-auto leading-relaxed" style={{ color: 'var(--muted)' }}>
        {body}
      </p>
      {detail && detail !== body && (
        <p className="text-xs max-w-md mx-auto" style={{ color: 'var(--muted)' }}>
          {detail}
        </p>
      )}
      <div className="flex items-center justify-center gap-2 pt-1">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold text-white transition active:scale-[0.98]"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            Retry search
          </button>
        )}
        {onClearFilters && (
          <button
            type="button"
            onClick={onClearFilters}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold border transition"
            style={{ borderColor: 'var(--warm-border)', color: 'var(--ink)' }}
          >
            Clear filters
          </button>
        )}
      </div>
    </div>
  );
};
