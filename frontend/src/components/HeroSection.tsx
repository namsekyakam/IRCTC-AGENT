import React from 'react';
import { ArrowRightLeft, Search, Train, Zap, ShieldCheck, CalendarDays, Armchair, Tag, ChevronDown } from 'lucide-react';
import { StationInput } from './StationInput';
import { IRCTC_QUOTAS } from '../constants';
import type { StationItem } from '../types';

const TODAY_ISO = new Date().toISOString().split('T')[0];

const CLASS_OPTIONS: [string, string][] = [
  ['ALL', 'All classes'],
  ['1A', 'AC First Class (1A)'],
  ['2A', 'AC 2 Tier (2A)'],
  ['3A', 'AC 3 Tier (3A)'],
  ['3E', 'AC 3 Economy (3E)'],
  ['SL', 'Sleeper (SL)'],
  ['CC', 'AC Chair Car (CC)'],
  ['2S', 'Second Sitting (2S)'],
];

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
}

const fieldCls =
  'w-full h-12 pl-10 pr-3 rounded-xl border border-[var(--rw-border)] bg-white/95 dark:bg-[var(--rw-card)] text-[15px] font-medium text-[var(--rw-text)] focus:outline-none focus:ring-2 focus:ring-[var(--rw-primary)]';

const selectCls = `${fieldCls} appearance-none pr-9 cursor-pointer`;

const SelectChevron: React.FC = () => (
  <span className="pointer-events-none absolute right-3 bottom-4 text-[var(--rw-muted)]" aria-hidden="true">
    <ChevronDown className="w-4 h-4" />
  </span>
);

