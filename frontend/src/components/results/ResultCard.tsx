import React from 'react';
import { ExternalLink, MapPin, LayoutGrid, Bell, Share2, ChevronDown, AlertTriangle, Check, ArrowRightLeft, TrainFront, CalendarPlus } from 'lucide-react';
import type { RouteItinerary, TrainLeg } from '../../types';
import { useTheme } from '../../context/ThemeContext';
import { formatDisplayTime } from '../../utils/time';
import {
  CLASS_NAMES,
  prettyStation,
  shortDate,
  shortSeatStatus,
  SEAT_KIND_WORD,
  classBookingLink,
  classifySeat,
  dayDiff,
  dayOffsetLabel,
  hasConfirmedSeats,
  legArr,
  legDep,
  stationText,
  toIso,
  shortChance,
} from './resultUtils';
import type { SeatKind } from './resultUtils';
import { LowestFareBadge, LowestFareRing } from './LowestFare';
import { AiFoundBadge } from './AiPicks';
import { haptic } from '../../utils/haptics';
import { downloadIcs } from '../../utils/appExtras';

export interface ResultCardHandlers {
  onOpenSchedule: (trainNo: string, trainName: string, boarding: string, alighting: string, view?: 'LIST' | 'MAP' | 'LIVE') => void;
  onOpenCoachLayout: (trainNo: string, trainName: string) => void;
  onOpenFareBreakdown: (fare: number, travelClass: string, trainNo: string, trainName: string) => void;
  onOpenWatchdog: (trainNo: string, trainName: string, fromStn: string, toStn: string, travelClass: string, legDate?: string) => void;
  onOpenExportShare: (itinerary: RouteItinerary) => void;
}

interface ResultCardProps extends ResultCardHandlers {
  itinerary: RouteItinerary;
  searchedClass: string;
  quota: string;
  compared: boolean;
  compareDisabled: boolean;
  /** The cheapest confirmed journey of the search: shown with a moving highlight. */
  lowest?: boolean;
  onToggleCompare: () => void;
  expanded: boolean;
  onToggleDetails: () => void;
}

const TILE_STATUS: Record<SeatKind, string> = {
  available: 'text-[var(--rw-green)]',
  rac: 'text-[var(--rw-amber)]',
  waitlist: 'text-[#c2410c]',
  closed: 'text-[var(--rw-red)]',
  unknown: 'text-[var(--rw-muted)]',
};

const TILE_BOX: Record<SeatKind, string> = {
  available: 'border-[var(--rw-green-border)] bg-[var(--rw-green-soft)]',
  rac: 'border-[var(--rw-amber-border)] bg-[var(--rw-amber-soft)]',
  waitlist: 'border-[var(--rw-border)] bg-[var(--rw-card)]',
  closed: 'border-[var(--rw-border)] bg-[var(--rw-bg)]',
  unknown: 'border-[var(--rw-border)] bg-[var(--rw-card)]',
};

