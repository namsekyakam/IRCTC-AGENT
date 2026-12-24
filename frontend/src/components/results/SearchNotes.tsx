import React from 'react';
import { AlertCircle } from 'lucide-react';

/** What a search checked, as reported by the server. */
export interface SearchChecked {
  searches?: number;
  train_searches?: number;
  failed?: number;
  left_out?: number;
  left_out_confirmed?: number;
}

/** Shown above results when some live lookups got no answer, so trains may be missing. */
export const IncompleteNotice: React.FC<{ checked?: SearchChecked | null; onRetry?: () => void }> = ({ checked, onRetry }) => {
  const failed = checked?.failed || 0;
  if (!failed) return null;
  const total = checked?.searches || checked?.train_searches || 0;
  return (
    <div className="mb-4 rounded-2xl border border-[var(--rw-amber-border)] bg-[var(--rw-amber-soft)] px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3" role="status">
      <AlertCircle className="w-5 h-5 shrink-0 text-[var(--rw-amber)]" aria-hidden="true" />
      <p className="flex-1 text-[14px] text-[var(--rw-text)]">
        <b>This list may be incomplete.</b> The railway data source did not answer {failed}
        {total > failed ? ` of ${total}` : ''} seat checks, so some trains can be missing. Please search again in a minute.
      </p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="rw-btn-secondary shrink-0 h-10 px-4 rounded-xl text-[14px] font-semibold">
          Search again
        </button>
      )}
    </div>
  );
};

type Kind = 'trains' | 'via' | 'chain' | 'viaChain' | 'bus';

const LIMITS: Record<Kind, string> = {
  trains:
    'Every direct train the railway data source returned is listed. Journeys with one change are checked at up to 16 junctions, with 1 to 12 hours between trains, so a change at a smaller station can be missing. To change at a station you know, use Via station.',
  via: 'All trains that connect at your station within 1 to 18 hours are considered.',
  chain:
    'Changes are checked at up to 12 big junctions with waits of up to 12 hours, and for each first train and number of trains we list the quickest way on, the cheapest, and those in between. Two trains need at least 1 hour between them, because trains run late. Changes at smaller stations can exist too.',
  viaChain:
    'Every journey changes at your station, with 1 to 18 hours there. The other changes are checked at up to 8 big junctions before it and 8 after it, with waits of up to 12 hours, and for each first train and number of trains we list the quickest way on, the cheapest, and those in between. Two trains need at least 1 hour between them, because trains run late. Changes at smaller stations can exist too.',
  bus: 'Changes are checked at up to 9 towns on the way with waits of up to 12 hours. Journeys that leave earlier, arrive later, cost more and have no other advantage are not listed. A change at a smaller town can be missing.',
};

/** Plain words on what a list does and does not cover. */
export const CoverageNote: React.FC<{ kind: Kind; checked?: SearchChecked | null }> = ({ kind, checked }) => {
  const left = checked?.left_out || 0;
  const sure = checked?.left_out_confirmed || 0;
  return (
    <p className="mt-5 text-[13px] text-[var(--rw-muted)]">
      <b className="text-[var(--rw-text)]">What this list covers.</b> {LIMITS[kind]}
      {left > 0 && (
        <>
          {' '}
          {left.toLocaleString('en-IN')} more {left === 1 ? 'journey was' : 'journeys were'} found but not listed, because{' '}
          {kind === 'bus' ? 'they use the same trains with other buses or rank lower' : 'they rank lower'}
          {kind === 'trains' && (sure > 0 ? ` (${sure.toLocaleString('en-IN')} of them have confirmed seats)` : ' (none of them has confirmed seats on every train)')}.
        </>
      )}
    </p>
  );
};