const FieldIcon: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="pointer-events-none absolute left-3.5 bottom-3.5 text-[var(--rw-muted)]" aria-hidden="true">
    {children}
  </span>
);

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
}) => {
  const searchCard = (
    <form
      onSubmit={onSubmit}
      aria-label="Search trains"
      className="rounded-[22px] border border-white/60 dark:border-[var(--rw-border)] bg-white/80 dark:bg-[var(--rw-card)]/95 backdrop-blur-md shadow-[0_18px_50px_rgba(20,16,10,0.25)] p-4 sm:p-5 space-y-3"
    >
      <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-2.5 md:gap-3 items-end">
        <StationInput label="From" value={fromStation} onChange={setFromStation} placeholder="Station, city or code" size="lg" />
        <div className="flex items-center justify-center -my-1 md:my-0 md:pb-1">
          <button
            type="button"
            onClick={handleSwap}
            title="Swap origin and destination"
            aria-label="Swap origin and destination"
            className="w-11 h-11 rounded-full border border-[var(--rw-border)] bg-white dark:bg-[var(--rw-card)] text-[var(--rw-primary)] shadow-sm flex items-center justify-center hover:border-[var(--rw-primary)] transition"
          >
            <ArrowRightLeft className="w-4 h-4 rotate-90 md:rotate-0" />
          </button>
        </div>
        <StationInput label="To" value={toStation} onChange={setToStation} placeholder="Station, city or code" size="lg" />
      </div>

      <div className="grid grid-cols-2 md:grid-cols-[1fr_1fr_1fr_1.1fr] gap-2.5 md:gap-3">
        <label className="relative col-span-2 md:col-span-1 block">
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--rw-muted)] mb-1.5">Date</span>
          <FieldIcon>
            <CalendarDays className="w-4 h-4" />
          </FieldIcon>
          <input type="date" value={journeyDate} min={TODAY_ISO} onChange={(e) => setJourneyDate(e.target.value)} className={fieldCls} />
        </label>
        <label className="relative block">
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--rw-muted)] mb-1.5">Class</span>
          <FieldIcon>
            <Armchair className="w-4 h-4" />
          </FieldIcon>
          <select value={travelClass} onChange={(e) => setTravelClass(e.target.value)} className={selectCls}>
            {CLASS_OPTIONS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
          <SelectChevron />
        </label>
        <label className="relative block">
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--rw-muted)] mb-1.5">Quota</span>
          <FieldIcon>
            <Tag className="w-4 h-4" />
          </FieldIcon>
          <select value={quota} onChange={(e) => setQuota(e.target.value)} className={selectCls}>
            {IRCTC_QUOTAS.map((q) => (
              <option key={q.code} value={q.code}>
                {q.label}
              </option>
            ))}
          </select>
          <SelectChevron />
        </label>
        <div className="col-span-2 md:col-span-1 flex items-end">
          <button
            type="submit"
            disabled={isSearching}
            className="w-full h-12 rounded-xl bg-[var(--rw-primary)] text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2 shadow-md hover:opacity-95 disabled:opacity-60"
          >
            <Search className="w-4 h-4" aria-hidden="true" />
            {isSearching ? 'Searching…' : 'Find trains'}
          </button>
        </div>
      </div>
    </form>
  );

  return (
    <section className="w-full no-print px-3 sm:px-6 pt-3 sm:pt-5">
      {/* Framed cinematic hero */}
      {/* The photo layer clips to the rounded frame; the content layer doesn't, so dropdowns can spill out over the page. */}
      <div className="relative z-10 max-w-[1400px] mx-auto rounded-[22px] sm:rounded-[30px] shadow-[0_24px_60px_rgba(60,40,20,0.18)]">
        <div className="absolute inset-0 rounded-[22px] sm:rounded-[30px] overflow-hidden" aria-hidden="true">
        <img
          src="/hero-train.jpg"
          alt=""
          className="absolute inset-0 w-full h-full object-cover object-[65%_center]"
          fetchPriority="high"
        />
        {/* Warm gradient so text stays legible */}
        <div
          className="absolute inset-0"
          aria-hidden="true"
          style={{
            background:
              'linear-gradient(180deg, rgba(25,16,8,0.55) 0%, rgba(25,16,8,0.08) 28%, rgba(25,16,8,0.12) 55%, rgba(25,16,8,0.55) 100%), linear-gradient(90deg, rgba(40,22,8,0.55) 0%, rgba(40,22,8,0) 60%)',
          }}
        />
        </div>

        <div className="relative flex flex-col min-h-[440px] sm:min-h-[560px] lg:min-h-[640px]">
          {nav}
          <div className="flex-1 flex flex-col justify-center px-5 sm:px-12 lg:px-16 pb-6 md:pb-44 lg:pb-48">
            <h1 className="text-[36px] sm:text-[52px] lg:text-[64px] font-bold tracking-tight text-white leading-[1.04] max-w-[16ch] drop-shadow-[0_2px_12px_rgba(0,0,0,0.35)]">
              Find your way across India.
            </h1>
            <p className="mt-3 sm:mt-4 text-[16px] sm:text-[20px] text-white/92 max-w-xl drop-shadow-[0_1px_6px_rgba(0,0,0,0.35)]">
              Smarter routes. Better chances. Calmer journeys.
            </p>
          </div>

          {/* Desktop/tablet: search card sits on the lower edge of the photo */}
          <div className="hidden md:block absolute inset-x-0 bottom-0 px-8 lg:px-16 pb-8 lg:pb-10">
            <div className="max-w-[1040px] mx-auto">{searchCard}</div>
          </div>
        </div>
      </div>

      {/* Phones: search card in normal flow so the photo never covers it */}
      <div className="md:hidden relative z-10 -mt-6 px-1">{searchCard}</div>

      {/* Trust row */}
      <div className="max-w-[1400px] mx-auto flex flex-wrap items-center justify-center gap-x-6 gap-y-2 mt-5 sm:mt-6 text-[13px] sm:text-[14px] font-medium text-[var(--rw-muted)]">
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
          Live availability when supported
        </span>
      </div>
    </section>
  );
};
