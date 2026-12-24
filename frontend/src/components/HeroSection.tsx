import React, { useState } from 'react';
import { ArrowRightLeft, ChevronDown, ShieldCheck, Train, Zap } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { StationInput } from './StationInput';
import { IRCTC_QUOTAS } from '../constants';
import type { StationItem } from '../types';
import { CalendarPopover } from './ui/CalendarPopover';
import { parseIso } from './results/resultUtils';
import { haptic } from '../utils/haptics';

const HEADLINE = 'Book smarter train journeys';

const CLASS_OPTIONS: [string, string][] = [
  ['ALL', 'All classes'],
  ['1A', 'AC First Class'],
  ['2A', 'AC 2 Tier'],
  ['3A', 'AC 3 Tier'],
  ['3E', 'AC 3 Economy'],
  ['SL', 'Sleeper'],
  ['CC', 'AC Chair Car'],
  ['2S', 'Second Sitting'],
];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export interface HeroTab {
  label: string;
  icon: LucideIcon;
  onClick?: () => void;
  active?: boolean;
}

interface HeroSectionProps {
  fromStation: StationItem | null;
  toStation: StationItem | null;
  setFromStation: (s: StationItem | null) => void;
  setToStation: (s: StationItem | null) => void;
  handleSwap: () => void;
  journeyDate: string;
  setJourneyDate: (d: string) => void;
  quota: string;
  setQuota: (q: string) => void;
  travelClass: string;
  setTravelClass: (c: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  isSearching: boolean;
  /** Navigation bar rendered on top of the photo. */
  nav?: React.ReactNode;
  /** Product tabs shown along the top of the search card. */
  tabs?: HeroTab[];
}

/** One tall cell of the search box: small label, big value, helper line. */
const Cell: React.FC<{ label: string; value: string; sub: string; className?: string; children?: React.ReactNode }> = ({
  label,
  value,
  sub,
  className = '',
  children,
}) => (
  <div className={`relative px-4 sm:px-5 py-3.5 hover:bg-[var(--rw-primary-soft)] transition-colors ${className}`}>
    <span className="flex items-center gap-1 text-[13px] text-[var(--rw-muted)]">
      {label} <ChevronDown className="w-3.5 h-3.5 text-[var(--rw-primary)]" aria-hidden="true" />
    </span>
    <span className="block text-[24px] sm:text-[28px] font-extrabold leading-tight tracking-tight text-[var(--rw-text)] truncate">{value}</span>
    <span className="block text-[13px] text-[var(--rw-muted)] truncate">{sub}</span>
    {children}
  </div>
);

const overlayInput = 'absolute inset-0 w-full h-full opacity-0 cursor-pointer';

export interface SearchFieldsProps {
  fromStation: StationItem | null;
  toStation: StationItem | null;
  setFromStation: (s: StationItem | null) => void;
  setToStation: (s: StationItem | null) => void;
  handleSwap: () => void;
  journeyDate: string;
  setJourneyDate: (d: string) => void;
  quota: string;
  setQuota: (q: string) => void;
  travelClass: string;
  setTravelClass: (c: string) => void;
  /** Via station search only: adds a Via box between From and To. */
  viaStation?: StationItem | null;
  setViaStation?: (s: StationItem | null) => void;
}

/** The big From / To / Travel date / Class / Quota boxes, shared by the homepage and Modify search. */
export const SearchFieldsGrid: React.FC<SearchFieldsProps> = ({
  fromStation,
  toStation,
  setFromStation,
  setToStation,
  handleSwap,
  journeyDate,
  setJourneyDate,
  quota,
  setQuota,
  travelClass,
  setTravelClass,
  viaStation = null,
  setViaStation,
}) => {
  const [calendarOpen, setCalendarOpen] = useState(false);
  const d = parseIso(journeyDate);
  const dateValue = d ? `${d.getDate()} ${MONTHS[d.getMonth()]}'${String(d.getFullYear()).slice(2)}` : 'Pick a date';
  const dateSub = d ? DAYS[d.getDay()] : '';
  const classLabel = CLASS_OPTIONS.find(([v]) => v === travelClass)?.[1] || travelClass;
  const quotaItem = IRCTC_QUOTAS.find((q) => q.code === quota);
  const quotaName = quotaItem?.label.replace(/\s*\(.*\)$/, '') || quota;
  const box = 'grid grid-cols-1 rounded-2xl border border-[var(--rw-border)] divide-y lg:divide-y-0 lg:divide-x divide-[var(--rw-border)]';
  const dateClassQuota = (
    <>
      <div className="grid grid-cols-2 lg:contents divide-x divide-[var(--rw-border)]">
        <Cell label="Travel date" value={dateValue} sub={dateSub} className="cursor-pointer">
          <button
            type="button"
            aria-label={`Travel date, ${dateValue} ${dateSub}. Change date`}
            aria-expanded={calendarOpen}
            aria-haspopup="dialog"
            onClick={() => setCalendarOpen((o) => !o)}
            className="absolute inset-0 w-full h-full cursor-pointer"
          />
          {calendarOpen && <CalendarPopover value={journeyDate} onSelect={setJourneyDate} onClose={() => setCalendarOpen(false)} />}
        </Cell>
        <Cell label="Class" value={travelClass === 'ALL' ? 'All' : travelClass} sub={classLabel} className="lg:border-r border-[var(--rw-border)]">
          <select aria-label="Class" value={travelClass} onChange={(e) => {
            haptic('select');
            setTravelClass(e.target.value);
          }} className={overlayInput}>
            {CLASS_OPTIONS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
                {v !== 'ALL' ? ` (${v})` : ''}
              </option>
            ))}
          </select>
        </Cell>
      </div>
      <Cell label="Quota" value={quotaName.replace(' Quota', '')} sub={quotaItem ? `${quota} quota` : ''}>
        <select aria-label="Quota" value={quota} onChange={(e) => {
            haptic('select');
            setQuota(e.target.value);
          }} className={overlayInput}>
          {IRCTC_QUOTAS.map((q) => (
            <option key={q.code} value={q.code}>
              {q.label}
            </option>
          ))}
        </select>
      </Cell>
    </>
  );

  if (setViaStation) {
    return (
      <div className="space-y-3">
        <div className={`${box} lg:grid-cols-3`}>
          <StationInput variant="cell" label="From" value={fromStation} onChange={setFromStation} placeholder="Leaving from" />
          <StationInput variant="cell" label="Via (change trains here)" value={viaStation} onChange={setViaStation} placeholder="Your station" />
          <StationInput variant="cell" label="To" value={toStation} onChange={setToStation} placeholder="Going to" />
        </div>
        <div className={`${box} lg:grid-cols-3`}>{dateClassQuota}</div>
      </div>
    );
  }

  return (
    <div className={`${box} lg:grid-cols-[1.25fr_1.25fr_1fr_1fr_1fr]`}>
      <div className="relative">
        <StationInput variant="cell" label="From" value={fromStation} onChange={setFromStation} placeholder="Leaving from" />
        <button
          type="button"
          onClick={handleSwap}
          title="Swap From and To"
          aria-label="Swap From and To"
          className="absolute z-20 right-4 -bottom-5 lg:bottom-auto lg:top-1/2 lg:-translate-y-1/2 lg:-right-5 w-10 h-10 rounded-full border border-[var(--rw-border)] bg-[var(--rw-card)] text-[var(--rw-primary)] shadow-md flex items-center justify-center hover:border-[var(--rw-primary)]"
        >
          <ArrowRightLeft className="w-4 h-4 rotate-90 lg:rotate-0" />
        </button>
      </div>
      <div className="lg:pl-3">
        <StationInput variant="cell" label="To" value={toStation} onChange={setToStation} placeholder="Going to" />
      </div>
      {dateClassQuota}
    </div>
  );
};

