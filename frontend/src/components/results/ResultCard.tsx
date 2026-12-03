import React from 'react';
import { ExternalLink, MapPin, LayoutGrid, Bell, Share2, ChevronDown, AlertTriangle, Armchair, BadgeCheck, ArrowRightLeft, TrainFront, Clock, Ticket } from 'lucide-react';
import type { RouteItinerary, TrainLeg } from '../../types';
import { useTheme } from '../../context/ThemeContext';
import { formatDisplayTime } from '../../utils/time';
import {
  CLASS_NAMES,
  SEAT_KIND_WORD,
  classBookingLink,
  classifySeat,
  dayDiff,
  dayOffsetLabel,
  formatFullDate,
  hasConfirmedSeats,
  legArr,
  legDep,
  stationText,
  toIso,
} from './resultUtils';
import type { SeatKind } from './resultUtils';

export interface ResultCardHandlers {
  onOpenSchedule: (trainNo: string, trainName: string, boarding: string, alighting: string, view?: 'LIST' | 'MAP' | 'LIVE') => void;
  onOpenCoachLayout: (trainNo: string, trainName: string) => void;
  onOpenFareBreakdown: (fare: number, travelClass: string, trainNo: string, trainName: string) => void;
  onOpenWatchdog: (trainNo: string, trainName: string, fromStn: string, toStn: string, travelClass: string) => void;
  onOpenExportShare: (itinerary: RouteItinerary) => void;
}

interface ResultCardProps extends ResultCardHandlers {
  itinerary: RouteItinerary;
  searchedClass: string;
  quota: string;
  compared: boolean;
  compareDisabled: boolean;
  onToggleCompare: () => void;
  expanded: boolean;
  onToggleDetails: () => void;
}

const KIND_STYLE: Record<SeatKind, string> = {
  available: 'bg-[var(--rw-green-soft)] text-[var(--rw-green)] border-[var(--rw-green)] font-semibold',
  rac: 'bg-[var(--rw-amber-soft)] text-[var(--rw-amber)] border-[var(--rw-amber-border)]',
  waitlist: 'bg-[var(--rw-chip)] text-[var(--rw-text)] border-[var(--rw-border)]',
  closed: 'bg-[var(--rw-red-soft)] text-[var(--rw-red)] border-transparent',
  unknown: 'bg-[var(--rw-chip)] text-[var(--rw-muted)] border-[var(--rw-border)]',
};

const SeatChip: React.FC<{ cls: string; status: string; highlight?: boolean }> = ({ cls, status, highlight }) => {
  const kind = classifySeat(status);
  return (
    <span
      className={`inline-flex flex-wrap items-center gap-x-1 max-w-full min-h-7 py-0.5 px-2.5 rounded-full border text-[12px] break-words ${KIND_STYLE[kind]} ${
        highlight ? 'ring-2 ring-[var(--rw-primary)] ring-offset-1 ring-offset-[var(--rw-card)]' : ''
      }`}
      title={`${CLASS_NAMES[cls] || cls}: ${status || 'Not available'}${highlight ? ' (your selected class)' : ''}`}
    >
      {kind === 'available' && <Armchair className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
      <span className="font-semibold whitespace-nowrap">{cls}</span>
      <span aria-hidden="true">·</span>
      <span>{status || 'Not available'}</span>
      {highlight && <span className="sr-only">(your selected class)</span>}
    </span>
  );
};

/** Short rail track with a small train, used instead of a plain divider line under the card header. */
const TrackDivider: React.FC = () => (
  <div className="relative h-5 mx-4 sm:mx-6" aria-hidden="true">
    <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-[6px] rw-track" />
    <span className="absolute right-6 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-7 h-5 rounded-md bg-[var(--rw-card)] text-[var(--rw-primary)]">
      <TrainFront className="w-4 h-4" />
    </span>
  </div>
);

const Timeline: React.FC<{ duration: string; caption?: string; compact?: boolean }> = ({ duration, caption, compact }) => (
  <div className={`flex flex-col items-center justify-center ${compact ? 'min-w-[64px]' : 'min-w-[80px]'} flex-1 px-2 pt-1`}>
    <span className={`${compact ? 'text-[12px]' : 'text-[14px]'} whitespace-nowrap font-semibold text-[var(--rw-text)] mb-1.5`}>{duration || 'Not available'}</span>
    <div className="w-full flex items-center" aria-hidden="true">
      <span className="w-2.5 h-2.5 rounded-full bg-[var(--rw-primary)] shrink-0" />
      <span className="flex-1 h-[2px] bg-[var(--rw-line)]" />
      <span className="w-2.5 h-2.5 rounded-full bg-[var(--rw-primary)] shrink-0" />
    </div>
    {caption && <span className="text-[12px] text-[var(--rw-muted)] mt-1.5 text-center">{caption}</span>}
  </div>
);

const Eyebrow: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="block text-[11px] font-medium uppercase tracking-wide text-[var(--rw-muted)] mb-1">{children}</span>
);

