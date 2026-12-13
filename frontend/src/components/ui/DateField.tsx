import React, { useState } from 'react';
import { CalendarDays, ChevronDown } from 'lucide-react';
import { CalendarPopover } from './CalendarPopover';

interface DateFieldProps {
  label: string;
  value: string;
  onChange: (isoDate: string) => void;
  /** Show the calendar in the page flow (inside dialogs that scroll). */
  inline?: boolean;
  align?: 'left' | 'center' | 'right';
  className?: string;
  /** Extra classes while the calendar is open (e.g. to span the full grid row when inline). */
  openClassName?: string;
}

const formatValue = (v: string) => {
  const d = v ? new Date(v + 'T00:00') : null;
  return d && !isNaN(d.getTime()) ? d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : 'Pick a date';
};

/** A labelled date button that opens the shared two-month calendar. */
export const DateField: React.FC<DateFieldProps> = ({ label, value, onChange, inline = false, align = 'left', className = '', openClassName = '' }) => {
  const [open, setOpen] = useState(false);
  return (
    <div className={`relative ${className} ${open ? openClassName : ''}`}>
      <span className="block text-[12px] font-medium text-[var(--rw-muted)] mb-1.5">{label}</span>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${label}: ${formatValue(value)}. Change date`}
        onClick={() => setOpen((o) => !o)}
        className="w-full h-11 px-3 rounded-xl border border-[var(--rw-border)] bg-[var(--rw-card)] text-[15px] text-[var(--rw-text)] flex items-center gap-2 hover:border-[var(--rw-primary)] transition"
      >
        <CalendarDays className="w-4 h-4 text-[var(--rw-primary)]" aria-hidden="true" />
        <span className="flex-1 text-left truncate">{formatValue(value)}</span>
        <ChevronDown className="w-4 h-4 text-[var(--rw-muted)]" aria-hidden="true" />
      </button>
      {open && <CalendarPopover value={value} onSelect={onChange} onClose={() => setOpen(false)} inline={inline} align={align} />}
    </div>
  );
};
