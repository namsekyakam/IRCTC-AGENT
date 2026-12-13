import React, { useState } from 'react';
import { Bell, Check, ShieldCheck, Clock } from 'lucide-react';
import { subscribeWatchdog } from '../services/api';
import { addSeatAlert } from '../utils/seatAlerts';
import { useToast } from './Toast';
import { Modal } from './ui/Modal';
import { formatLongDate } from './results/resultUtils';

interface WatchdogModalProps {
  isOpen: boolean;
  onClose: () => void;
  trainNo: string;
  trainName: string;
  /** Journey date, YYYY-MM-DD. */
  doj: string;
  fromStn: string;
  toStn: string;
  travelClass: string;
  quota?: string;
}

/** Sets a seat alert that is kept in this browser and checked while the site is open. */
export const WatchdogModal: React.FC<WatchdogModalProps> = ({
  isOpen,
  onClose,
  trainNo,
  trainName,
  doj,
  fromStn,
  toStn,
  travelClass,
  quota = 'GN',
}) => {
  const { showToast } = useToast();
  const [targetStatus, setTargetStatus] = useState<'AVAILABLE' | 'RAC'>('AVAILABLE');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const alert = await subscribeWatchdog({
        train_no: trainNo,
        doj,
        from_stn: fromStn,
        to_stn: toStn,
        travel_class: travelClass,
        quota,
        target_status: targetStatus,
      });
      addSeatAlert({ ...alert, train_name: trainName });
      if ('Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission().catch(() => undefined);
      }
      setIsSuccess(true);
    } catch {
      showToast('Could not set the alert right now. Please try again.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const option = (value: 'AVAILABLE' | 'RAC', title: string, hint: string) => (
    <button
      type="button"
      onClick={() => setTargetStatus(value)}
      aria-pressed={targetStatus === value}
      className={`text-left p-3 rounded-xl border transition ${
        targetStatus === value
          ? 'border-[var(--rw-primary)] bg-[var(--rw-primary-soft)]'
          : 'border-[var(--rw-border)] hover:border-[var(--rw-primary)]'
      }`}
    >
      <span className="flex items-center gap-1.5 text-[14px] font-semibold">
        <ShieldCheck className="w-4 h-4 text-[var(--rw-primary)]" aria-hidden="true" />
        {title}
      </span>
      <span className="block mt-0.5 text-[12px] text-[var(--rw-muted)]">{hint}</span>
    </button>
  );

  return (
    <Modal
      title="Seat alert"
      subtitle={`${trainName} · ${trainNo}`}
      icon={<Bell className="w-5 h-5" />}
      onClose={onClose}
      footer={
        isSuccess ? (
          <button type="button" onClick={onClose} className="rw-btn-primary">
            Done
          </button>
        ) : (
          <>
            <button type="button" onClick={onClose} className="rw-btn-ghost !h-10">
              Cancel
            </button>
            <button type="submit" form="seat-alert-form" disabled={isSubmitting} className="rw-btn-primary disabled:opacity-60">
              <Bell className="w-4 h-4" aria-hidden="true" />
              {isSubmitting ? 'Setting alert…' : 'Set alert'}
            </button>
          </>
        )
      }
    >
      {isSuccess ? (
        <div className="text-center py-2 space-y-2">
          <span className="w-12 h-12 mx-auto rounded-full bg-[var(--rw-green-soft)] text-[var(--rw-green)] flex items-center justify-center">
            <Check className="w-6 h-6" aria-hidden="true" />
          </span>
          <p className="text-[16px] font-semibold">Alert is on</p>
          <p className="text-[13px] text-[var(--rw-muted)] max-w-xs mx-auto">
            We'll check {travelClass} seats from {fromStn} to {toStn} every few minutes while this site is open, and tell you as
            soon as they open up. Find it any time under Tools → Seat alerts.
          </p>
        </div>
      ) : (
        <form id="seat-alert-form" onSubmit={handleSubmit} className="space-y-4">
          <dl className="grid grid-cols-3 gap-2 rounded-xl bg-[var(--rw-bg)] border border-[var(--rw-border)] p-3 text-[13px]">
            <div>
              <dt className="text-[11px] uppercase tracking-wide text-[var(--rw-muted)]">Route</dt>
              <dd className="font-semibold">
                {fromStn} → {toStn}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase tracking-wide text-[var(--rw-muted)]">Date</dt>
              <dd className="font-semibold">{formatLongDate(doj) || doj}</dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase tracking-wide text-[var(--rw-muted)]">Class</dt>
              <dd className="font-semibold">
                {travelClass} · {quota}
              </dd>
            </div>
          </dl>
          <fieldset>
            <legend className="text-[13px] font-medium mb-2">Tell me when I can get</legend>
            <div className="grid grid-cols-2 gap-2">
              {option('AVAILABLE', 'A confirmed seat', 'Status shows AVAILABLE')}
              {option('RAC', 'RAC or better', 'Shared berth is fine too')}
            </div>
          </fieldset>
          <p className="flex gap-2 text-[12px] text-[var(--rw-muted)]">
            <Clock className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            Alerts are saved in this browser only. They are checked while this site is open in a tab, and your browser can show a
            notification when seats appear.
          </p>
        </form>
      )}
    </Modal>
  );
};