export const HeroSection: React.FC<HeroSectionProps> = ({
  fromStation,
  toStation,
  setFromStation,
  setToStation,
  handleSwap,
  journeyDate,
  setJourneyDate,
  quota,
  setQuota,
  travelClass,
  setTravelClass,
  onSubmit,
  isSearching,
  nav,
  tabs = [],
}) => {

  return (
    <section className="w-full no-print">
      {/* Photo band with the navigation */}
      <div className="relative h-[300px] sm:h-[340px]">
        {/* Only the photo is clipped, so the Settings menu can open over the search card */}
        <div className="absolute inset-0 overflow-hidden" aria-hidden="true">
          <div className="m-parallax absolute inset-x-0 -top-[70px] bottom-0">
            <img
              src="/hero-train.jpg"
              alt=""
              className="m-settle absolute inset-0 w-full h-full object-cover object-[65%_60%]"
              fetchPriority="high"
            />
          </div>
          <div
            className="absolute inset-0"
            style={{ background: 'linear-gradient(180deg, rgba(10,20,52,0.78) 0%, rgba(14,30,84,0.62) 55%, rgba(14,30,84,0.82) 100%)' }}
          />
        </div>
        <div className="relative z-30">{nav}</div>
        <div className="relative max-w-[1180px] mx-auto px-5 sm:px-6 pt-4 sm:pt-8">
          <h1 className="m-words text-[26px] sm:text-[36px] font-extrabold tracking-tight text-white leading-tight" aria-label={HEADLINE}>
            {HEADLINE.split(' ').map((w, i) => (
              <React.Fragment key={i}>
                <span className="m-word" aria-hidden="true">
                  <span style={{ '--w': i } as React.CSSProperties}>{w}</span>
                </span>{' '}
              </React.Fragment>
            ))}
          </h1>
          <p className="m-intro mt-1 text-[15px] sm:text-[17px] text-white/85" style={{ '--d': '380ms' } as React.CSSProperties}>Live seats, same-train splits and alternate routes, all in one search.</p>
        </div>
      </div>

      {/* Search card overlapping the band */}
      <div className="m-intro relative z-10 max-w-[1180px] mx-auto px-3 sm:px-6 -mt-[120px] sm:-mt-[130px]" style={{ '--d': '220ms' } as React.CSSProperties}>
        <form
          onSubmit={onSubmit}
          aria-label="Search trains"
          className="relative rounded-[20px] bg-[var(--rw-card)] shadow-[0_16px_48px_rgba(10,20,52,0.22)] pb-10 sm:pb-12"
        >
          {tabs.length > 0 && (
            <nav aria-label="Services" className="flex justify-start sm:justify-center gap-1 sm:gap-2 overflow-x-auto no-scrollbar px-3 sm:px-6 pt-3 border-b border-[var(--rw-border)]">
              {tabs.map(({ label, icon: Icon, onClick, active }) => (
                <button
                  key={label}
                  type="button"
                  onClick={onClick}
                  aria-current={active ? 'page' : undefined}
                  className={`m-tab m-press shrink-0 flex flex-col items-center gap-1 px-3 sm:px-5 pt-1.5 pb-2.5 border-b-[3px] text-[12px] sm:text-[13px] transition-colors ${
                    active
                      ? 'border-[var(--rw-primary)] text-[var(--rw-primary)] font-bold'
                      : 'border-transparent text-[var(--rw-muted)] hover:text-[var(--rw-text)]'
                  }`}
                >
                  <Icon className="m-tab-icon w-6 h-6" aria-hidden="true" />
                  {label}
                </button>
              ))}
            </nav>
          )}

          <div className="px-3 sm:px-6 pt-4 sm:pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3 text-[13px]">
              <span className="font-semibold text-[var(--rw-text)]">Train ticket search</span>
              <span className="text-[var(--rw-muted)]">Live availability from Indian Railways data</span>
            </div>

            <SearchFieldsGrid
              fromStation={fromStation}
              toStation={toStation}
              setFromStation={setFromStation}
              setToStation={setToStation}
              handleSwap={handleSwap}
              journeyDate={journeyDate}
              setJourneyDate={setJourneyDate}
              quota={quota}
              setQuota={setQuota}
              travelClass={travelClass}
              setTravelClass={setTravelClass}
            />
          </div>

          <button
            type="submit"
            disabled={isSearching}
            className="m-press m-shine absolute left-1/2 -translate-x-1/2 -bottom-7 h-14 w-[220px] sm:w-[260px] rounded-full text-white text-[20px] font-extrabold tracking-wide uppercase shadow-[0_10px_24px_rgba(37,70,200,0.35)] hover:brightness-105 disabled:opacity-70 transition"
            style={{ background: 'linear-gradient(90deg, var(--rw-primary), color-mix(in srgb, var(--rw-primary) 70%, #22d3ee))' }}
          >
            {isSearching ? 'Searching…' : 'Search'}
          </button>
        </form>
      </div>

      {/* Trust row */}
      <div className="m-intro max-w-[1180px] mx-auto flex flex-wrap items-center justify-center gap-x-6 gap-y-2 mt-14 px-4 text-[13px] sm:text-[14px] font-medium text-[var(--rw-muted)]" style={{ '--d': '480ms' } as React.CSSProperties}>
        <span className="flex items-center gap-1.5">
          <Train className="w-4 h-4" aria-hidden="true" />
          8,566+ stations
        </span>
        <span className="hidden sm:block w-px h-4 bg-[var(--rw-border)]" aria-hidden="true" />
        <span className="flex items-center gap-1.5">
          <Zap className="w-4 h-4" aria-hidden="true" />
          Direct + alternate routes
        </span>
        <span className="hidden sm:block w-px h-4 bg-[var(--rw-border)]" aria-hidden="true" />
        <span className="flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4" aria-hidden="true" />
          Book on official IRCTC
        </span>
      </div>
    </section>
  );
};
