import React, { useState } from 'react';
import {
  Clock,
  ExternalLink,
  Copy,
  Check,
  MapPin,
  Car,
  Zap,
  Target,
  LayoutGrid,
  Bell,
  Share2,
  ArrowRightLeft,
  CircleCheck,
  CircleDashed,
  CircleAlert,
  TimerOff,
  Radio,
} from 'lucide-react';
import type { RouteItinerary } from '../types';
import { useToast } from './Toast';
import { useTheme } from '../context/ThemeContext';
import { formatDisplayTime } from '../utils/time';
import { StationArrow } from './StationArrow';

interface ItineraryCardProps {
  itinerary: RouteItinerary;
  fromName?: string;
  toName?: string;
  doj?: string;
  onOpenSchedule?: (trainNo: string, trainName: string, boarding: string, alighting: string, view?: 'LIST' | 'MAP' | 'LIVE') => void;
  onOpenCoachLayout?: (trainNo: string, trainName: string) => void;
  onOpenFareBreakdown?: (fare: number, travelClass: string, trainNo: string, trainName: string) => void;
  onOpenWatchdog?: (trainNo: string, trainName: string, fromStn: string, toStn: string, travelClass: string) => void;
  onOpenExportShare?: (itinerary: RouteItinerary) => void;
}

// Status -> colour theme map, used across the whole card for quick visual scanning.
const STATUS_THEME = {
  CONFIRMED: {
    ring: 'border-emerald-300 dark:border-emerald-700/60 hover:border-emerald-400 dark:hover:border-emerald-600',
    headerBg: 'bg-emerald-50/70 dark:bg-emerald-950/30',
    badge: 'bg-emerald-600 text-white',
    icon: <CircleCheck className="w-3.5 h-3.5" />,
    label: 'CONFIRMED',
  },
  RAC: {
    ring: 'border-amber-300 dark:border-amber-700/60 hover:border-amber-400 dark:hover:border-amber-600',
    headerBg: 'bg-amber-50/70 dark:bg-amber-950/30',
    badge: 'bg-amber-500 text-white',
    icon: <CircleDashed className="w-3.5 h-3.5" />,
    label: 'RAC',
  },
  WAITLIST: {
    ring: 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600',
    headerBg: 'bg-zinc-50/70 dark:bg-zinc-900/40',
    badge: 'bg-zinc-500 text-white',
    icon: <CircleDashed className="w-3.5 h-3.5" />,
    label: 'WAITLIST',
  },
  REGRET: {
    ring: 'border-red-200 dark:border-red-900/60 hover:border-red-300 dark:hover:border-red-700',
    headerBg: 'bg-red-50/60 dark:bg-red-950/20',
    badge: 'bg-red-500 text-white',
    icon: <CircleAlert className="w-3.5 h-3.5" />,
    label: 'REGRET',
  },
} as const;

const TYPE_THEME: Record<string, { bg: string; text: string; border: string; label: string; icon: React.ReactNode }> = {
  DIRECT: { bg: 'bg-blue-50 dark:bg-blue-950/30', text: 'text-blue-700 dark:text-blue-400', border: 'border-blue-200 dark:border-blue-800', label: 'Direct Train', icon: null },
  '1_TRANSFER': { bg: 'bg-purple-50 dark:bg-purple-950/30', text: 'text-purple-700 dark:text-purple-400', border: 'border-purple-200 dark:border-purple-800', label: '1-Transfer', icon: <ArrowRightLeft className="w-3 h-3" /> },
  SAME_TRAIN_SPLIT: { bg: 'bg-amber-50 dark:bg-amber-950/30', text: 'text-amber-700 dark:text-amber-400', border: 'border-amber-300 dark:border-amber-800', label: 'Same Train Split', icon: <Zap className="w-3 h-3" /> },
  POINT_BEYOND: { bg: 'bg-teal-50 dark:bg-teal-950/30', text: 'text-teal-700 dark:text-teal-400', border: 'border-teal-300 dark:border-teal-800', label: 'Origin Quota Hack', icon: <Target className="w-3 h-3" /> },
};

function isoToday(): string {
  return new Date().toISOString().split('T')[0];
}

const CLASS_FULL_NAMES: Record<string, string> = {
  '1A': 'AC First Class',
  '2A': 'AC 2 Tier',
  '3A': 'AC 3 Tier',
  '3E': 'AC 3 Economy',
  SL: 'Sleeper',
  CC: 'AC Chair Car',
  EC: 'Exec. Chair Car',
  '2S': '2nd Sitting',
};

const CHIP =
  'inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 whitespace-nowrap';
