import React from 'react';
import { ArrowRight, History, Link2, ShieldCheck, Ticket, TrainFront } from 'lucide-react';
import type { StationItem } from '../types';
import { formatLongDate } from './results/resultUtils';
import { useReveal } from '../utils/useReveal';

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
  // Always show the station's own name (e.g. "Hazrat Nizamuddin" vs "New Delhi"), so two trips
  // to the same city never look identical. "All Stations" entries show the city.
  const stationLabel = (s: StationItem) => (/all stations/i.test(s.name) ? city(s) : stationName(s));

  const revealRef = useReveal<HTMLDivElement>([recent.length]);

  return (
    <div ref={revealRef} className="max-w-[1180px] mx-auto px-4 sm:px-6 pt-8 sm:pt-10 space-y-10">
      {recent.length > 0 && (
        <section aria-labelledby="home-recent">
          <h2 id="home-recent" className="m-reveal flex items-center gap-2 text-[18px] font-semibold mb-3">
            <History className="w-5 h-5 text-[var(--rw-muted)]" aria-hidden="true" />
            Pick up where you left off
          </h2>
          {/* A wrapping grid, so no card is ever cut off at the screen edge */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {recent.map((r, i) => (
              <button
                key={`${r.from.code}-${r.to.code}-${r.date}`}
                type="button"
                onClick={() => onOpenRecent(r)}
                style={{ '--i': i + 1 } as React.CSSProperties}
                className="m-reveal m-lift m-press group flex items-center gap-3 text-left rounded-2xl border border-[var(--rw-border)] bg-[var(--rw-card)] px-4 py-3 hover:border-[var(--rw-primary)] transition"
              >
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-1.5 text-[15px] font-semibold leading-snug">
                    <span>{stationLabel(r.from)}</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0 text-[var(--rw-muted)]" aria-hidden="true" />
                    <span>{stationLabel(r.to)}</span>
                  </span>
                  <span className="block text-[12px] text-[var(--rw-muted)] mt-0.5">
                    <span className="font-semibold text-[var(--rw-text)]">
                      {r.from.code} → {r.to.code}
                    </span>{' '}
                    · {formatLongDate(r.date)}
                  </span>
                </span>
                <ArrowRight
                  className="m-arrow w-4 h-4 shrink-0 text-[var(--rw-muted)] group-hover:text-[var(--rw-primary)] transition"
                  aria-hidden="true"
                />
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Important tip: short, one row of three steps */}
      <section
        aria-labelledby="home-connecting"
        className="m-reveal rounded-[20px] border border-[var(--rw-amber-border)] bg-[var(--rw-amber-soft)] p-4 sm:p-5"
      >
        <div className="flex items-start gap-3">
          <span className="shrink-0 w-9 h-9 rounded-xl bg-[var(--rw-amber)] text-white flex items-center justify-center" aria-hidden="true">
            <Link2 className="w-[18px] h-[18px]" />
          </span>
          <div className="min-w-0">
            <h2 id="home-connecting" className="text-[16px] sm:text-[17px] font-bold text-[var(--rw-text)] leading-snug">
              <span className="text-[var(--rw-amber)]">Important:</span> taking two trains? Book them as a connecting journey on IRCTC
            </h2>
            <p className="mt-0.5 text-[13px] text-[var(--rw-muted)]">
              Linked tickets protect you if the first train is late. Results marked <strong>1 change</strong> show the two trains to book.
            </p>
          </div>
        </div>
        <ol className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
          {[
            { icon: TrainFront, title: 'Book train 1', text: 'Book it on IRCTC as usual.' },
            { icon: Ticket, title: 'Link train 2', text: 'Book the next train as a connecting journey to the first PNR.' },
            { icon: ShieldCheck, title: 'You are covered', text: 'Miss train 2 due to a late train 1? Claim a refund.' },
          ].map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="flex items-start gap-2.5 rounded-xl bg-[var(--rw-card)] border border-[var(--rw-amber-border)] px-3 py-2.5">
              <Icon className="w-4 h-4 shrink-0 mt-0.5 text-[var(--rw-amber)]" aria-hidden="true" />
              <span className="text-[13px] leading-snug">
                <span className="font-semibold text-[var(--rw-text)]">
                  {i + 1}. {title}.
                </span>{' '}
                <span className="text-[var(--rw-muted)]">{text}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="home-popular">
        <h2 id="home-popular" className="m-reveal text-[18px] font-semibold">
          Popular routes
        </h2>
        <p className="m-reveal text-[14px] text-[var(--rw-muted)] mb-4">Tap one to fill in the search, then pick your date.</p>
        <div className="flex flex-wrap gap-2">
          {POPULAR_ROUTES.map(([from, to], i) => (
            <button
              key={`${from.code}-${to.code}`}
              type="button"
              onClick={() => onPickRoute(from, to)}
              style={{ '--i': i } as React.CSSProperties}
              className="m-reveal m-press inline-flex items-center gap-1.5 h-10 px-4 rounded-full border border-[var(--rw-border)] bg-[var(--rw-card)] text-[14px] hover:border-[var(--rw-primary)] hover:text-[var(--rw-primary)] transition"
            >
              {city(from)} <ArrowRight className="w-3.5 h-3.5 opacity-60" aria-hidden="true" /> {city(to)}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
