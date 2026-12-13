import React from 'react';
import { ArrowRight, Bot, History, MapPinned, Shuffle, Ticket } from 'lucide-react';
import type { StationItem } from '../types';
import { formatLongDate } from './results/resultUtils';

interface RecentItem {
  from: StationItem;
  to: StationItem;
  date: string;
}

interface HomeHighlightsProps {
  recent: RecentItem[];
  onOpenRecent: (r: RecentItem) => void;
  onPickRoute: (from: StationItem, to: StationItem) => void;
  onSeatHop: () => void;
  onTrack: () => void;
  onPnr: () => void;
  onAgent: () => void;
}

const stn = (code: string, name: string, city: string, state: string): StationItem => ({ code, name, city, state });
const DELHI = stn('NDLS', 'DELHI - All Stations', 'New Delhi', 'Delhi');
const MUMBAI = stn('CSMT', 'MUMBAI - All Stations', 'Mumbai', 'Maharashtra');
const KOLKATA = stn('HWH', 'KOLKATA - All Stations', 'Kolkata', 'West Bengal');
const BENGALURU = stn('SBC', 'BENGALURU - All Stations', 'Bengaluru', 'Karnataka');
const CHENNAI = stn('MAS', 'CHENNAI - All Stations', 'Chennai', 'Tamil Nadu');
const HYDERABAD = stn('SC', 'HYDERABAD - All Stations', 'Hyderabad', 'Telangana');
const PUNE = stn('PUNE', 'PUNE - All Stations', 'Pune', 'Maharashtra');
const JAIPUR = stn('JP', 'JAIPUR - All Stations', 'Jaipur', 'Rajasthan');
const LUCKNOW = stn('LKO', 'LUCKNOW - All Stations', 'Lucknow', 'Uttar Pradesh');
const PATNA = stn('PNBE', 'PATNA - All Stations', 'Patna', 'Bihar');

const POPULAR_ROUTES: [StationItem, StationItem][] = [
  [DELHI, MUMBAI],
  [DELHI, KOLKATA],
  [BENGALURU, CHENNAI],
  [MUMBAI, PUNE],
  [HYDERABAD, BENGALURU],
  [DELHI, JAIPUR],
  [DELHI, LUCKNOW],
  [KOLKATA, PATNA],
];

const TOOLS = [
  {
    key: 'seathop',
    icon: Shuffle,
    title: 'Seat-hop finder',
    text: 'Waitlisted on a train? Find split tickets on the same train that are confirmed.',
  },
  { key: 'track', icon: MapPinned, title: 'Track a train', text: 'Live running status, delay and the next station.' },
  { key: 'pnr', icon: Ticket, title: 'PNR status', text: 'Check if your ticket is confirmed and your coach and berth.' },
  { key: 'agent', icon: Bot, title: 'Ask the AI agent', text: 'Type your trip in plain words, like “Delhi to Patna this Friday under ₹1,500”.' },
] as const;

/** Content under the homepage search: recent searches, popular routes and quick tools. */
export const HomeHighlights: React.FC<HomeHighlightsProps> = ({ recent, onOpenRecent, onPickRoute, onSeatHop, onTrack, onPnr, onAgent }) => {
  const actions: Record<(typeof TOOLS)[number]['key'], () => void> = { seathop: onSeatHop, track: onTrack, pnr: onPnr, agent: onAgent };
  const city = (s: StationItem) => s.city || s.name;

  return (
    <div className="max-w-[1180px] mx-auto px-4 sm:px-6 pt-8 sm:pt-10 space-y-10">
      {recent.length > 0 && (
        <section aria-labelledby="home-recent">
          <h2 id="home-recent" className="flex items-center gap-2 text-[18px] font-semibold mb-3">
            <History className="w-5 h-5 text-[var(--rw-muted)]" aria-hidden="true" />
            Pick up where you left off
          </h2>
          <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
            {recent.map((r) => (
              <button
                key={`${r.from.code}-${r.to.code}-${r.date}`}
                type="button"
                onClick={() => onOpenRecent(r)}
                className="shrink-0 min-w-[220px] text-left rounded-2xl border border-[var(--rw-border)] bg-[var(--rw-card)] px-4 py-3 hover:border-[var(--rw-primary)] transition"
              >
                <span className="flex items-center gap-1.5 text-[15px] font-semibold">
                  {city(r.from)} <ArrowRight className="w-3.5 h-3.5 text-[var(--rw-muted)]" aria-hidden="true" /> {city(r.to)}
                </span>
                <span className="block text-[12px] text-[var(--rw-muted)] mt-0.5">
                  {r.from.code} → {r.to.code} · {formatLongDate(r.date)}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      <section aria-labelledby="home-tools">
        <h2 id="home-tools" className="text-[18px] font-semibold">
          More ways to get a seat
        </h2>
        <p className="text-[14px] text-[var(--rw-muted)] mb-4">Tools that help when the usual search shows a waitlist.</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {TOOLS.map(({ key, icon: Icon, title, text }) => (
            <button
              key={key}
              type="button"
              onClick={actions[key]}
              className="group text-left rounded-2xl border border-[var(--rw-border)] bg-[var(--rw-card)] p-4 hover:border-[var(--rw-primary)] hover:shadow-[0_8px_24px_rgba(20,30,60,0.08)] transition flex gap-3 sm:block"
            >
              <span className="w-10 h-10 shrink-0 rounded-xl bg-[var(--rw-primary-soft)] text-[var(--rw-primary)] flex items-center justify-center sm:mb-3" aria-hidden="true">
                <Icon className="w-5 h-5" />
              </span>
              <span className="flex-1 min-w-0">
              <span className="flex items-center justify-between text-[15px] font-semibold">
                {title}
                <ArrowRight className="w-4 h-4 text-[var(--rw-muted)] group-hover:text-[var(--rw-primary)] group-hover:translate-x-0.5 transition" aria-hidden="true" />
              </span>
              <span className="block mt-1 text-[13px] leading-relaxed text-[var(--rw-muted)]">{text}</span>
              </span>
            </button>
          ))}
        </div>
      </section>

      <section aria-labelledby="home-popular">
        <h2 id="home-popular" className="text-[18px] font-semibold">
          Popular routes
        </h2>
        <p className="text-[14px] text-[var(--rw-muted)] mb-4">Tap one to fill in the search, then pick your date.</p>
        <div className="flex flex-wrap gap-2">
          {POPULAR_ROUTES.map(([from, to]) => (
            <button
              key={`${from.code}-${to.code}`}
              type="button"
              onClick={() => onPickRoute(from, to)}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-full border border-[var(--rw-border)] bg-[var(--rw-card)] text-[14px] hover:border-[var(--rw-primary)] hover:text-[var(--rw-primary)] transition"
            >
              {city(from)} <ArrowRight className="w-3.5 h-3.5 opacity-60" aria-hidden="true" /> {city(to)}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