const CHIP_BUTTON = `${CHIP} hover:border-zinc-400 dark:hover:border-zinc-500 transition cursor-pointer`;

/** A small side-view train running on a sleeper track, with the leg duration above it. */
const RailTrack: React.FC<{ duration: string }> = ({ duration }) => (
  <div className="relative flex flex-col items-center min-w-[96px]" aria-hidden="true">
    <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1">{duration}</span>
    <div className="relative w-full h-6">
      {/* rails + sleepers */}
      <div
        className="absolute inset-x-0 bottom-0.5 h-1.5 rounded-sm opacity-50"
        style={{
          background:
            'linear-gradient(var(--accent), var(--accent)) top / 100% 1px no-repeat, linear-gradient(var(--accent), var(--accent)) bottom / 100% 1px no-repeat, repeating-linear-gradient(90deg, var(--accent) 0 2px, transparent 2px 9px)',
        }}
      />
      <span className="absolute left-0 bottom-0 w-2.5 h-2.5 rounded-full border-2 bg-white dark:bg-zinc-900" style={{ borderColor: 'var(--accent)' }} />
      <span className="absolute right-0 bottom-0 w-2.5 h-2.5 rounded-full" style={{ backgroundColor: 'var(--accent)' }} />
      {/* train */}
      <svg viewBox="0 0 92 20" className="absolute left-1/2 -translate-x-1/2 bottom-1.5 h-5 w-[92px]">
        <g fill="var(--accent)">
          <rect x="0" y="4" width="26" height="12" rx="2" />
          <rect x="29" y="4" width="26" height="12" rx="2" />
          <path d="M58 4h24c5 0 9 5 10 12H58z" />
        </g>
        <g fill="#fff" opacity="0.9">
          <rect x="3" y="7" width="5" height="4" rx="1" /><rect x="10.5" y="7" width="5" height="4" rx="1" /><rect x="18" y="7" width="5" height="4" rx="1" />
          <rect x="32" y="7" width="5" height="4" rx="1" /><rect x="39.5" y="7" width="5" height="4" rx="1" /><rect x="47" y="7" width="5" height="4" rx="1" />
          <rect x="61" y="7" width="6" height="4" rx="1" /><path d="M80 7h3c2 0 4 2 5 4h-8z" />
        </g>
        <rect x="0" y="12.5" width="92" height="1.2" fill="var(--signal)" />
        <g fill="#20232B">
          <circle cx="6" cy="17.5" r="2" /><circle cx="20" cy="17.5" r="2" /><circle cx="35" cy="17.5" r="2" /><circle cx="49" cy="17.5" r="2" /><circle cx="66" cy="17.5" r="2" /><circle cx="82" cy="17.5" r="2" />
        </g>
      </svg>
    </div>
  </div>
);

const StationLabel: React.FC<{ code: string; name?: string | null; caption: string; day?: string; align?: 'left' | 'right' }> = ({
  code,
  name,
  caption,
  day,
  align = 'left',
}) => (
  <div className={`pt-2 min-w-0 ${align === 'right' ? 'text-right' : ''}`}>
    {day && <span className="block text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">{day}</span>}
    <span className="block text-[10px] uppercase tracking-wider text-zinc-400">{caption}</span>
    <span className={`flex items-center gap-1.5 ${align === 'right' ? 'justify-end' : ''}`}>
      {name && <span className="text-sm font-semibold text-zinc-800 dark:text-zinc-100 truncate max-w-[160px] sm:max-w-[240px]">{name}</span>}
      <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300">
        {code}
      </span>
    </span>
  </div>
);

