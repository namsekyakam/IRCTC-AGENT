import React from 'react';
import { ArrowRightLeft, Search, Train, Zap, ShieldCheck } from 'lucide-react';
import { StationInput } from './StationInput';
import { IRCTC_QUOTAS, TRAVEL_CLASSES } from '../constants';
import type { StationItem } from '../types';

const TODAY_ISO = new Date().toISOString().split('T')[0];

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
}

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
}) => {
  return (
    <section className="relative w-full no-print">
      {/* Cinematic Hero Image */}
      <div className="relative h-[300px] sm:h-[480px] lg:h-[560px] w-full overflow-hidden">
        <img
          src="/hero-train.jpg"
          alt="An Indian passenger train crossing a bridge over a river valley at sunset"
          className="absolute inset-0 w-full h-full object-cover motion-safe:scale-105 motion-safe:transition-transform motion-safe:duration-[8000ms]"
        />
        {/* Gradient overlay for legible text */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(10,12,20,0.35) 0%, rgba(10,12,20,0.1) 35%, rgba(10,12,20,0.75) 100%), linear-gradient(90deg, rgba(10,12,20,0.55) 0%, rgba(10,12,20,0.05) 55%)',
          }}
        />

        <div className="relative h-full max-w-6xl mx-auto px-4 sm:px-6 flex flex-col justify-end sm:justify-center pb-8 sm:pb-28">
          <h1 className="text-[34px] sm:text-5xl lg:text-[60px] font-bold tracking-tight text-white leading-[1.05] max-w-xl drop-shadow-sm">
            Find your way across India.
          </h1>
          <p className="mt-3 text-base sm:text-lg text-white/90 max-w-md">
            Smarter routes. Better chances. Calmer journeys.
          </p>
        </div>
      </div>

      {/* Translucent Search Surface anchored at hero's lower edge */}
      <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 mt-4 sm:-mt-20">
        <form
          onSubmit={onSubmit}
          aria-label="Journey search"
          className="rounded-[22px] sm:rounded-[26px] border border-[var(--warm-border)] bg-white/92 dark:bg-zinc-900/92 backdrop-blur-md shadow-xl p-4 sm:p-6 space-y-3 sm:space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-11 gap-2.5 items-end">
            <div className="md:col-span-5">
              <StationInput
                label="From"
                value={fromStation}
                onChange={setFromStation}
                placeholder="Search origin station or city..."
                size="lg"
              />
            </div>
            <div className="md:col-span-1 flex items-center justify-center -my-1.5 md:my-0 md:pb-0.5 z-10">
              <button
                type="button"
                onClick={handleSwap}
                title="Swap origin and destination"
                aria-label="Swap origin and destination"
                className="p-2.5 sm:p-3 rounded-full border border-[var(--warm-border)] hover:border-current bg-white dark:bg-zinc-800 transition active:scale-90 shadow-sm flex items-center justify-center cursor-pointer"
                style={{ color: 'var(--accent)' }}
              >
                <ArrowRightLeft className="w-4 h-4 rotate-90 md:rotate-0 transition-transform" />
              </button>
            </div>
            <div className="md:col-span-5">
              <StationInput
                label="To"
                value={toStation}
                onChange={setToStation}
                placeholder="Search destination station or city..."
                size="lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5">
            <div className="col-span-2 sm:col-span-1">
              <label htmlFor="hero-date" className="block text-xs font-bold uppercase tracking-wider mb-1.5" style={{ color: 'var(--muted)' }}>
                Date
              </label>
              <input
                id="hero-date"
                type="date"
                value={journeyDate}
                min={TODAY_ISO}
                onChange={e => setJourneyDate(e.target.value)}
                className="w-full px-3.5 py-3 bg-white dark:bg-zinc-950 border border-[var(--warm-border)] rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 transition shadow-xs"
                style={{ color: 'var(--ink)', ['--tw-ring-color' as any]: 'var(--accent)' }}
              />
            </div>
            <div className="col-span-1">
              <label htmlFor="hero-quota" className="block text-xs font-bold uppercase tracking-wider mb-1.5" style={{ color: 'var(--muted)' }}>
                Quota
              </label>
              <select
                id="hero-quota"
                value={quota}
                onChange={e => setQuota(e.target.value)}
                className="w-full px-2.5 py-3 bg-white dark:bg-zinc-950 border border-[var(--warm-border)] rounded-xl text-xs sm:text-sm font-semibold focus:outline-none focus:ring-2 transition shadow-xs"
                style={{ color: 'var(--ink)', ['--tw-ring-color' as any]: 'var(--accent)' }}
              >
                {IRCTC_QUOTAS.map(q => (
                  <option key={q.code} value={q.code}>
                    {q.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-span-1">
              <label htmlFor="hero-class" className="block text-xs font-bold uppercase tracking-wider mb-1.5" style={{ color: 'var(--muted)' }}>
                Class
              </label>
              <select
                id="hero-class"
                value={travelClass}
                onChange={e => setTravelClass(e.target.value)}
                className="w-full px-2.5 py-3 bg-white dark:bg-zinc-950 border border-[var(--warm-border)] rounded-xl text-xs sm:text-sm font-semibold focus:outline-none focus:ring-2 transition shadow-xs"
                style={{ color: 'var(--ink)', ['--tw-ring-color' as any]: 'var(--accent)' }}
              >
                {TRAVEL_CLASSES.map(c => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-span-2 flex items-end">
              <button
                type="submit"
                disabled={isSearching}
                className="w-full py-3 px-5 rounded-xl text-white font-bold text-sm flex items-center justify-center gap-2 transition shadow-md active:scale-[0.98] disabled:opacity-60"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                {isSearching ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Searching...
                  </>
                ) : (
                  <>
                    <Search className="w-4 h-4" />
                    Find trains
                  </>
                )}
              </button>
            </div>
          </div>
        </form>

        {/* Trust / capability row */}
        <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 mt-4 text-xs sm:text-sm font-medium" style={{ color: 'var(--muted)' }}>
          <span className="flex items-center gap-1.5">
            <Train className="w-3.5 h-3.5" />
            8,566+ stations
          </span>
          <span className="flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5" />
            Direct + alternate routes
          </span>
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            Live availability when supported
          </span>
        </div>
      </div>
    </section>
  );
};
