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
import { formatDisplayTime, localIsoDate } from '../utils/time';
import { classifySeat } from './results/resultUtils';
import { LowestFareBadge, LowestFareRing } from './results/LowestFare';
import { StationArrow } from './StationArrow';

interface ItineraryCardProps {
  itinerary: RouteItinerary;
  /** The cheapest confirmed option: shown with a moving highlight. */
  lowest?: boolean;
  fromName?: string;
  toName?: string;
  doj?: string;
  onOpenSchedule?: (trainNo: string, trainName: string, boarding: string, alighting: string, view?: 'LIST' | 'MAP' | 'LIVE') => void;
  onOpenCoachLayout?: (trainNo: string, trainName: string) => void;
  onOpenFareBreakdown?: (fare: number, travelClass: string, trainNo: string, trainName: string) => void;
  onOpenWatchdog?: (trainNo: string, trainName: string, fromStn: string, toStn: string, travelClass: string, legDate?: string) => void;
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
  return localIsoDate();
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

export const ItineraryCard: React.FC<ItineraryCardProps> = ({
  itinerary,
  lowest = false,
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

  // On a confirmed card, the price of a class with a confirmed seat, not of a waitlisted one.
  const cheapestFare = (leg: typeof leg1): number | null => {
    const vals = Object.entries(leg.fares || {})
      .filter(([cls, v]) => v > 0 && (confidence !== 'CONFIRMED' || classifySeat(leg.seats?.[cls]) === 'available'))
      .map(([, v]) => v);
    return vals.length ? Math.min(...vals) : null;
  };

  const leg1Fare = cheapestFare(leg1);
  const leg2Fare = leg2 ? cheapestFare(leg2) : null;

  const isDeparted = (dep_time_only?: string, date: string = doj): boolean => {
    if (!dep_time_only || date !== isoToday()) return false;
    const now = new Date();
    const [h, m] = dep_time_only.split(':').map(Number);
    if (Number.isNaN(h) || Number.isNaN(m)) return false;
    const depMinutes = h * 60 + m;
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    return nowMinutes > depMinutes;
  };

  const handleCopy = () => {
    const routeTitle = fromName && toName ? `${fromName} → ${toName} (${doj})` : `${itinerary.origin} → ${itinerary.destination}`;
    const text = `Safarnama — Route Option #${itinerary.rank} [${routeTitle}]:
Leg 1: ${leg1.train_no} ${leg1.train_name} (${leg1.from} ${leg1.departure} → ${leg1.to} ${leg1.arrival})
${leg2 ? `Transfer: ${itinerary.layover_str} layover at ${itinerary.hub} (${itinerary.transfer_type})${itinerary.inter_station_transfer ? ` [Inter-station: ${leg1.to} -> ${leg2.from}, ~${itinerary.hub_distance_km}km, ~${itinerary.recommended_cab_mins}m cab]` : ''}\nLeg 2: ${leg2.train_no} ${leg2.train_name} (${leg2.from} ${leg2.departure} → ${leg2.to} ${leg2.arrival})\n` : ''}Total Travel: ${itinerary.total_duration_str} | Combined Fare: ₹${itinerary.best_fare} (${itinerary.best_fare_class})
Status: ${itinerary.booking_confidence}${itinerary.confirmation_probability ? ` (${itinerary.confirmation_probability}% probability)` : ''}`;

    navigator.clipboard.writeText(text);
    setCopied(true);
    showToast(`Copied Option #${itinerary.rank} details to clipboard`, 'success');
    setTimeout(() => setCopied(false), 2200);
  };

  const irctcBookingUrl = itinerary.irctc_link || `https://www.irctc.co.in/nget/train-search`;

  const itineraryLink = (trainNo: string, from: string, to: string, cls: string, date: string = doj): string => {
    const parts = date.split('-');
    const dmy = parts.length === 3 && parts[0].length === 4 ? `${parts[2]}${parts[1]}${parts[0]}` : date.replace(/-/g, '');
    return `https://www.irctc.co.in/nget/booking?trainNo=${trainNo}&date=${dmy}&from=${from}&to=${to}&class=${cls}&quota=GN`;
  };

  const renderLeg = (leg: typeof leg1, fare: number | null, labelFrom: string, labelTo: string) => {
    const departed = isDeparted(leg.dep_time_only, leg.dep_date);
    return (
      <div className={`p-3.5 rounded-lg border ${statusTheme.headerBg} border-zinc-200/80 dark:border-zinc-800/80`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2 pb-2 border-b border-zinc-200/50 dark:border-zinc-800/50">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono font-bold text-xs px-2 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200">
              {leg.train_no}
            </span>
            <span className="text-sm font-semibold text-zinc-900 dark:text-white">
              {leg.train_name}
            </span>

            {leg.category && (
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 font-bold">
                {leg.category.badge}
              </span>
            )}

            {departed && (
              <span className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-800 dark:bg-zinc-700 text-white font-bold">
                <TimerOff className="w-3 h-3" />
                DEPARTED
              </span>
            )}

            {onOpenSchedule && (
              <button
                type="button"
                onClick={() => onOpenSchedule(leg.train_no, leg.train_name, leg.from, leg.to, 'LIST')}
                className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold hover:underline underline-offset-2 transition"
                style={{ color: 'var(--accent)' }}
              >
                <MapPin className="w-3 h-3" />
                Train Schedule
              </button>
            )}

            {onOpenSchedule && (
              <button
                type="button"
                onClick={() => onOpenSchedule(leg.train_no, leg.train_name, leg.from, leg.to, 'LIVE')}
                className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold hover:underline underline-offset-2 transition"
                style={{ color: 'var(--accent)' }}
              >
                <Radio className="w-3 h-3" />
                Track this Train
                <span className="text-[8px] font-black bg-[var(--rw-primary)] text-white px-1 py-0.5 rounded-sm leading-none">NEW</span>
              </button>
            )}

            {onOpenCoachLayout && (
              <button
                type="button"
                onClick={() => onOpenCoachLayout(leg.train_no, leg.train_name)}
                className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white underline underline-offset-2 transition"
              >
                <LayoutGrid className="w-3 h-3" />
                Seats
              </button>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="text-xs font-mono text-zinc-500 dark:text-zinc-400">
              Duration: <strong className="text-zinc-800 dark:text-zinc-200">{leg.duration}</strong>
            </span>
            {fare !== null && (
              <span className="text-xs font-mono font-bold" style={{ color: 'var(--accent)' }}>
                From ₹{fare}
              </span>
            )}
          </div>
        </div>

        {/* Departure -> Arrival Timeline */}
        <div className="flex items-stretch gap-3 mb-3">
          <div className="text-left">
            <span className="text-lg font-black text-zinc-900 dark:text-white block leading-tight">
              {fmt(leg.dep_time_only || leg.departure.split(' ').pop() || '')}
            </span>
            {leg.day_of_journey && (
              <span className="text-[11px] font-mono font-bold text-zinc-500 dark:text-zinc-400 block">{leg.day_of_journey}</span>
            )}
            <span className="text-[10px] font-mono uppercase text-zinc-400">{labelFrom}</span>
            <span className="font-mono font-bold text-zinc-700 dark:text-zinc-300 text-xs block">{leg.from}</span>
          </div>

          <div className="flex-1 flex flex-col items-center justify-center min-w-[70px] px-1">
            <span className="text-[10px] font-mono font-bold text-zinc-500 dark:text-zinc-400 mb-1">{leg.duration}</span>
            <div className="w-full flex items-center">
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: 'var(--accent)' }} />
              <span className="flex-1 h-0.5" style={{ backgroundColor: 'var(--accent)', opacity: 0.6 }} />
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: 'var(--accent)' }} />
            </div>
          </div>

          <div className="text-right">
            <span className="text-lg font-black text-zinc-900 dark:text-white block leading-tight">
              {fmt(leg.arr_time_only || leg.arrival.split(' ').pop() || '')}
            </span>
            {leg.day_of_journey && (
              <span className="text-[11px] font-mono font-bold text-zinc-500 dark:text-zinc-400 block">&nbsp;</span>
            )}
            <span className="text-[10px] font-mono uppercase text-zinc-400">{labelTo}</span>
            <span className="font-mono font-bold text-zinc-700 dark:text-zinc-300 text-xs block">{leg.to}</span>
          </div>
        </div>

        {/* Available Classes — IRCTC-style class cards */}
        <div>
          <span className="text-[10px] font-mono uppercase text-zinc-400 block mb-1.5">Available Classes</span>
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
            {Object.entries(leg.seats).map(([cls, status]) => {
              const isAvail = status.includes('AVAILABLE') && !/\bWL\b|REGRET|NOT AVAILABLE/.test(status);
              const isRacSeat = status.includes('RAC');
              const fare = leg.fares?.[cls];
              const classLink = itineraryLink(leg.train_no, leg.from, leg.to, cls, leg.dep_date);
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
                  <div className="flex items-center justify-between pt-1 mt-auto border-t border-zinc-100 dark:border-zinc-800">
                    <span className="text-sm font-black text-zinc-900 dark:text-white">
                      {fare ? `₹${fare}` : '--'}
                    </span>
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
    <LowestFareRing on={lowest}>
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
            {lowest && <LowestFareBadge />}

            {itinerary.confirmation_probability && itinerary.confirmation_probability < 100 && (
              <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono border border-zinc-800 dark:border-zinc-700 text-zinc-800 dark:text-zinc-300">
                {itinerary.confirmation_probability}% Probability
              </span>
            )}
          </div>
          <StationArrow from={itinerary.origin} to={itinerary.destination} size="md" />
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

          <div
            className="pl-3 sm:pl-4 text-right rounded-lg px-3 py-1.5"
            style={{ backgroundColor: 'color-mix(in srgb, var(--accent) 12%, transparent)' }}
          >
            <span className="text-[10px] font-mono uppercase text-zinc-500 dark:text-zinc-400 block">
              Total Fare (This Combo)
            </span>
            <span className="text-lg font-mono font-black" style={{ color: 'var(--accent)' }}>
              {itinerary.best_fare > 0 ? `₹${itinerary.best_fare}` : '--'}
            </span>
          </div>
        </div>
      </div>

      {/* Accurate Fare Breakdown: Leg 1 + Leg 2 = Total */}
      {leg2 && leg1Fare !== null && leg2Fare !== null && (
        <div className="flex items-center justify-center gap-2 text-xs font-mono text-zinc-500 dark:text-zinc-400 pt-2">
          <span>Leg 1: <strong className="text-zinc-800 dark:text-zinc-200">₹{leg1Fare}</strong></span>
          <span>+</span>
          <span>Leg 2: <strong className="text-zinc-800 dark:text-zinc-200">₹{leg2Fare}</strong></span>
          <span>=</span>
          <span>
            Total:{' '}
            <strong className="font-bold" style={{ color: 'var(--accent)' }}>
              ₹{leg1Fare + leg2Fare}
            </strong>
          </span>
        </div>
      )}

      {/* Lifehack Tip Alert Box */}
      {itinerary.lifehack_tip && (
        <div className={`my-3 p-3 rounded-lg border flex items-start gap-2.5 text-xs ${typeTheme.bg} ${typeTheme.border} text-zinc-800 dark:text-zinc-200`}>
          <Zap className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
          <span className="font-mono">{itinerary.lifehack_tip}</span>
        </div>
      )}

      {/* Journey Legs */}
      <div className="py-4 space-y-3">
        {renderLeg(leg1, leg1Fare, 'Departure', 'Arrival')}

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
        {leg2 && renderLeg(leg2, leg2Fare, isSplit ? 'Intermediate' : 'Departing Hub', 'Final Destination')}
      </div>

      {/* Footer: Class fares breakdown & CTAs */}
      <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 sm:pb-0">
          <span className="text-[10px] font-mono uppercase text-zinc-400 mr-1 font-bold shrink-0">
            Fares:
          </span>
          {itinerary.fares_by_class && Object.keys(itinerary.fares_by_class).length > 0 ? (
            Object.entries(itinerary.fares_by_class).map(([cls, fare]) => (
              <button
                key={cls}
                type="button"
                onClick={() => onOpenFareBreakdown && onOpenFareBreakdown(fare, cls, leg1.train_no, leg1.train_name)}
                className="shrink-0 inline-flex items-center px-2 py-0.5 rounded text-[11px] font-mono bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-700 hover:border-zinc-400 dark:hover:border-zinc-500 transition cursor-pointer"
                title="Click to view tariff breakdown"
              >
                {cls}: ₹{fare}
              </button>
            ))
          ) : (
            <span className="text-xs font-mono text-zinc-400 shrink-0">Calculated upon booking</span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {onOpenWatchdog && (
            <button
              type="button"
              onClick={() => onOpenWatchdog(leg1.train_no, leg1.train_name, leg1.from, leg1.to, itinerary.best_fare_class?.split(' + ')[0] || '3A', leg1.dep_date)}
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
    </LowestFareRing>
  );
};