export const ItineraryCard: React.FC<ItineraryCardProps> = ({
  itinerary,
  fromName = '',
  toName = '',
  doj = '',
  onOpenSchedule,
  onOpenCoachLayout,
  onOpenFareBreakdown,
  onOpenWatchdog,
  onOpenExportShare,
}) => {
  const [copied, setCopied] = useState(false);
  const { showToast } = useToast();
  const { use12Hour } = useTheme();

  const confidence = (itinerary.booking_confidence || 'WAITLIST') as keyof typeof STATUS_THEME;
  const statusTheme = STATUS_THEME[confidence] || STATUS_THEME.WAITLIST;
  const typeTheme = TYPE_THEME[itinerary.type] || TYPE_THEME.DIRECT;

  const leg1 = itinerary.legs[0];
  const leg2 = itinerary.legs.length > 1 ? itinerary.legs[1] : null;

  const isSplit = itinerary.type === 'SAME_TRAIN_SPLIT';

  const fmt = (raw: string) => formatDisplayTime(raw, use12Hour);

  const isDeparted = (dep_time_only?: string): boolean => {
    if (!dep_time_only || doj !== isoToday()) return false;
    const now = new Date();
    const [h, m] = dep_time_only.split(':').map(Number);
    if (Number.isNaN(h) || Number.isNaN(m)) return false;
    const depMinutes = h * 60 + m;
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    return nowMinutes > depMinutes;
  };

  const handleCopy = () => {
    const routeTitle = fromName && toName ? `${fromName} → ${toName} (${doj})` : `${itinerary.origin} → ${itinerary.destination}`;
    const text = `IRCTC AGENT — Route Option #${itinerary.rank} [${routeTitle}]:
Leg 1: ${leg1.train_no} ${leg1.train_name} (${leg1.from} ${leg1.departure} → ${leg1.to} ${leg1.arrival})
${leg2 ? `Transfer: ${itinerary.layover_str} layover at ${itinerary.hub} (${itinerary.transfer_type})${itinerary.inter_station_transfer ? ` [Inter-station: ${leg1.to} -> ${leg2.from}, ~${itinerary.hub_distance_km}km, ~${itinerary.recommended_cab_mins}m cab]` : ''}\nLeg 2: ${leg2.train_no} ${leg2.train_name} (${leg2.from} ${leg2.departure} → ${leg2.to} ${leg2.arrival})\n` : ''}Total Travel: ${itinerary.total_duration_str}
Status: ${itinerary.booking_confidence}${itinerary.confirmation_probability ? ` (${itinerary.confirmation_probability}% probability)` : ''}`;

    navigator.clipboard.writeText(text);
    setCopied(true);
    showToast(`Copied Option #${itinerary.rank} details to clipboard`, 'success');
    setTimeout(() => setCopied(false), 2200);
  };

  const irctcBookingUrl = itinerary.irctc_link || `https://www.irctc.co.in/nget/train-search`;

  const itineraryLink = (trainNo: string, from: string, to: string, cls: string): string => {
    const parts = doj.split('-');
    const dmy = parts.length === 3 && parts[0].length === 4 ? `${parts[2]}${parts[1]}${parts[0]}` : doj.replace(/-/g, '');
    return `https://www.irctc.co.in/nget/booking?trainNo=${trainNo}&date=${dmy}&from=${from}&to=${to}&class=${cls}&quota=GN`;
  };

  const renderLeg = (leg: typeof leg1, labelFrom: string, labelTo: string) => {
    const departed = isDeparted(leg.dep_time_only);
    return (
      <div className={`p-3.5 rounded-lg border ${statusTheme.headerBg} border-zinc-200/80 dark:border-zinc-800/80`}>
        <div className="flex flex-wrap items-center gap-2 mb-3 pb-3 border-b border-zinc-200/60 dark:border-zinc-800/60">
          <span className={CHIP}>{leg.train_no}</span>
          <span className="text-sm sm:text-base font-semibold text-zinc-900 dark:text-white mr-1">
            {leg.train_name}
          </span>

          {leg.category && <span className={CHIP}>{leg.category.badge}</span>}

          {departed && (
            <span className={`${CHIP} !bg-zinc-800 !text-white !border-zinc-800`}>
              <TimerOff className="w-3 h-3" />
              Departed
            </span>
          )}

          {onOpenSchedule && (
            <button
              type="button"
              onClick={() => onOpenSchedule(leg.train_no, leg.train_name, leg.from, leg.to, 'LIST')}
              className={CHIP_BUTTON}
            >
              <MapPin className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} aria-hidden="true" />
              Train schedule
            </button>
          )}

          {onOpenSchedule && (
            <button
              type="button"
              onClick={() => onOpenSchedule(leg.train_no, leg.train_name, leg.from, leg.to, 'LIVE')}
              className={CHIP_BUTTON}
            >
              <Radio className="w-3.5 h-3.5 live-blink" aria-hidden="true" />
              Track this train
            </button>
          )}

          {onOpenCoachLayout && (
            <button
              type="button"
              onClick={() => onOpenCoachLayout(leg.train_no, leg.train_name)}
              className={CHIP_BUTTON}
            >
              <LayoutGrid className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} aria-hidden="true" />
              Seats
            </button>
          )}

          <span className={CHIP}>
            <Clock className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
            {leg.duration}
          </span>
        </div>

        {/* Departure -> Arrival: times sit on the same baseline as the track */}
        <div className="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 sm:gap-x-5">
          <span className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-900 dark:text-white leading-none">
            {fmt(leg.dep_time_only || leg.departure.split(' ').pop() || '')}
          </span>
          <RailTrack duration={leg.duration} />
          <span className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-900 dark:text-white leading-none text-right">
            {fmt(leg.arr_time_only || leg.arrival.split(' ').pop() || '')}
          </span>

          <StationLabel code={leg.from} name={leg.from_name} caption={labelFrom} day={leg.day_of_journey} />
          <span />
          <StationLabel code={leg.to} name={leg.to_name} caption={labelTo} align="right" day={leg.day_of_journey ? '\u00a0' : undefined} />
        </div>

        {/* Available Classes — IRCTC-style class cards */}
        <div className="mt-4">
          <span className="text-[10px] font-mono uppercase text-zinc-400 block mb-1.5">Available Classes</span>
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
            {Object.entries(leg.seats).map(([cls, status]) => {
              const isAvail = status.includes('AVAILABLE') && !/\bWL\b|REGRET|NOT AVAILABLE/.test(status);
              const isRacSeat = status.includes('RAC');
              const fare = leg.fares?.[cls];
              const prediction = leg.predictions?.[cls];
              const classLink = itineraryLink(leg.train_no, leg.from, leg.to, cls);
              return (
                <div
                  key={cls}
                  className="shrink-0 w-40 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-2.5 flex flex-col gap-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-zinc-800 dark:text-zinc-200 truncate" title={CLASS_FULL_NAMES[cls] || cls}>
                      {CLASS_FULL_NAMES[cls] || cls} ({cls})
                    </span>
                  </div>
                  <span
                    className={`text-[11px] font-mono font-semibold ${
                      isAvail
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : isRacSeat
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-red-500/90 dark:text-red-400/80'
                    }`}
                  >
                    {status}
                  </span>
                  {prediction && !isAvail && (
                    <span
                      className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md w-fit"
                      title="Estimate based on historical patterns"
                      style={{
                        backgroundColor: /high|very/i.test(prediction) ? 'color-mix(in srgb, var(--success) 12%, transparent)' : /low/i.test(prediction) ? 'color-mix(in srgb, var(--signal) 12%, transparent)' : 'color-mix(in srgb, var(--muted) 12%, transparent)',
                        color: /high|very/i.test(prediction) ? 'var(--success)' : /low/i.test(prediction) ? 'var(--signal)' : 'var(--muted)',
                      }}
                    >
                      {prediction}
                    </span>
                  )}
                  <div className="flex items-center justify-between pt-1 mt-auto border-t border-zinc-100 dark:border-zinc-800">
                    {fare && onOpenFareBreakdown ? (
                      <button
                        type="button"
                        onClick={() => onOpenFareBreakdown(fare, cls, leg.train_no, leg.train_name)}
                        className="text-sm font-black text-zinc-900 dark:text-white underline decoration-dotted underline-offset-4"
                        title="See how this fare is made up"
                      >
                        ₹{fare}
                      </button>
                    ) : (
                      <span className="text-sm font-black text-zinc-900 dark:text-white">{fare ? `₹${fare}` : '--'}</span>
                    )}
                    <a
                      href={classLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-bold text-white px-2.5 py-1 rounded-full hover:opacity-90 transition"
                      style={{ backgroundColor: 'var(--accent)' }}
                    >
                      BOOK
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className={`itinerary-card bg-white dark:bg-zinc-900 border-2 rounded-xl p-4 sm:p-5 shadow-xs transition-all ${statusTheme.ring}`}>
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 sm:pb-4 border-b border-zinc-100 dark:border-zinc-800">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <span className="inline-flex items-center px-2.5 py-0.5 sm:py-1 rounded bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 font-mono text-xs font-bold tracking-tight">
              OPTION #{itinerary.rank}
            </span>

            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono uppercase border font-bold ${typeTheme.bg} ${typeTheme.text} ${typeTheme.border}`}>
              {typeTheme.icon}
              {itinerary.type === '1_TRANSFER' ? `1-Transfer • Via ${itinerary.hub}` : typeTheme.label}
            </span>

            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-mono font-bold ${statusTheme.badge}`}>
              {statusTheme.icon}
              {statusTheme.label}
            </span>

            {itinerary.confirmation_probability && itinerary.confirmation_probability < 100 && (
              <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono border border-zinc-800 dark:border-zinc-700 text-zinc-800 dark:text-zinc-300">
                {itinerary.confirmation_probability}% Probability
              </span>
            )}
          </div>
          <StationArrow
            from={itinerary.origin_name ? `${itinerary.origin_name} (${itinerary.origin})` : itinerary.origin}
            to={itinerary.destination_name ? `${itinerary.destination_name} (${itinerary.destination})` : itinerary.destination}
            size="md"
          />
        </div>

        {/* Total Duration & Fare */}
        <div className="flex items-center justify-between sm:justify-end gap-3 sm:gap-4 pt-1 sm:pt-0">
          <div>
            <span className="text-[10px] font-mono uppercase text-zinc-400 block">Total Travel</span>
            <span className="text-sm font-mono font-bold text-zinc-900 dark:text-white flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-zinc-400" />
              {itinerary.total_duration_str}
            </span>
          </div>

        </div>
      </div>

      {/* Lifehack Tip Alert Box */}
      {itinerary.lifehack_tip && (
        <div className={`my-3 p-3 rounded-lg border flex items-start gap-2.5 text-xs ${typeTheme.bg} ${typeTheme.border} text-zinc-800 dark:text-zinc-200`}>
          <Zap className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
          <span className="font-mono">{itinerary.lifehack_tip}</span>
        </div>
      )}

      {/* Journey Legs */}
      <div className="py-4 space-y-3">
        {renderLeg(leg1, 'Departure', 'Arrival')}

        {/* Transfer Callout */}
        {leg2 && !isSplit && (
          <div className="flex items-center justify-center py-1">
            <div className="flex flex-col items-center gap-1.5 px-5 py-3 rounded-xl bg-zinc-100 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 text-center">
              <div className="flex items-center gap-2">
                <ArrowRightLeft className="w-4 h-4 text-zinc-500" />
                <span className="font-mono font-bold text-sm text-zinc-900 dark:text-white">
                  Transfer at {itinerary.hub}
                </span>
              </div>
              <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                {itinerary.transfer_type}
              </span>
              <span
                className={`inline-flex items-center gap-1 mt-1 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold ${
                  itinerary.layover_risk.includes('Comfortable')
                    ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300'
                    : itinerary.layover_risk.includes('Tight')
                    ? 'bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300'
                    : 'bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300'
                }`}
              >
                <Clock className="w-3 h-3" />
                Layover: {itinerary.layover_str}
              </span>
              <p className="max-w-xs text-[11px] leading-snug text-zinc-500 dark:text-zinc-400">
                Connection buffer from the timetable: arrives {leg1.to} at {fmt(leg1.arr_time_only || leg1.arrival.split(' ').pop() || '')}, next train leaves {leg2!.from} at {fmt(leg2!.dep_time_only || leg2!.departure.split(' ').pop() || '')}. Late running can shorten it; the connection is not guaranteed.
              </p>
              {itinerary.inter_station_transfer && (
                <div className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400 pt-1 text-[11px]">
                  <Car className="w-3.5 h-3.5 text-zinc-500" />
                  <span>
                    Cross-city transit: {leg1.to} &rarr; {leg2!.from} (~{itinerary.hub_distance_km}km, ~{itinerary.recommended_cab_mins}m cab)
                  </span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Leg 2 */}
        {leg2 && renderLeg(leg2, isSplit ? 'Intermediate' : 'Departing hub', 'Final destination')}
      </div>

      {/* Footer: Class fares breakdown & CTAs */}
      <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {onOpenWatchdog && (
            <button
              type="button"
              onClick={() => onOpenWatchdog(leg1.train_no, leg1.train_name, leg1.from, leg1.to, itinerary.best_fare_class || '3A')}
              className="inline-flex items-center justify-center gap-1 p-2 sm:px-2.5 sm:py-1.5 rounded-lg text-xs font-medium border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700 transition"
              title="Alert me when berths become available"
            >
              <Bell className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
              <span className="hidden sm:inline">Watchdog</span>
            </button>
          )}

          {onOpenExportShare && (
            <button
              type="button"
              onClick={() => onOpenExportShare(itinerary)}
              className="inline-flex items-center justify-center gap-1 p-2 sm:px-2.5 sm:py-1.5 rounded-lg text-xs font-medium border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700 transition"
              title="Share itinerary via WhatsApp or Print"
            >
              <Share2 className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
              <span className="hidden sm:inline">Share</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center justify-center gap-1 p-2 sm:px-2.5 sm:py-1.5 rounded-lg text-xs font-medium border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700 transition"
            title="Copy itinerary details"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5 text-zinc-500" />}
            <span className="hidden sm:inline">{copied ? 'Copied' : 'Copy'}</span>
          </button>

          <a
            href={irctcBookingUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold text-white hover:opacity-90 transition shadow-xs whitespace-nowrap"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            <span>Book on IRCTC</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
};
