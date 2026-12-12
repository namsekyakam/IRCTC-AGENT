import React from 'react';
import { BellRing, Trash2, RefreshCw } from 'lucide-react';
import type { WatchdogAlertItem } from '../types';
import { Modal } from './ui/Modal';
import { isAlertExpired } from '../utils/seatAlerts';

interface SeatAlertsModalProps {
  alerts: WatchdogAlertItem[];
  isChecking: boolean;
  onCheckNow: () => void;
  onRemove: (id: string) => void;
  onClose: () => void;
}

function statusChip(a: WatchdogAlertItem) {
  if (isAlertExpired(a)) return { label: 'Journey date passed', cls: 'bg-[var(--rw-chip)] text-[var(--rw-muted)]' };
  if (a.status === 'TRIGGERED') return { label: 'Seats open now', cls: 'bg-[var(--rw-green-soft)] text-[var(--rw-green)]' };
  return { label: 'Watching', cls: 'bg-[var(--rw-primary-soft)] text-[var(--rw-primary)]' };
}

function ddmmyyyyToLabel(d: string): string {
  const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(d || '');
  if (!m) return d;
  return new Date(+m[3], +m[2] - 1, +m[1]).toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short' });
}

/** Lists the seat alerts kept in this browser. */
export const SeatAlertsModal: React.FC<SeatAlertsModalProps> = ({ alerts, isChecking, onCheckNow, onRemove, onClose }) => (
  <Modal
    title="Seat alerts"
    subtitle="Checked every few minutes while this site is open"
    icon={<BellRing className="w-5 h-5" />}
    onClose={onClose}
    width="max-w-lg"
    footer={
      alerts.length > 0 ? (
        <button type="button" onClick={onCheckNow} disabled={isChecking} className="rw-btn-primary disabled:opacity-60">
          <RefreshCw className={`w-4 h-4 ${isChecking ? 'animate-spin' : ''}`} aria-hidden="true" />
          {isChecking ? 'Checking…' : 'Check now'}
        </button>
      ) : undefined
    }
  >
    {alerts.length === 0 ? (
      <div className="text-center py-6 space-y-2">
        <p className="text-[15px] font-semibold">No seat alerts yet</p>
        <p className="text-[13px] text-[var(--rw-muted)] max-w-xs mx-auto">
          On any search result, open Details and choose “Seat alert” to get told when a waitlisted class opens up.
        </p>
      </div>
    ) : (
      <ul className="space-y-2.5">
        {alerts.map((a) => {
          const chip = statusChip(a);
          return (
            <li key={a.id} className="rounded-xl border border-[var(--rw-border)] p-3.5 flex items-start gap-3">
              <div className="flex-1 min-w-0">
                <p className="text-[14px] font-semibold truncate">
                  {a.train_name ? `${a.train_name} · ` : ''}
                  {a.train_no}
                </p>
                <p className="text-[13px] text-[var(--rw-muted)]">
                  {a.from_stn} → {a.to_stn} · {ddmmyyyyToLabel(a.doj)} · {a.travel_class} ·{' '}
                  {a.target_status === 'RAC' ? 'RAC or better' : 'Confirmed only'}
                </p>
                <p className="mt-1.5 flex flex-wrap items-center gap-2 text-[12px]">
                  <span className={`px-2 py-0.5 rounded-full font-semibold ${chip.cls}`}>{chip.label}</span>
                  {a.last_seen_seats && <span className="text-[var(--rw-muted)]">Last seen: {a.last_seen_seats}</span>}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onRemove(a.id)}
                aria-label={`Remove alert for train ${a.train_no}`}
                className="rw-btn-ghost !h-9 !w-9 !p-0 justify-center shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </li>
          );
        })}
      </ul>
    )}
  </Modal>
);