const Timeline: React.FC<{ duration: string; caption?: string; compact?: boolean }> = ({ duration, caption, compact }) => (
  <div className={`flex flex-col items-center justify-center ${compact ? 'min-w-[64px]' : 'min-w-[80px]'} flex-1 px-2 pt-1`}>
    <span className={`${compact ? 'text-[12px]' : 'text-[14px]'} whitespace-nowrap font-semibold text-[var(--rw-text)] mb-1.5`}>{duration || 'Not available'}</span>
    <div className="w-full flex items-center" aria-hidden="true">
      <span className="w-2.5 h-2.5 rounded-full bg-[var(--rw-primary)] shrink-0" />
      <span className="m-line-draw flex-1 h-[2px] bg-[var(--rw-line)]" />
      <span className="m-dot-end w-2.5 h-2.5 rounded-full bg-[var(--rw-primary)] shrink-0" />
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
  lowest = false,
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

  const hubName = leg1.to_name ? `${prettyStation(leg1.to_name)} (${leg1.to})` : it.hub;
  const title = isTransfer ? `2 trains via ${hubName}` : `${leg1.train_name} · ${leg1.train_no}`;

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
      return <span className="text-[13px] text-[var(--rw-muted)]">Seat availability not available</span>;
    }
    // Searched class first, then Available classes, so the best options are easy to spot.
    const rank = (cls: string, st: string) => (cls === searchedClass ? 0 : classifySeat(st) === 'available' ? 1 : 2);
    entries.sort(([a, sa], [b, sb]) => rank(a, sa) - rank(b, sb));
    const missingSearched = searchedClass !== 'ALL' && !(searchedClass in (leg.seats || {}));
    return (
      <div className="flex flex-col gap-1.5">
        <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-1 px-1 py-1 sm:grid sm:grid-cols-[repeat(auto-fill,minmax(128px,1fr))] sm:overflow-visible">
          {entries.map(([cls, status]) => {
            const kind = classifySeat(status);
            const fare = leg.fares?.[cls];
            const mine = cls === searchedClass;
            const chance = kind === 'waitlist' ? shortChance(leg.chances?.[cls]) : null;
            const body = (
              <>
                <span className="flex items-baseline justify-between gap-2">
                  <span className="text-[15px] font-bold text-[var(--rw-text)]">{cls}</span>
                  {fare && fare > 0 ? <span className="text-[13px] font-semibold text-[var(--rw-text)] tabular-nums">₹{fare.toLocaleString('en-IN')}</span> : null}
                </span>
                <span className={`flex items-center gap-1 mt-1 text-[13px] font-bold uppercase tabular-nums ${TILE_STATUS[kind]}`}>
                  {kind === 'available' && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                  {shortSeatStatus(status)}
                </span>
                {chance ? (
                  <span className="block mt-0.5 text-[11px] font-semibold text-[var(--rw-text)] truncate">{chance}</span>
                ) : (
                  <span className="block mt-0.5 text-[11px] text-[var(--rw-muted)] truncate">{mine ? 'Your class' : CLASS_NAMES[cls] || SEAT_KIND_WORD[kind]}</span>
                )}
              </>
            );
            const cls_ = `relative shrink-0 w-[128px] sm:w-auto rounded-xl border px-3 py-2 text-left transition ${TILE_BOX[kind]} ${
              mine ? 'ring-2 ring-[var(--rw-primary)]' : ''
            }`;
            const title = `${CLASS_NAMES[cls] || cls}: ${status || 'Not available'}${chance ? `, ${chance} to confirm (ConfirmTkt estimate)` : ''}`;
            return leg.dep_date ? (
              <a
                key={cls}
                href={classBookingLink(leg.train_no, leg.dep_date, leg.from, leg.to, cls, quota)}
                target="_blank"
                rel="noopener noreferrer"
                title={`${title}. Open on IRCTC`}
                className={`${cls_} hover:border-[var(--rw-primary)] hover:shadow-[0_4px_14px_rgba(20,30,60,0.10)]`}
              >
                {body}
                <span className="sr-only"> (opens IRCTC in a new tab)</span>
              </a>
            ) : (
              <div key={cls} title={title} className={cls_}>
                {body}
              </div>
            );
          })}
        </div>
        {missingSearched && (
          <span className="text-[12px] text-[var(--rw-muted)]">
            {CLASS_NAMES[searchedClass] || searchedClass} ({searchedClass}) not returned for this train
          </span>
        )}
      </div>
    );
  };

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
      <span className={`block font-bold tabular-nums whitespace-nowrap text-[var(--rw-text)] leading-tight ${small ? 'text-[20px] sm:text-[22px]' : 'text-[22px] sm:text-[26px]'}`}>
        {fmt(time)}
      </span>
      <span className="block mt-0.5 text-[13px] leading-snug text-[var(--rw-text)] line-clamp-2" title={stationText(code, name)}>
        <span className="font-bold text-[var(--rw-primary)]">{code}</span>
        {name && <span> · {prettyStation(name)}</span>}
      </span>
      <span className="block text-[12px] text-[var(--rw-muted)]">
        {shortDate(date) || 'Date not available'}
        {offset && <span className="ml-1 font-semibold whitespace-nowrap text-[var(--rw-amber)]">{offset}</span>}
      </span>
    </div>
  );

  const offsetFrom = (d?: string) => dayOffsetLabel(dayDiff(leg1.dep_date, d));

  const trainBox = (leg: TrainLeg, n?: number) => (
    <div className="flex items-start gap-2.5 min-w-0">
      <span className="shrink-0 mt-0.5 w-8 h-8 rounded-lg bg-[var(--rw-primary-soft)] text-[var(--rw-primary)] flex items-center justify-center" aria-hidden="true">
        <TrainFront className="w-4 h-4" />
      </span>
      <div className="min-w-0">
        <span className="block text-[15px] sm:text-[16px] font-bold text-[var(--rw-text)] leading-snug break-words">
          {n && <span className="mr-1.5 align-middle inline-flex items-center h-5 px-1.5 rounded-md bg-[var(--rw-primary)] text-white text-[10px] font-bold uppercase tracking-wide">Leg {n}</span>}
          {leg.train_name} <span className="text-[var(--rw-muted)] font-medium">#{leg.train_no}</span>
        </span>
        {leg.category?.label && <span className="block text-[12px] text-[var(--rw-muted)]">{leg.category.label}</span>}
      </div>
    </div>
  );

  const legSummary = (leg: TrainLeg, n?: number, caption?: string) => (
    <div className="min-w-0 space-y-3">
      {trainBox(leg, n)}
      <div className="grid grid-cols-[minmax(0,auto)_minmax(90px,1fr)_minmax(0,auto)] items-start gap-3 sm:max-w-[640px]">
        {timeBlock({ time: legDep(leg), date: leg.dep_date, code: leg.from, name: leg.from_name, offset: offsetFrom(leg.dep_date), small: !!n })}
        <Timeline duration={leg.duration || (!n ? it.total_duration_str : '')} caption={caption} compact={!!n} />
        {timeBlock({ time: legArr(leg), date: leg.arr_date, code: leg.to, name: leg.to_name, offset: offsetFrom(leg.arr_date), align: 'right', small: !!n })}
      </div>
      {classChips(leg)}
    </div>
  );

  // Times from the railway data are Indian Standard Time.
  const istDate = (date?: string, time?: string) => {
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{1,2}:\d{2}$/.test(time || '')) return null;
    const d = new Date(`${date}T${time!.padStart(5, '0')}:00+05:30`);
    return Number.isNaN(d.getTime()) ? null : d;
  };
  const calStart = istDate(leg1.dep_date, legDep(leg1));
  const calEnd = istDate(lastLeg.arr_date, legArr(lastLeg));
  const addToCalendar = () => {
    if (!calStart || !calEnd) return;
    haptic('success');
    const trains = it.legs.map((l) => `${l.train_name} #${l.train_no}: ${stationText(l.from, l.from_name)} ${legDep(l)} → ${stationText(l.to, l.to_name)} ${legArr(l)}`).join('\n');
    downloadIcs({
      title: `Train ${leg1.from} → ${lastLeg.to}${twoLeg ? ' (1 change)' : ''}`,
      start: calStart,
      end: calEnd,
      location: stationText(leg1.from, leg1.from_name),
      details: `${trains}\n\nCheck availability and book on IRCTC. Planned with Safarnama.`,
      fileName: `train-${leg1.from}-${lastLeg.to}-${leg1.dep_date}.ics`,
    });
  };

  const stationChange = !!it.inter_station_transfer && !!leg2 && leg1.to !== leg2.from;

  const interchange = leg2 && (
    <div className="flex items-start gap-3 rounded-xl border border-dashed border-[var(--rw-amber-border)] bg-[var(--rw-amber-soft)] px-3.5 py-2.5">
      <span className="shrink-0 mt-0.5 w-7 h-7 rounded-full bg-[var(--rw-card)] text-[var(--rw-amber)] border border-[var(--rw-amber-border)] flex items-center justify-center" aria-hidden="true">
        <ArrowRightLeft className="w-3.5 h-3.5" />
      </span>
      <div className="min-w-0 text-[13px] leading-snug">
        <p className="text-[var(--rw-text)]">
          <strong>
            {isSplit ? 'Ticket split at' : 'Change at'} {prettyStation(leg1.to_name) || leg1.to} ({leg1.to})
          </strong>
          {!isSplit && it.layover_str && <span className="text-[var(--rw-text)]"> · {it.layover_str} wait</span>}
        </p>
        {isSplit ? (
          <p className="text-[var(--rw-muted)]">Stay on the same train. Your seat or coach may change here.</p>
        ) : stationChange ? (
          <p className="text-[var(--rw-amber)]">
            <AlertTriangle className="inline w-3.5 h-3.5 -mt-0.5 mr-1" aria-hidden="true" />
            Station change: leave from {prettyStation(leg2!.from_name) || leg2!.from} ({leg2!.from})
            {it.hub_distance_km ? `, about ${it.hub_distance_km} km away` : ''}
            {it.recommended_cab_mins ? `, roughly ${it.recommended_cab_mins} min by cab` : ''}
          </p>
        ) : (
          <p className="text-[var(--rw-muted)]">
            Same station, no station change{it.layover_risk ? ` · ${it.layover_risk}` : ''}
          </p>
        )}
      </div>
    </div>
  );

  // ---------- Details (inline expansion), styled like the card above ----------
  const legDetails = (leg: TrainLeg, n?: number) => {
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

        {Object.values(leg.fares || {}).some((f) => f > 0) && (
          <div className="flex flex-wrap items-center gap-2 text-[13px]">
            <span className="text-[var(--rw-muted)]">Fare breakdown:</span>
            {Object.entries(leg.fares || {})
              .filter(([, f]) => f > 0)
              .map(([cls, f]) => (
                <button
                  key={cls}
                  type="button"
                  onClick={() => onOpenFareBreakdown(f, cls, leg.train_no, leg.train_name)}
                  className="h-8 px-3 rounded-full border border-[var(--rw-border)] bg-[var(--rw-card)] hover:border-[var(--rw-primary)] hover:text-[var(--rw-primary)]"
                >
                  <strong>{cls}</strong> ₹{f.toLocaleString('en-IN')}
                </button>
              ))}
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
              onOpenWatchdog(leg.train_no, leg.train_name, leg.from, leg.to, searchedClass !== 'ALL' ? searchedClass : (it.best_fare_class || '').split(' + ').find((c) => leg.seats?.[c]) || Object.keys(leg.seats || {})[0] || '3A', leg.dep_date)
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
    <LowestFareRing on={lowest}>
    <article
      className={`relative itinerary-card rounded-[18px] border bg-[var(--rw-card)] shadow-[0_1px_2px_rgba(27,41,66,0.04)] ${
        compared ? 'border-[var(--rw-primary)]' : confirmed ? 'border-[var(--rw-green-border)]' : 'border-[var(--rw-border)]'
      }`}
      aria-label={`${label.text.toLowerCase()} option: ${title}${confirmed ? ', confirmed seats available' : ''}`}
    >
      {/* Card header: type, confirmed badge and what kind of journey this is */}
      <div className="flex items-start gap-3 px-4 sm:px-6 pt-4 pb-3 border-b border-[var(--rw-border)]">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center h-6 px-2.5 rounded-md text-[11px] font-bold tracking-wide ${label.cls}`}>{label.text}</span>
            {confirmed && (
              <span className="inline-flex items-center gap-1 h-6 px-2.5 rounded-md bg-[var(--rw-green)] text-white text-[11px] font-bold tracking-wide">
                <Check className="w-3.5 h-3.5" aria-hidden="true" /> CONFIRMED SEATS
              </span>
            )}
            {lowest && <LowestFareBadge />}
            {it.ai_found && <AiFoundBadge />}
            {anyDeparted && <span className="text-[11px] font-bold uppercase text-[var(--rw-red)]">Departed</span>}
            {isTransfer && <h3 className="text-[15px] sm:text-[16px] font-bold text-[var(--rw-text)]">{title}</h3>}
          </div>
          <p className="text-[13px] text-[var(--rw-muted)] mt-1">{subtitle}</p>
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

      {/* Journey and seats on the left, price and details on the right */}
      <div className="grid grid-cols-1 [&>*]:min-w-0 lg:grid-cols-[minmax(0,1fr)_210px]">
        <div className="px-4 sm:px-6 py-4 space-y-4">
          {!twoLeg ? (
            legSummary(leg1, undefined, isPointBeyond ? 'Book from earlier station' : 'Direct')
          ) : (
            <>
              {legSummary(leg1, 1)}
              {interchange}
              {leg2 && legSummary(leg2, 2)}
            </>
          )}
        </div>
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3 border-t border-[var(--rw-border)] lg:border-t-0 lg:border-l lg:flex-col lg:items-stretch lg:justify-start lg:text-right lg:py-5">
          <div>
            {twoLeg && (
              <>
                <Eyebrow>Total journey</Eyebrow>
                <span className="block text-[18px] font-bold text-[var(--rw-text)]">{it.total_duration_str || 'Not available'}</span>
                {lastLeg.arr_date && dayDiff(leg1.dep_date, lastLeg.arr_date) > 0 && (
                  <span className="block text-[12px] text-[var(--rw-muted)]">Arrives {shortDate(lastLeg.arr_date)}</span>
                )}
                <span className="block text-[12px] font-medium text-[var(--rw-amber)] mt-0.5">2 tickets needed</span>
              </>
            )}
            <div className={twoLeg ? 'mt-2' : ''}>
              <Eyebrow>{hasFare ? 'Fare from' : 'Fare'}</Eyebrow>
              {fareLabel ? (
                <span className="text-[22px] font-extrabold text-[var(--rw-text)] tabular-nums">
                  {fareLabel}
                  {it.best_fare_class && <span className="ml-1 text-[12px] font-medium text-[var(--rw-muted)]">{it.best_fare_class}</span>}
                </span>
              ) : (
                <span className="text-[14px] text-[var(--rw-muted)]">Not available</span>
              )}
            </div>
          </div>
          <div className="shrink-0 lg:[&>button]:w-full">{detailsButton}</div>
        </div>
      </div>

      {/* Inline details */}
      {expanded && (
        <div id={detailsId} className="animate-slide-up border-t border-[var(--rw-border)] bg-[var(--rw-bg)] rounded-b-[18px] px-4 sm:px-6 py-4 sm:py-5 space-y-3">
          {isTransfer && (
            <div className="rounded-xl border border-[var(--rw-amber-border)] bg-[var(--rw-amber-soft)] p-3.5 text-[13px] text-[var(--rw-text)] flex gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[var(--rw-amber)]" aria-hidden="true" />
              <p>
                These are two separate trains and need two separate tickets. The connection is not guaranteed: if the first train runs late, Indian
                Railways does not hold the second train. Book the second train as a connecting journey on IRCTC (linked to your first ticket), so you can
                claim a refund if you miss it because the first train ran late.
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
            <div className="flex flex-wrap gap-2 [&>*]:whitespace-nowrap">
              {calStart && calEnd && (
                <button type="button" className="rw-btn-ghost" onClick={addToCalendar} title="Save this journey to your phone or computer calendar">
                  <CalendarPlus className="w-4 h-4" aria-hidden="true" />
                  <span className="sm:hidden">Calendar</span>
                  <span className="hidden sm:inline">Add to calendar</span>
                </button>
              )}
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
    </LowestFareRing>
  );
};
