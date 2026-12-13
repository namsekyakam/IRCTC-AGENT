import React from 'react';
import { ArrowRight, History, Link2, ShieldCheck, Ticket, TrainFront } from 'lucide-react';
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

/** "HAZRAT NIZAMUDDIN" → "Hazrat Nizamuddin"; drops the " - All Stations" suffix. */
const stationName = (s: StationItem) =>
  s.name
    .replace(/\s*-\s*all stations$/i, '')
    .toLowerCase()
    .replace(/\b([a-z])/g, (m) => m.toUpperCase());

/** Content under the homepage search: recent searches and popular routes (the tools live in the search card tabs). */
export const HomeHighlights: React.FC<HomeHighlightsProps> = ({ recent, onOpenRecent, onPickRoute }) => {
  const city = (s: StationItem) => s.city || s.name;
  // Two recents between the same cities (e.g. COR→NZM and COR→NDLS) would look identical, so
  // those show the actual station names instead of the city names.
  const pairCount = new Map<string, number>();
  for (const r of recent) {
    const k = `${city(r.from)}|${city(r.to)}`;
    pairCount.set(k, (pairCount.get(k) ?? 0) + 1);
  }
  const isDup = (r: RecentItem) => (pairCount.get(`${city(r.from)}|${city(r.to)}`) ?? 0) > 1;

  return (
    <div className="max-w-[1180px] mx-auto px-4 sm:px-6 pt-8 sm:pt-10 space-y-10">
      {/* Most important tip, so it sits first under the search box */}
      <section
        aria-labelledby="home-connecting"
        className="rounded-[20px] border-2 border-[var(--rw-amber-border)] bg-[var(--rw-amber-soft)] p-5 sm:p-6"
      >
        <div className="flex items-start gap-3">
          <span className="shrink-0 w-11 h-11 rounded-xl bg-[var(--rw-amber)] text-white flex items-center justify-center" aria-hidden="true">
            <Link2 className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[12px] font-bold uppercase tracking-wide text-[var(--rw-amber)]">Important</p>
            <h2 id="home-connecting" className="text-[18px] sm:text-[20px] font-bold text-[var(--rw-text)] leading-snug">
              Taking two trains? Always book them as a connecting journey on IRCTC
            </h2>
            <p className="mt-1 text-[14px] text-[var(--rw-text)]">
              No direct seat? Two trains with one change often has seats. When you book the second train, use IRCTC's connecting journey option so
              your two tickets are linked.
            </p>
          </div>
        </div>
        <ol className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-3">
          {[
            { icon: TrainFront, title: '1. Book the first train', text: 'Book your first train on IRCTC as usual.' },
            { icon: Ticket, title: '2. Add the second train', text: 'Book the next train from the change station and link it to your first ticket (PNR).' },
            {
              icon: ShieldCheck,
              title: '3. You are protected',
              text: 'If the first train runs late and you miss the second, linked tickets let you claim a refund for the missed train.',
            },
          ].map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex gap-3 rounded-2xl bg-[var(--rw-card)] border border-[var(--rw-amber-border)] p-3.5">
              <Icon className="w-5 h-5 shrink-0 mt-0.5 text-[var(--rw-amber)]" aria-hidden="true" />
              <span>
                <span className="block text-[14px] font-semibold text-[var(--rw-text)]">{title}</span>
                <span className="block text-[13px] text-[var(--rw-muted)] mt-0.5">{text}</span>
              </span>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-[12px] text-[var(--rw-muted)]">
          Tip: search here first. Results marked <strong>1 change</strong> show the two trains to book. Check IRCTC for the latest refund rules.
        </p>
      </section>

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
                  {isDup(r) ? stationName(r.from) : city(r.from)} <ArrowRight className="w-3.5 h-3.5 shrink-0 text-[var(--rw-muted)]" aria-hidden="true" />{' '}
                  {isDup(r) ? stationName(r.to) : city(r.to)}
                </span>
                <span className="block text-[12px] text-[var(--rw-muted)] mt-0.5">
                  {r.from.code} → {r.to.code} · {formatLongDate(r.date)}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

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
