import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  title: string;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** Tailwind max-width class for the panel. */
  width?: string;
}

/** Shared dialog shell in the journey-workspace style: closes on Escape or a click outside. */
export const Modal: React.FC<ModalProps> = ({ title, subtitle, icon, onClose, children, footer, width = 'max-w-md' }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  return (
    <div
      className="rw animate-fade-in fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 sm:backdrop-blur-[2px] no-print"
      style={{ backgroundColor: 'rgba(11, 18, 32, 0.55)' }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        style={{ backgroundColor: 'var(--rw-card)' }}
        className={`${width} w-full max-h-[92vh] flex flex-col rounded-t-[22px] sm:rounded-[22px] border border-[var(--rw-border)] bg-[var(--rw-card)] text-[var(--rw-text)] shadow-[0_24px_60px_rgba(11,18,32,0.28)] m-dialog`}
      >
        <div className="flex items-start gap-3 px-5 sm:px-6 pt-5 pb-4 border-b border-[var(--rw-border)]">
          {icon && (
            <span className="w-10 h-10 shrink-0 rounded-xl bg-[var(--rw-primary-soft)] text-[var(--rw-primary)] flex items-center justify-center" aria-hidden="true">
              {icon}
            </span>
          )}
          <div className="flex-1 min-w-0">
            <h2 className="text-[17px] font-semibold leading-tight">{title}</h2>
            {subtitle && <p className="mt-0.5 text-[13px] text-[var(--rw-muted)]">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rw-btn-ghost !h-9 !w-9 !p-0 justify-center shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-5 sm:px-6 py-5 overflow-y-auto">{children}</div>
        {footer && <div className="px-5 sm:px-6 py-4 border-t border-[var(--rw-border)] flex justify-end gap-2">{footer}</div>}
      </div>
    </div>
  );
};
