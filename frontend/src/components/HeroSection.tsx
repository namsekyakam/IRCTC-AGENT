import React from 'react';
import { ArrowRightLeft, Search, Train, Zap, ShieldCheck, TrainFront, Bot, Ticket, Radio, History, Trash2, ArrowRight } from 'lucide-react';
import { StationInput } from './StationInput';
import { IRCTC_QUOTAS, TRAVEL_CLASSES } from '../constants';
import type { StationItem } from '../types';

const TODAY_ISO = new Date().toISOString().split('T')[0];

export interface RecentSearch {
  from: StationItem;
  to: StationItem;
  date: string;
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
  recentSearches: RecentSearch[];
  onPickRecent: (r: RecentSearch) => void;
  onClearRecent: () => void;
  onOpenAgent: () => void;
  onOpenPnr: () => void;
  onOpenTrack: () => void;
  settingsMenu: React.ReactNode;
}

function formatRecentDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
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
  recentSearches,
  onPickRecent,
  onClearRecent,
  onOpenAgent,
  onOpenPnr,
  onOpenTrack,
  settingsMenu,
}) => {
  const scrollToJourneys = () => document.getElementById('my-journeys')?.scrollIntoView({ behavior: 'smooth', block: 'center' });

  const navLink = (label: string, onClick: () => void, active = false) => (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`relative py-1.5 text-sm font-medium transition ${active ? 'text-white' : 'text-white/80 hover:text-white'}`}
    >
      {label}
      {active && <span className="absolute -bottom-1 left-0 right-0 h-0.5 rounded-full bg-white" />}
    </button>
  );

  return (
    <section className="relative w-full no-print">
      {/* ---------- Cinematic hero with its own top navigation ---------- */}
      <div className="relative w-full md:h-[660px] lg:h-[700px]">
        <div className="relative h-[360px] md:absolute md:inset-0 md:h-auto overflow-hidden md:rounded-b-[32px]">
          <img
            src="/hero-train.jpg"
            alt="An Indian passenger train crossing a bridge over a river valley at sunset"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(14,12,10,0.55) 0%, rgba(14,12,10,0.12) 30%, rgba(14,12,10,0.15) 55%, rgba(14,12,10,0.6) 100%), linear-gradient(90deg, rgba(14,12,10,0.45) 0%, rgba(14,12,10,0) 60%)',
            }}
          />
        </div>

        {/* Top navigation over the photo */}
        <nav aria-label="Main" className="absolute top-0 inset-x-0 z-20">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 sm:h-20 flex items-center justify-between gap-3">
            <a href="/" className="flex items-center gap-2.5 text-white shrink-0" aria-label="IRCTC Agent home">
              <span className="w-9 h-9 rounded-xl bg-white/15 border border-white/25 backdrop-blur-sm flex items-center justify-center">
                <TrainFront className="w-5 h-5" aria-hidden="true" />
              </span>
              <span className="text-base sm:text-lg font-semibold tracking-tight">IRCTC Agent</span>
            </a>

            <div className="hidden md:flex items-center gap-8">
              {navLink('Explore', () => window.scrollTo({ top: 0, behavior: 'smooth' }), true)}
              {navLink('My journeys', scrollToJourneys)}
              {navLink('Train status', onOpenTrack)}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenAgent}
                className="h-9 px-3 rounded-full border border-white/40 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-white/10 transition"
              >
                <Bot className="w-4 h-4" aria-hidden="true" />
                <span>Ask AI</span>
              </button>
              <span
                className="hidden lg:inline-flex h-9 items-center px-3.5 rounded-full border border-white/40 text-white text-[11px] font-semibold uppercase tracking-wider"
                title="Personal experimental project. Not an official IRCTC or Indian Railways service."
              >
                Experimental build
              </span>
              {settingsMenu}
            </div>
          </div>
        </nav>

        {/* Headline */}
        <div className="absolute inset-x-0 top-0 h-[360px] md:h-auto md:top-[150px] lg:top-[170px] z-10 pointer-events-none">
          <div className="max-w-6xl h-full mx-auto px-4 sm:px-6 flex flex-col justify-end md:justify-start pb-8 md:pb-0">
            <h1 className="text-[34px] sm:text-5xl lg:text-[64px] font-bold tracking-tight text-white leading-[1.04] max-w-2xl">
              Find your way across India.
            </h1>
            <p className="mt-3 text-base sm:text-xl text-white/90 max-w-lg">Smarter routes. Better chances. Calmer journeys.</p>
          </div>
        </div>

        {/* Search card: inside the photo on wide screens, below it on phones */}
        <div className="relative z-20 px-4 sm:px-6 mt-4 md:mt-0 md:absolute md:inset-x-0 md:bottom-10">
          <form
            onSubmit={onSubmit}
            aria-label="Journey search"
            className="max-w-5xl mx-auto rounded-[24px] border p-4 sm:p-5 shadow-[0_20px_50px_-20px_rgba(20,16,10,0.45)] backdrop-blur-md"
            style={{ borderColor: 'color-mix(in srgb, var(--warm-border) 80%, transparent)', backgroundColor: 'color-mix(in srgb, var(--card-bg) 94%, transparent)' }}
          >
            <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-2 md:gap-3 items-end">
              <StationInput label="From" value={fromStation} onChange={setFromStation} placeholder="Station, city or code" size="lg" />
              <div className="flex justify-center md:pb-1.5 -my-1 md:my-0">
                <button
                  type="button"
                  onClick={handleSwap}
                  aria-label="Swap origin and destination"
                  title="Swap origin and destination"
                  className="w-10 h-10 rounded-full border flex items-center justify-center bg-white dark:bg-zinc-900 shadow-sm transition active:scale-90 hover:border-zinc-400"
                  style={{ borderColor: 'var(--warm-border)', color: 'var(--accent)' }}
                >
                  <ArrowRightLeft className="w-4 h-4 rotate-90 md:rotate-0" />
                </button>
              </div>
              <StationInput label="To" value={toStation} onChange={setToStation} placeholder="Station, city or code" size="lg" />
            </div>

            <div className="mt-3 grid grid-cols-2 md:grid-cols-[1.1fr_1fr_1fr_1.2fr] gap-2 md:gap-3 items-end">
              <div className="col-span-2 md:col-span-1">
                <label htmlFor="hero-date" className="field-label">Date</label>
                <input id="hero-date" type="date" className="field" value={journeyDate} min={TODAY_ISO} onChange={e => setJourneyDate(e.target.value)} />
              </div>
              <div>
                <label htmlFor="hero-class" className="field-label">Class</label>
                <select id="hero-class" className="field" value={travelClass} onChange={e => setTravelClass(e.target.value)}>
                  {TRAVEL_CLASSES.map(c => (
                    <option key={c.code} value={c.code}>{c.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="hero-quota" className="field-label">Quota</label>
                <select id="hero-quota" className="field" value={quota} onChange={e => setQuota(e.target.value)}>
                  {IRCTC_QUOTAS.map(q => (
                    <option key={q.code} value={q.code}>{q.label}</option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                disabled={isSearching}
                className="col-span-2 md:col-span-1 h-12 rounded-xl text-white font-semibold text-[15px] inline-flex items-center justify-center gap-2 shadow-md transition hover:brightness-110 active:scale-[0.98] disabled:opacity-60 whitespace-nowrap"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                {isSearching ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Searching…
                  </>
                ) : (
                  <>
                    <Search className="w-4 h-4" aria-hidden="true" />
                    Find trains
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* ---------- Below the photo ---------- */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 mt-6 text-sm" style={{ color: 'var(--muted)' }}>
          <span className="flex items-center gap-1.5"><Train className="w-4 h-4" aria-hidden="true" />8,566+ stations</span>
          <span className="flex items-center gap-1.5"><Zap className="w-4 h-4" aria-hidden="true" />Direct + alternate routes</span>
          <span className="flex items-center gap-1.5"><ShieldCheck className="w-4 h-4" aria-hidden="true" />Live availability when supported</span>
        </div>

        {/* Quick actions */}
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            { icon: Ticket, title: 'Check PNR status', desc: 'See your booking status', onClick: onOpenPnr },
            { icon: Radio, title: 'Track your train', desc: 'Live running status', onClick: onOpenTrack, live: true },
            { icon: Bot, title: 'Ask the AI agent', desc: 'Plan a trip in plain words', onClick: onOpenAgent },
          ].map(({ icon: Icon, title, desc, onClick, live }) => (
            <button
              key={title}
              type="button"
              onClick={onClick}
              className="group flex items-center gap-3 p-4 rounded-2xl border text-left transition hover:shadow-sm hover:border-zinc-300"
              style={{ borderColor: 'var(--warm-border)', backgroundColor: 'var(--card-bg)' }}
            >
              <span
                className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                style={{ backgroundColor: 'color-mix(in srgb, var(--accent) 10%, transparent)', color: 'var(--accent)' }}
              >
                <Icon className={`w-5 h-5 ${live ? 'live-blink' : ''}`} aria-hidden="true" />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-semibold" style={{ color: 'var(--ink)' }}>{title}</span>
                <span className="block text-xs" style={{ color: 'var(--muted)' }}>{desc}</span>
              </span>
              <ArrowRight className="w-4 h-4 shrink-0 opacity-40 group-hover:opacity-80 transition" aria-hidden="true" />
            </button>
          ))}
        </div>

        {/* My journeys (recent searches, stored only in this browser) */}
        <div
          id="my-journeys"
          className="mt-3 p-4 rounded-2xl border"
          style={{ borderColor: 'var(--warm-border)', backgroundColor: 'var(--card-bg)' }}
        >
          <div className="flex items-center justify-between mb-3">
            <h2 className="flex items-center gap-2 text-sm font-semibold" style={{ color: 'var(--ink)' }}>
              <History className="w-4 h-4" style={{ color: 'var(--muted)' }} aria-hidden="true" />
              My journeys
            </h2>
            {recentSearches.length > 0 && (
              <button
                type="button"
                onClick={onClearRecent}
                className="inline-flex items-center gap-1 text-xs font-medium hover:text-red-600 transition"
                style={{ color: 'var(--muted)' }}
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                Clear
              </button>
            )}
          </div>
          {recentSearches.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {recentSearches.map(r => (
                <button
                  key={`${r.from.code}-${r.to.code}-${r.date}`}
                  type="button"
                  onClick={() => onPickRecent(r)}
                  className="h-9 px-3 rounded-xl border inline-flex items-center gap-2 text-sm transition hover:border-zinc-400"
                  style={{ borderColor: 'var(--warm-border)', color: 'var(--ink)' }}
                  title={`${r.from.name} to ${r.to.name}`}
                >
                  <span className="font-semibold">{r.from.code}</span>
                  <ArrowRight className="w-3.5 h-3.5 opacity-50" aria-hidden="true" />
                  <span className="font-semibold">{r.to.code}</span>
                  <span className="text-xs" style={{ color: 'var(--muted)' }}>{formatRecentDate(r.date)}</span>
                </button>
              ))}
            </div>
          ) : (
            <p className="text-sm" style={{ color: 'var(--muted)' }}>Your recent searches will appear here. They stay on this device only.</p>
          )}
        </div>
      </div>
    </section>
  );
};