export const ResultCard: React.FC<ResultCardProps> = ({
  itinerary: it,
  searchedClass,
  quota,
  compared,
  compareDisabled,
  onToggleCompare,
  expanded,
  onToggleDetails,
  onOpenSchedule,
  onOpenCoachLayout,
  onOpenFareBreakdown,
  onOpenWatchdog,
  onOpenExportShare,
}) => {
  const { use12Hour } = useTheme();
  const fmt = (t: string) => (t ? formatDisplayTime(t, use12Hour) : 'Not available');

  const leg1 = it.legs[0];
  const lastLeg = it.legs[it.legs.length - 1];
  if (!leg1 || !lastLeg) return null;

  const isTransfer = it.type === '1_TRANSFER';
  const isSplit = it.type === 'SAME_TRAIN_SPLIT';
  const isPointBeyond = it.type === 'POINT_BEYOND';
  const twoLeg = it.legs.length > 1;
  const leg2 = twoLeg ? it.legs[1] : null;
  const confirmed = hasConfirmedSeats(it);

  const todayIso = toIso(new Date());
  const isDeparted = (leg: TrainLeg) => {
    if (leg.dep_date !== todayIso) return false;
    const [h, m] = legDep(leg).split(':').map(Number);
    if (Number.isNaN(h) || Number.isNaN(m)) return false;
    const now = new Date();
    return now.getHours() * 60 + now.getMinutes() > h * 60 + m;
  };
  const anyDeparted = it.legs.some(isDeparted);

  const hasFare = it.best_fare > 0;
  const fareLabel = hasFare ? `₹${it.best_fare.toLocaleString('en-IN')}` : null;

  const label = isTransfer
    ? { text: '1 CHANGE', cls: 'bg-[var(--rw-amber-soft)] text-[var(--rw-amber)]' }
    : isSplit
    ? { text: 'SAME TRAIN · 2 TICKETS', cls: 'bg-[var(--rw-primary-soft)] text-[var(--rw-primary)]' }
    : { text: 'DIRECT', cls: 'bg-[var(--rw-green-soft)] text-[var(--rw-green)]' };

  const hubName = leg1.to_name ? `${leg1.to_name} (${leg1.to})` : it.hub;
  const title = isTransfer ? `Two-train journey via ${hubName}` : `${leg1.train_name} · ${leg1.train_no}`;

  let subtitle: string;
  if (isTransfer) {
    subtitle = 'Two separate trains · Check both legs before booking';
  } else if (isSplit) {
    subtitle = `One train, booked as two tickets split at ${stationText(it.split_station || leg1.to, leg1.to_name)} · You may need to change seats there`;
  } else if (isPointBeyond) {
    subtitle = `Direct train · Ticket booked from ${it.booking_origin || leg1.from}, boarding at ${it.boarding_station || it.origin}`;
  } else {
    subtitle = `Direct train${leg1.category?.label ? ` · ${leg1.category.label}` : ''} · No change`;
  }

  const classChips = (leg: TrainLeg) => {
    const entries = Object.entries(leg.seats || {});
    if (entries.length === 0) {
      return <span className="text-[13px] text-[var(--rw-muted)]">Availability not available</span>;
    }
    // Searched class first, then Available classes, so the best options are easy to spot.
    const rank = (cls: string, st: string) => (cls === searchedClass ? 0 : classifySeat(st) === 'available' ? 1 : 2);
    entries.sort(([a, sa], [b, sb]) => rank(a, sa) - rank(b, sb));
    const missingSearched = searchedClass !== 'ALL' && !(searchedClass in (leg.seats || {}));
    return (
      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap gap-1.5">
          {entries.map(([cls, status]) => (
            <SeatChip key={cls} cls={cls} status={status} highlight={cls === searchedClass} />
          ))}
        </div>
        {missingSearched && (
          <span className="text-[12px] text-[var(--rw-muted)]">
            {CLASS_NAMES[searchedClass] || searchedClass} ({searchedClass}) not returned for this train
          </span>
        )}
      </div>
    );
  };

  const stationBox = (code: string, name?: string | null) => (
    <span
      className="inline-flex flex-wrap items-baseline gap-x-1.5 max-w-full mt-1.5 py-1 px-2 rounded-lg border border-[var(--rw-station-border)] bg-[var(--rw-station)] text-[12px] leading-snug"
      title={stationText(code, name)}
    >
      <span className="font-bold text-[var(--rw-primary)] shrink-0">{code}</span>
      {name && <span className="text-[var(--rw-text)] break-words">{name}</span>}
    </span>
  );

  const timeBlock = ({
    time,
    date,
    code,
    name,
    offset,
    align = 'left',
    small,
  }: {
    time: string;
    date?: string;
    code: string;
    name?: string | null;
    offset?: string | null;
    align?: 'left' | 'right';
    small?: boolean;
  }) => (
    <div className={`min-w-0 flex flex-col ${align === 'right' ? 'items-end text-right' : 'items-start'}`}>
      <span className={`block font-semibold tabular-nums whitespace-nowrap text-[var(--rw-text)] leading-tight ${small ? 'text-[20px]' : 'text-[22px] sm:text-[26px]'}`}>
        {fmt(time)}
      </span>
      <span className="block text-[12px] text-[var(--rw-muted)]">
        {formatFullDate(date) || 'Date not available'}
        {offset && <span className="block font-medium text-[var(--rw-amber)]">{offset}</span>}
      </span>
      {stationBox(code, name)}
    </div>
  );

  const offsetFrom = (d?: string) => dayOffsetLabel(dayDiff(leg1.dep_date, d));

  const trainBox = (leg: TrainLeg, n?: number) => (
    <div className="flex items-start gap-2.5 rounded-xl border border-[var(--rw-train-border)] bg-[var(--rw-train)] px-3 py-2">
      <TrainFront className="w-4 h-4 mt-0.5 shrink-0 text-[var(--rw-primary)]" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {n && <span className="block text-[10px] font-bold uppercase tracking-wider text-[var(--rw-primary)]">Leg {n}</span>}
        <span className="block text-[15px] font-semibold text-[var(--rw-text)] break-words leading-snug">
          {leg.train_name} <span className="text-[var(--rw-muted)] font-medium whitespace-nowrap">· {leg.train_no}</span>
        </span>
        {leg.category?.label && <span className="block text-[11px] text-[var(--rw-muted)]">{leg.category.label}</span>}
      </div>
    </div>
  );

  /** One full-width leg: train name, departure / timeline / arrival, then every class chip. Nothing is cut off. */
  const legRow = (leg: TrainLeg, n?: number, caption?: string) => (
    <div className="min-w-0 space-y-3">
      {n !== undefined && trainBox(leg, n)}
      <div>
        <div className="flex items-end justify-between gap-1 mb-1">
          <Eyebrow>Departure</Eyebrow>
          <Eyebrow>Arrival</Eyebrow>
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:grid-cols-[minmax(0,1fr)_minmax(120px,1.2fr)_minmax(0,1fr)] items-start gap-1 sm:gap-3">
          {timeBlock({ time: legDep(leg), date: leg.dep_date, code: leg.from, name: leg.from_name, offset: offsetFrom(leg.dep_date) })}
          <Timeline duration={leg.duration || (!twoLeg ? it.total_duration_str : '')} caption={caption} compact />
          {timeBlock({ time: legArr(leg), date: leg.arr_date, code: leg.to, name: leg.to_name, offset: offsetFrom(leg.arr_date), align: 'right' })}
        </div>
      </div>
      <div>
        <Eyebrow>Class availability</Eyebrow>
        {classChips(leg)}
      </div>
    </div>
  );

  const stationChange = !!it.inter_station_transfer && !!leg2 && leg1.to !== leg2.from;

  const interchange = leg2 && (
    <div className="relative py-1" role="group" aria-label={isSplit ? 'Ticket split point' : 'Change of train'}>
      <div className="absolute inset-x-0 top-1/2 border-t-2 border-dashed border-[var(--rw-amber-border)]" aria-hidden="true" />
      <div className="relative mx-auto w-full max-w-[620px] rounded-2xl border border-[var(--rw-amber-border)] border-l-4 border-l-[var(--rw-amber)] bg-[var(--rw-amber-soft)] px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
        <div className="flex items-center gap-2.5 min-w-0 sm:flex-1">
          <span className="shrink-0 flex items-center justify-center w-8 h-8 rounded-full bg-[var(--rw-card)] text-[var(--rw-amber)] border border-[var(--rw-amber-border)]">
            <ArrowRightLeft className="w-4 h-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-[var(--rw-amber)]">{isSplit ? 'Ticket split here' : 'Change here'}</span>
            <span className="block text-[15px] font-semibold text-[var(--rw-text)] leading-snug break-words">
              {leg1.to_name || leg1.to} <span className="text-[12px] font-bold text-[var(--rw-primary)]">{leg1.to}</span>
            </span>
          </div>
        </div>
        <div className="sm:flex-1 flex flex-col sm:items-end gap-1 min-w-0">
          {!isSplit && it.layover_str && (
            <span className="self-start sm:self-end inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--rw-card)] text-[12px] font-semibold text-[var(--rw-text)]">
              <Clock className="w-3.5 h-3.5" aria-hidden="true" /> {it.layover_str} layover
            </span>
          )}
          {isSplit ? (
            <p className="text-[12px] text-[var(--rw-muted)] sm:text-right">Stay on the same train. Your seat or coach may change here.</p>
          ) : stationChange ? (
            <p className="text-[12px] text-[var(--rw-amber)] sm:text-right">
              <AlertTriangle className="inline w-3.5 h-3.5 -mt-0.5 mr-1" aria-hidden="true" />
              Station change: leave from {leg2!.from_name || leg2!.from} ({leg2!.from})
              {it.hub_distance_km ? `, about ${it.hub_distance_km} km away` : ''}
              {it.recommended_cab_mins ? `, roughly ${it.recommended_cab_mins} min by cab` : ''}
            </p>
          ) : (
            <p className="text-[12px] text-[var(--rw-muted)] sm:text-right">
              Same station, no station change{it.layover_risk ? `. ${it.layover_risk}` : ''}
            </p>
          )}
        </div>
      </div>
    </div>
  );

  // ---------- Details (inline expansion), styled like the card above ----------
  const legDetails = (leg: TrainLeg, n?: number) => {
    const entries = Object.entries(leg.seats || {});
    const fareOnly = Object.keys(leg.fares || {}).filter((c) => !(c in (leg.seats || {})));
    const rows: [string, string][] = [...entries, ...fareOnly.map((c) => [c, ''] as [string, string])];
    const departed = isDeparted(leg);
    return (
      <div className="rounded-[16px] border border-[var(--rw-border)] bg-[var(--rw-card)] p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 justify-between">
          <div className="sm:min-w-0 sm:flex-1">{trainBox(leg, n)}</div>
          <span className="text-[13px] text-[var(--rw-muted)] sm:text-right shrink-0">
            {stationText(leg.from, leg.from_name)} → {stationText(leg.to, leg.to_name)} · {leg.duration || 'Duration not available'}
          </span>
        </div>
        {departed && <p className="text-[13px] font-medium text-[var(--rw-red)]">This train has already departed today.</p>}

        {rows.length === 0 ? (
          <p className="text-[13px] text-[var(--rw-muted)]">Class availability not available for this train.</p>
        ) : (
          <div className="grid gap-2.5 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {rows.map(([cls, status]) => {
              const kind = classifySeat(status);
              const fare = leg.fares?.[cls];
              const avail = kind === 'available';
              return (
                <div
                  key={cls}
                  className={`rounded-xl border p-3 flex flex-col gap-2 ${
                    avail ? 'border-[var(--rw-green)] bg-[var(--rw-green-soft)]' : 'border-[var(--rw-border)] bg-[var(--rw-card)]'
                  } ${cls === searchedClass ? 'ring-2 ring-[var(--rw-primary)]' : ''}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-[var(--rw-text)] break-words">
                      {CLASS_NAMES[cls] || cls} ({cls})
                    </span>
                    {cls === searchedClass && <span className="text-[10px] font-bold uppercase text-[var(--rw-primary)] shrink-0">Your class</span>}
                  </div>
                  <span className={`self-start inline-flex items-center gap-1 max-w-full min-h-6 py-0.5 px-2 rounded-full border text-[12px] break-words ${KIND_STYLE[kind]}`}>
                    {avail && <Armchair className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                    {status ? `${SEAT_KIND_WORD[kind]} · ${status}` : 'Availability not available'}
                  </span>
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--rw-border)]">
                    {fare && fare > 0 ? (
                      <button
                        type="button"
                        onClick={() => onOpenFareBreakdown(fare, cls, leg.train_no, leg.train_name)}
                        className="text-[15px] font-semibold text-[var(--rw-text)] tabular-nums underline decoration-dotted underline-offset-2 hover:text-[var(--rw-primary)]"
                        title="See fare breakdown"
                      >
                        ₹{fare.toLocaleString('en-IN')}
                      </button>
                    ) : (
                      <span className="text-[12px] text-[var(--rw-muted)]">Fare not available</span>
                    )}
                    {leg.dep_date ? (
                      <a
                        href={classBookingLink(leg.train_no, leg.dep_date, leg.from, leg.to, cls, quota)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[12px] font-semibold text-[var(--rw-primary)] hover:underline whitespace-nowrap"
                      >
                        Open on IRCTC
                        <span className="sr-only"> for {leg.train_no} in {cls} (opens in a new tab)</span>
                      </a>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <button type="button" className="rw-btn-ghost" onClick={() => onOpenSchedule(leg.train_no, leg.train_name, leg.from, leg.to, 'LIVE')}>
            <span className="rw-live-dot" aria-hidden="true" /> Live running status
          </button>
          <button type="button" className="rw-btn-ghost" onClick={() => onOpenSchedule(leg.train_no, leg.train_name, leg.from, leg.to, 'LIST')}>
            <MapPin className="w-4 h-4" aria-hidden="true" /> Schedule and stops
          </button>
          <button type="button" className="rw-btn-ghost" onClick={() => onOpenCoachLayout(leg.train_no, leg.train_name)}>
            <LayoutGrid className="w-4 h-4" aria-hidden="true" /> Coach layout
          </button>
          <button
            type="button"
            className="rw-btn-ghost"
            onClick={() =>
              onOpenWatchdog(leg.train_no, leg.train_name, leg.from, leg.to, searchedClass !== 'ALL' ? searchedClass : it.best_fare_class || Object.keys(leg.seats || {})[0] || '3A')
            }
          >
            <Bell className="w-4 h-4" aria-hidden="true" /> Seat alert
          </button>
        </div>
      </div>
    );
  };

  const detailsId = `details-${it.id}`;
  const detailsButton = (
    <button
      type="button"
      onClick={onToggleDetails}
      aria-expanded={expanded}
      aria-controls={detailsId}
      className="rw-btn-secondary h-10 px-5 inline-flex items-center justify-center gap-1.5 rounded-xl text-[14px] font-semibold"
    >
      {expanded ? 'Hide details' : 'Details'}
      <ChevronDown className={`w-4 h-4 transition-transform ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
    </button>
  );

  return (
    <article
      className={`relative itinerary-card rounded-[18px] border bg-[var(--rw-card)] shadow-[0_1px_2px_rgba(27,41,66,0.04)] ${
        compared ? 'border-[var(--rw-primary)]' : confirmed ? 'border-[var(--rw-green-border)] rw-card-confirmed' : 'border-[var(--rw-border)]'
      }`}
      aria-label={`${label.text.toLowerCase()} option: ${title}${confirmed ? ', confirmed seats available' : ''}`}
    >
      {/* Card header */}
      <div className="flex items-start gap-3 sm:gap-4 px-4 sm:px-6 pt-4 sm:pt-5 pb-2">
        <div className="shrink-0 mt-0.5 flex flex-col gap-1.5 items-start">
          <span className={`inline-flex items-center h-6 px-3 rounded-full text-[11px] font-bold tracking-wide ${label.cls}`}>{label.text}</span>
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-[17px] sm:text-[18px] font-semibold text-[var(--rw-text)] leading-snug">
            {title}
            {anyDeparted && <span className="ml-2 align-middle text-[11px] font-semibold uppercase text-[var(--rw-red)]">Departed</span>}
          </h3>
          <p className="text-[13px] text-[var(--rw-muted)] mt-0.5">{subtitle}</p>
          {confirmed && (
            <span className="rw-confirmed-badge inline-flex items-center gap-1.5 mt-2 h-7 pl-1 pr-3 rounded-full text-[11px] font-bold tracking-wide">
              <span className="flex items-center justify-center w-5 h-5 rounded-full bg-white/95 text-[var(--rw-green)]">
                <BadgeCheck className="w-4 h-4" aria-hidden="true" />
              </span>
              CONFIRMED SEATS AVAILABLE
            </span>
          )}
        </div>
        <label
          className={`shrink-0 flex items-center gap-2 text-[13px] text-[var(--rw-muted)] select-none ${
            compareDisabled && !compared ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
          }`}
          title={compareDisabled && !compared ? 'You can compare up to 4 options' : 'Add to comparison'}
        >
          <input
            type="checkbox"
            checked={compared}
            disabled={compareDisabled && !compared}
            onChange={onToggleCompare}
            className="w-4 h-4 rounded border-[var(--rw-border)] accent-[var(--rw-primary)]"
          />
          <span className="hidden sm:inline">Compare</span>
          <span className="sr-only sm:hidden">Compare</span>
        </label>
      </div>

      <TrackDivider />

      {/* Main journey: each leg gets the full card width, so names and chips never get cut off */}
      <div className="px-4 sm:px-6 pt-4 sm:pt-5 pb-3 space-y-4">
        {legRow(leg1, twoLeg ? 1 : undefined, twoLeg ? undefined : isPointBeyond ? 'Book from earlier station' : 'No change')}
        {interchange}
        {leg2 && legRow(leg2, 2)}
      </div>

      {/* Footer: totals and the Details button */}
      <div className="mx-4 sm:mx-6 py-3.5 border-t border-[var(--rw-border)] flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex items-center gap-2 min-w-0">
          <Clock className="w-4 h-4 shrink-0 text-[var(--rw-muted)]" aria-hidden="true" />
          <div>
            <span className="block text-[11px] uppercase tracking-wide text-[var(--rw-muted)]">Total journey</span>
            <span className="block text-[15px] font-semibold text-[var(--rw-text)]">
              {it.total_duration_str || leg1.duration || 'Not available'}
              {lastLeg.arr_date && dayDiff(leg1.dep_date, lastLeg.arr_date) > 0 && (
                <span className="ml-1.5 text-[12px] font-normal text-[var(--rw-muted)]">arrives {formatFullDate(lastLeg.arr_date)}</span>
              )}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Ticket className="w-4 h-4 shrink-0 text-[var(--rw-muted)]" aria-hidden="true" />
          <div>
            <span className="block text-[11px] uppercase tracking-wide text-[var(--rw-muted)]">Tickets</span>
            <span className={`block text-[15px] font-semibold ${twoLeg ? 'text-[var(--rw-amber)]' : 'text-[var(--rw-text)]'}`}>{twoLeg ? '2 tickets needed' : '1 ticket'}</span>
          </div>
        </div>
        <div>
          <span className="block text-[11px] uppercase tracking-wide text-[var(--rw-muted)]">{hasFare ? 'Fare from' : 'Fare'}</span>
          {fareLabel ? (
            <span className="block text-[18px] font-semibold text-[var(--rw-text)] tabular-nums leading-tight">
              {fareLabel}
              {it.best_fare_class && <span className="ml-1 text-[12px] font-normal text-[var(--rw-muted)]">{it.best_fare_class}</span>}
            </span>
          ) : (
            <span className="block text-[14px] text-[var(--rw-muted)]">Not available</span>
          )}
        </div>
        <div className="ml-auto shrink-0">{detailsButton}</div>
      </div>

      {/* Inline details */}
      {expanded && (
        <div id={detailsId} className="border-t border-[var(--rw-border)] bg-[var(--rw-bg)] rounded-b-[18px] px-4 sm:px-6 py-4 sm:py-5 space-y-3">
          {isTransfer && (
            <div className="rounded-xl border border-[var(--rw-amber-border)] bg-[var(--rw-amber-soft)] p-3.5 text-[13px] text-[var(--rw-text)] flex gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[var(--rw-amber)]" aria-hidden="true" />
              <p>
                These are two separate trains and need two separate tickets. The connection is not guaranteed: if the first train runs late, Indian
                Railways does not hold the second train. Check the layover and live running status before you book.
              </p>
            </div>
          )}
          {isSplit && (
            <div className="rounded-xl border border-[var(--rw-border)] bg-[var(--rw-card)] p-3.5 text-[13px] text-[var(--rw-text)]">
              Book two tickets on train {leg1.train_no}: {stationText(leg1.from, leg1.from_name)} to {stationText(leg1.to, leg1.to_name)}, then{' '}
              {stationText(lastLeg.from, lastLeg.from_name)} to {stationText(lastLeg.to, lastLeg.to_name)}. You stay on the same train, but your seat or coach
              may be different on each ticket. Check availability on IRCTC before booking.
            </div>
          )}
          {isPointBeyond && (
            <div className="rounded-xl border border-[var(--rw-border)] bg-[var(--rw-card)] p-3.5 text-[13px] text-[var(--rw-text)]">
              This ticket is booked from {it.booking_origin || leg1.from}. On IRCTC, set your boarding station to {it.boarding_station || it.origin}. Check the
              current availability on IRCTC before booking.
            </div>
          )}

          {it.legs.map((leg, i) => (
            <React.Fragment key={`${leg.train_no}-${i}`}>
              {legDetails(leg, twoLeg ? i + 1 : undefined)}
              {i === 0 && twoLeg && interchange}
            </React.Fragment>
          ))}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <p className="text-[12px] text-[var(--rw-muted)]">Availability shown is not a booking. Confirm seats and fares on IRCTC.</p>
            <div className="flex gap-2">
              <button type="button" className="rw-btn-ghost" onClick={() => onOpenExportShare(it)}>
                <Share2 className="w-4 h-4" aria-hidden="true" /> Share
              </button>
              {it.irctc_link && (
                <a href={it.irctc_link} target="_blank" rel="noopener noreferrer" className="rw-btn-primary">
                  Continue on IRCTC <ExternalLink className="w-4 h-4" aria-hidden="true" />
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </article>
  );
};
