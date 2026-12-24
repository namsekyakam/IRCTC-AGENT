import React from 'react';
import { AlertTriangle, ArrowRightLeft, Bell, Bus, CalendarPlus, Check, ChevronDown, Clock, ExternalLink, LayoutGrid, MapPin, TrainFront } from 'lucide-react';
import type { TrainBusBusLeg, TrainBusChange, TrainBusJourney, TrainBusLeg, TrainBusMode, TrainBusTrainLeg } from '../../types';
import { useTheme } from '../../context/ThemeContext';
import { formatDisplayTime } from '../../utils/time';
import { CLASS_NAMES, SEAT_KIND_WORD, classifySeat, dayDiff, dayOffsetLabel, prettyStation, shortDate, shortSeatStatus, shortChance } from './resultUtils';
import type { SeatKind } from './resultUtils';
import { LowestFareBadge, LowestFareRing } from './LowestFare';
import type { ResultCardHandlers } from './ResultCard';
import { haptic } from '../../utils/haptics';
import { downloadIcs } from '../../utils/appExtras';

/**
 * One train + bus journey (1 to 5 legs), laid out like the train result card:
 * header with type badges, each leg with times and seats, change boxes between legs,
 * total and fare on the right, and a Details panel.
 */

type Handlers = Pick<ResultCardHandlers, 'onOpenSchedule' | 'onOpenCoachLayout' | 'onOpenFareBreakdown' | 'onOpenWatchdog'>;

interface Props extends Handlers {
  journey: TrainBusJourney;
  mode: TrainBusMode;
  /** The cheapest confirmed journey of the search: shown with a moving highlight. */
  lowest?: boolean;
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

const date = (iso: string) => iso.slice(0, 10);
const time = (iso: string) => iso.slice(11, 16);

const Timeline: React.FC<{ duration: string; caption?: string; compact?: boolean }> = ({ duration, caption, compact }) => (
  <div className={`flex flex-col items-center justify-center ${compact ? 'min-w-[64px]' : 'min-w-[80px]'} flex-1 px-2 pt-1`}>
    <span className={`${compact ? 'text-[12px]' : 'text-[14px]'} whitespace-nowrap font-semibold text-[var(--rw-text)] mb-1.5`}>{duration}</span>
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

/** "Train → Bus → Train" as a row of small mode pills. */
export const ModeChain: React.FC<{ modes: ('train' | 'bus')[] }> = ({ modes }) => (
  <span className="inline-flex items-center gap-1" aria-label={modes.map((m) => (m === 'train' ? 'train' : 'bus')).join(' then ')}>
    {modes.map((m, i) => (
      <React.Fragment key={i}>
        {i > 0 && <span className="text-[var(--rw-muted)] text-[11px]" aria-hidden="true">→</span>}
        <span
          className={`inline-flex items-center gap-1 h-6 px-2 rounded-md text-[11px] font-bold uppercase tracking-wide ${
            m === 'train' ? 'bg-[var(--rw-primary-soft)] text-[var(--rw-primary)]' : 'bg-[var(--rw-amber-soft)] text-[var(--rw-amber)]'
          }`}
          aria-hidden="true"
        >
          {m === 'train' ? <TrainFront className="w-3.5 h-3.5" /> : <Bus className="w-3.5 h-3.5" />}
          {m}
        </span>
      </React.Fragment>
    ))}
  </span>
);

export const MixedResultCard: React.FC<Props> = ({ journey: j, mode, lowest = false, expanded, onToggleDetails, onOpenSchedule, onOpenCoachLayout, onOpenFareBreakdown, onOpenWatchdog }) => {
  const { use12Hour } = useTheme();
  const fmt = (t: string) => (t ? formatDisplayTime(t, use12Hour) : 'Not available');
  const first = j.legs[0];
  const last = j.legs[j.legs.length - 1];
  const startDate = date(first.dep);
  const offsetFrom = (iso: string) => dayOffsetLabel(dayDiff(startDate, date(iso)));
  const multi = j.legs.length > 1;

  const legName = (l: TrainBusLeg) => (l.mode === 'train' ? prettyStation(l.from_name) : l.from_stop);
  const legEnd = (l: TrainBusLeg) => (l.mode === 'train' ? prettyStation(l.to_name) : l.to_stop);
  const legCode = (l: TrainBusLeg, end: boolean) => (l.mode === 'train' ? (end ? l.to : l.from) : (end ? l.to_city : l.from_city));

  const changeTowns = j.changes.map((c) => prettyStation(c.city || c.name));
  const title = multi ? `${j.legs.length} ${j.has_bus ? 'legs' : 'trains'} via ${changeTowns.join(', ')}` : first.mode === 'train' ? `${first.train_name} · ${first.train_no}` : `${first.operator} bus`;
  const typeLabel =
    j.change_count === 0
      ? { text: first.mode === 'train' ? 'DIRECT TRAIN' : 'DIRECT BUS', cls: 'bg-[var(--rw-green-soft)] text-[var(--rw-green)]' }
      : { text: `${j.change_count} ${j.change_count === 1 ? 'CHANGE' : 'CHANGES'}`, cls: 'bg-[var(--rw-amber-soft)] text-[var(--rw-amber)]' };

  const subtitle = !j.has_bus
    ? `${j.train_legs} ${j.train_legs === 1 ? 'train' : 'trains'} · live seats on every leg`
    : !j.train_legs
    ? 'Government bus · seats are not shown live, check before you go'
    : `${j.train_legs} ${j.train_legs === 1 ? 'train' : 'trains'} with live seats · ${j.bus_legs} government ${j.bus_legs === 1 ? 'bus' : 'buses'} (seat not confirmed)`;

  const tickets = j.legs.length;

  const timeBlock = (opts: { iso: string; code: string; name: string; align?: 'left' | 'right'; small?: boolean }) => (
    <div className={`min-w-0 flex flex-col ${opts.align === 'right' ? 'items-end text-right' : 'items-start'}`}>
      <span className={`block font-bold tabular-nums whitespace-nowrap text-[var(--rw-text)] leading-tight ${opts.small ? 'text-[20px] sm:text-[22px]' : 'text-[22px] sm:text-[26px]'}`}>
        {fmt(time(opts.iso))}
      </span>
      <span className="block mt-0.5 text-[13px] leading-snug text-[var(--rw-text)] line-clamp-2" title={opts.name}>
        <span className="font-bold text-[var(--rw-primary)]">{opts.code}</span>
        {opts.name && opts.name !== opts.code && <span> · {opts.name}</span>}
      </span>
      <span className="block text-[12px] text-[var(--rw-muted)]">
        {shortDate(date(opts.iso))}
        {offsetFrom(opts.iso) && <span className="ml-1 font-semibold whitespace-nowrap text-[var(--rw-amber)]">{offsetFrom(opts.iso)}</span>}
      </span>
    </div>
  );

  const legHeader = (l: TrainBusLeg, n?: number) => (
    <div className="flex items-start gap-2.5 min-w-0">
      <span
        className={`shrink-0 mt-0.5 w-8 h-8 rounded-lg flex items-center justify-center ${
          l.mode === 'train' ? 'bg-[var(--rw-primary-soft)] text-[var(--rw-primary)]' : 'bg-[var(--rw-amber-soft)] text-[var(--rw-amber)]'
        }`}
        aria-hidden="true"
      >
        {l.mode === 'train' ? <TrainFront className="w-4 h-4" /> : <Bus className="w-4 h-4" />}
      </span>
      <div className="min-w-0">
        <span className="block text-[15px] sm:text-[16px] font-bold text-[var(--rw-text)] leading-snug break-words">
          {n && (
            <span className="mr-1.5 align-middle inline-flex items-center h-5 px-1.5 rounded-md bg-[var(--rw-primary)] text-white text-[10px] font-bold uppercase tracking-wide">
              Leg {n}
            </span>
          )}
          {l.mode === 'train' ? (
            <>
              {l.train_name} <span className="text-[var(--rw-muted)] font-medium">#{l.train_no}</span>
            </>
          ) : (
            <>
              {l.operator} bus{l.bus_class ? <span className="text-[var(--rw-muted)] font-medium"> · {l.bus_class}</span> : null}
            </>
          )}
        </span>
        <span className="block text-[12px] text-[var(--rw-muted)]">
          {l.mode === 'train' ? l.category?.label || 'Train' : `Government bus${l.state ? `, ${l.state}` : ''}${l.route_name ? ` · ${l.route_name}` : ''}`}
        </span>
      </div>
    </div>
  );

  const trainChips = (l: TrainBusTrainLeg) => {
    const entries = Object.entries(l.seats || {});
    if (!entries.length) return <span className="text-[13px] text-[var(--rw-muted)]">Seat availability not available</span>;
    entries.sort(([, a], [, b]) => (classifySeat(a) === 'available' ? 0 : 1) - (classifySeat(b) === 'available' ? 0 : 1));
    return (
      <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-1 px-1 py-1 sm:grid sm:grid-cols-[repeat(auto-fill,minmax(128px,1fr))] sm:overflow-visible">
        {entries.map(([cls, status]) => {
          const kind = classifySeat(status);
          const fare = l.fares?.[cls];
          const chance = kind === 'waitlist' ? shortChance(l.chances?.[cls]) : null;
          return (
            <a
              key={cls}
              href={l.booking_link.replace(/class=[^&]*/, `class=${cls}`)}
              target="_blank"
              rel="noopener noreferrer"
              title={`${CLASS_NAMES[cls] || cls}: ${status}${chance ? `, ${chance} to confirm (ConfirmTkt estimate)` : ''}. Open on IRCTC`}
              className={`relative shrink-0 w-[128px] sm:w-auto rounded-xl border px-3 py-2 text-left transition hover:border-[var(--rw-primary)] hover:shadow-[0_4px_14px_rgba(20,30,60,0.10)] ${TILE_BOX[kind]}`}
            >
              <span className="flex items-baseline justify-between gap-2">
                <span className="text-[15px] font-bold text-[var(--rw-text)]">{cls}</span>
                {fare ? <span className="text-[13px] font-semibold text-[var(--rw-text)] tabular-nums">₹{fare.toLocaleString('en-IN')}</span> : null}
              </span>
              <span className={`flex items-center gap-1 mt-1 text-[13px] font-bold uppercase tabular-nums ${TILE_STATUS[kind]}`}>
                {kind === 'available' && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                {shortSeatStatus(status)}
              </span>
              {chance ? (
                <span className="block mt-0.5 text-[11px] font-semibold text-[var(--rw-text)] truncate">{chance}</span>
              ) : (
                <span className="block mt-0.5 text-[11px] text-[var(--rw-muted)] truncate">{CLASS_NAMES[cls] || SEAT_KIND_WORD[kind]}</span>
              )}
              <span className="sr-only"> (opens IRCTC in a new tab)</span>
            </a>
          );
        })}
      </div>
    );
  };

  const busChips = (l: TrainBusBusLeg) => (
    <div className="flex flex-wrap gap-2">
      <span className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border border-[var(--rw-amber-border)] bg-[var(--rw-amber-soft)] text-[13px] font-semibold text-[var(--rw-amber)]">
        <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" /> Seat not confirmed
      </span>
      <span className="inline-flex items-center h-8 px-3 rounded-xl border border-[var(--rw-border)] bg-[var(--rw-card)] text-[13px] text-[var(--rw-muted)]">
        Published timetable{l.estimated_times ? ', some times estimated' : ''}
      </span>
      {l.backups.length > 0 && (
        <span className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border border-[var(--rw-green-border)] bg-[var(--rw-green-soft)] text-[13px] font-semibold text-[var(--rw-green)]">
          <Clock className="w-3.5 h-3.5" aria-hidden="true" /> {l.backups.length} backup {l.backups.length === 1 ? 'bus' : 'buses'}
        </span>
      )}
    </div>
  );

  const legSummary = (l: TrainBusLeg, n?: number) => (
    <div className="min-w-0 space-y-3">
      {legHeader(l, n)}
      <div className="grid grid-cols-[minmax(0,auto)_minmax(90px,1fr)_minmax(0,auto)] items-start gap-3 sm:max-w-[640px]">
        {timeBlock({ iso: l.dep, code: legCode(l, false), name: legName(l), small: !!n })}
        <Timeline duration={l.duration} compact={!!n} caption={n ? undefined : l.mode === 'train' ? 'Direct' : 'Direct bus'} />
        {timeBlock({ iso: l.arr, code: legCode(l, true), name: legEnd(l), align: 'right', small: !!n })}
      </div>
      {l.mode === 'train' ? trainChips(l) : busChips(l)}
    </div>
  );

  const changeBox = (c: TrainBusChange) => {
    const tight = c.wait_minutes < 60;
    const how =
      c.from_mode === 'train' && c.to_mode === 'bus'
        ? `Station to bus stand${c.transfer_km > 0.3 ? `, about ${c.transfer_km} km` : ', close by'}${c.bus_stop ? ` (${c.bus_stop})` : ''}`
        : c.from_mode === 'bus' && c.to_mode === 'train'
        ? `Bus stand to station${c.transfer_km > 0.3 ? `, about ${c.transfer_km} km` : ', close by'}${c.bus_stop ? ` (from ${c.bus_stop})` : ''}`
        : c.from_mode === 'train'
        ? c.transfer_km > 0.3
          ? `Station change, about ${c.transfer_km} km`
          : 'Same station, no station change'
        : 'Change buses at the bus stand';
    return (
      <div className="flex items-start gap-3 rounded-xl border border-dashed border-[var(--rw-amber-border)] bg-[var(--rw-amber-soft)] px-3.5 py-2.5">
        <span className="shrink-0 mt-0.5 w-7 h-7 rounded-full bg-[var(--rw-card)] text-[var(--rw-amber)] border border-[var(--rw-amber-border)] flex items-center justify-center" aria-hidden="true">
          <ArrowRightLeft className="w-3.5 h-3.5" />
        </span>
        <div className="min-w-0 text-[13px] leading-snug">
          <p className="text-[var(--rw-text)]">
            <strong>
              Change at {prettyStation(c.city || c.name)} ({c.code})
            </strong>
            <span> · {c.wait_str} wait</span>
            <span className="text-[var(--rw-muted)]">
              {' '}
              · {c.from_mode} to {c.to_mode}
            </span>
          </p>
          <p className={tight ? 'text-[var(--rw-amber)]' : 'text-[var(--rw-muted)]'}>
            {tight && <AlertTriangle className="inline w-3.5 h-3.5 -mt-0.5 mr-1" aria-hidden="true" />}
            {how}
            {tight ? ' · tight change' : ''}
          </p>
        </div>
      </div>
    );
  };

  // ---------- details ----------
  const trainDetails = (l: TrainBusTrainLeg) => (
    <>
      {Object.values(l.fares || {}).some((f) => f > 0) && (
        <div className="flex flex-wrap items-center gap-2 text-[13px]">
          <span className="text-[var(--rw-muted)]">Fare breakdown:</span>
          {Object.entries(l.fares || {})
            .filter(([, f]) => f > 0)
            .map(([cls, f]) => (
              <button
                key={cls}
                type="button"
                onClick={() => onOpenFareBreakdown(f, cls, l.train_no, l.train_name)}
                className="h-8 px-3 rounded-full border border-[var(--rw-border)] bg-[var(--rw-card)] hover:border-[var(--rw-primary)] hover:text-[var(--rw-primary)]"
              >
                <strong>{cls}</strong> ₹{f.toLocaleString('en-IN')}
              </button>
            ))}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="rw-btn-ghost" onClick={() => onOpenSchedule(l.train_no, l.train_name, l.from, l.to, 'LIVE')}>
          <span className="rw-live-dot" aria-hidden="true" /> Live running status
        </button>
        <button type="button" className="rw-btn-ghost" onClick={() => onOpenSchedule(l.train_no, l.train_name, l.from, l.to, 'LIST')}>
          <MapPin className="w-4 h-4" aria-hidden="true" /> Schedule and stops
        </button>
        <button type="button" className="rw-btn-ghost" onClick={() => onOpenCoachLayout(l.train_no, l.train_name)}>
          <LayoutGrid className="w-4 h-4" aria-hidden="true" /> Coach layout
        </button>
        <button type="button" className="rw-btn-ghost" onClick={() => onOpenWatchdog(l.train_no, l.train_name, l.from, l.to, l.best_class || Object.keys(l.seats || {})[0] || '3A', date(l.dep))}>
          <Bell className="w-4 h-4" aria-hidden="true" /> Seat alert
        </button>
        <a href={l.booking_link} target="_blank" rel="noopener noreferrer" className="rw-btn-primary" onClick={() => haptic('tap')}>
          Book this train on IRCTC <ExternalLink className="w-4 h-4" aria-hidden="true" />
        </a>
      </div>
    </>
  );

  const busDetails = (l: TrainBusBusLeg) => (
    <>
      <p className="text-[13px] text-[var(--rw-text)]">
        Board at <strong>{l.from_stop}</strong>, get off at <strong>{l.to_stop}</strong>.
        {l.route_name ? ` This bus runs ${l.route_name}.` : ''} Times are from the {l.operator_full} published timetable
        {l.estimated_times ? ', and some stop times are estimates' : ''}. Bus seats are not shown live.
      </p>
      {l.backups.length > 0 && (
        <div className="rounded-xl border border-[var(--rw-green-border)] bg-[var(--rw-green-soft)] p-3 text-[13px]">
          <p className="font-semibold text-[var(--rw-green)] mb-1.5">If this bus is full, these still make your next connection:</p>
          <ul className="space-y-1">
            {l.backups.map((b, i) => (
              <li key={i} className="text-[var(--rw-text)] tabular-nums">
                <strong>{fmt(time(b.dep))}</strong> → {fmt(time(b.arr))} · {b.operator} from {b.from_stop}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {l.book_url && (
          <a href={l.book_url} target="_blank" rel="noopener noreferrer" className="rw-btn-primary" onClick={() => haptic('tap')}>
            Book on {l.operator} <ExternalLink className="w-4 h-4" aria-hidden="true" />
          </a>
        )}
        <a href={l.private_link} target="_blank" rel="noopener noreferrer" className="rw-btn-ghost" onClick={() => haptic('tap')}>
          Private buses on redBus <ExternalLink className="w-4 h-4" aria-hidden="true" />
        </a>
      </div>
    </>
  );

  const legDetails = (l: TrainBusLeg, n?: number) => (
    <div className="rounded-[16px] border border-[var(--rw-border)] bg-[var(--rw-card)] p-4 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center gap-2 justify-between">
        <div className="sm:min-w-0 sm:flex-1">{legHeader(l, n)}</div>
        <span className="text-[13px] text-[var(--rw-muted)] sm:text-right shrink-0">
          {fmt(time(l.dep))} {legName(l)} → {fmt(time(l.arr))} {legEnd(l)} · {l.duration}
        </span>
      </div>
      {l.mode === 'train' ? trainDetails(l) : busDetails(l)}
    </div>
  );

  const istDate = (iso: string) => new Date(`${iso}:00+05:30`);
  const addToCalendar = () => {
    haptic('success');
    const lines = j.legs
      .map((l) =>
        l.mode === 'train'
          ? `Train ${l.train_name} #${l.train_no}: ${l.from} ${time(l.dep)} → ${l.to} ${time(l.arr)}`
          : `${l.operator} bus: ${l.from_stop} ${time(l.dep)} → ${l.to_stop} ${time(l.arr)}`
      )
      .join('\n');
    downloadIcs({
      title: `Journey to ${legEnd(last)} (${j.legs.length} ${j.legs.length === 1 ? 'leg' : 'legs'})`,
      start: istDate(j.dep),
      end: istDate(j.arr),
      location: legName(first),
      details: `${lines}\n\nCheck seats and book each leg before you travel. Planned with Safarnama.`,
      fileName: `journey-${date(j.dep)}.ics`,
    });
  };

  const detailsId = `details-${j.id}`;
  const confirmedAll = j.all_trains_confirmed && !j.has_bus;

  return (
    <LowestFareRing on={lowest}>
    <article
      className={`relative itinerary-card rounded-[18px] border bg-[var(--rw-card)] shadow-[0_1px_2px_rgba(27,41,66,0.04)] ${
        confirmedAll ? 'border-[var(--rw-green-border)]' : 'border-[var(--rw-border)]'
      }`}
      aria-label={`${typeLabel.text.toLowerCase()} option: ${title}`}
    >
      <div className="flex items-start gap-3 px-4 sm:px-6 pt-4 pb-3 border-b border-[var(--rw-border)]">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center h-6 px-2.5 rounded-md text-[11px] font-bold tracking-wide ${typeLabel.cls}`}>{typeLabel.text}</span>
            <ModeChain modes={j.modes} />
            {j.all_trains_confirmed && (
              <span className="inline-flex items-center gap-1 h-6 px-2.5 rounded-md bg-[var(--rw-green)] text-white text-[11px] font-bold tracking-wide">
                <Check className="w-3.5 h-3.5" aria-hidden="true" /> {j.has_bus ? 'TRAIN SEATS CONFIRMED' : 'CONFIRMED SEATS'}
              </span>
            )}
            {lowest && <LowestFareBadge hasBus={j.has_bus} />}
            {multi && <h3 className="text-[15px] sm:text-[16px] font-bold text-[var(--rw-text)]">{title}</h3>}
          </div>
          <p className="text-[13px] text-[var(--rw-muted)] mt-1">{subtitle}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 [&>*]:min-w-0 lg:grid-cols-[minmax(0,1fr)_210px]">
        <div className="px-4 sm:px-6 py-4 space-y-4">
          {j.legs.map((l, i) => (
            <React.Fragment key={i}>
              {legSummary(l, multi ? i + 1 : undefined)}
              {j.changes[i] && changeBox(j.changes[i])}
            </React.Fragment>
          ))}
        </div>
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3 border-t border-[var(--rw-border)] lg:border-t-0 lg:border-l lg:flex-col lg:items-stretch lg:justify-start lg:text-right lg:py-5">
          <div>
            <Eyebrow>Total journey</Eyebrow>
            <span className="block text-[18px] font-bold text-[var(--rw-text)]">{j.total_str}</span>
            <span className="block text-[12px] text-[var(--rw-muted)]">
              {fmt(time(j.dep))} → {fmt(time(j.arr))}
              {dayDiff(startDate, date(j.arr)) > 0 ? `, arrives ${shortDate(date(j.arr))}` : ''}
            </span>
            {tickets > 1 && <span className="block text-[12px] font-medium text-[var(--rw-amber)] mt-0.5">{tickets} tickets needed</span>}
            <div className="mt-2">
              <Eyebrow>{j.train_fare > 0 ? (j.has_bus ? 'Train fare from' : 'Fare from') : 'Fare'}</Eyebrow>
              {j.train_fare > 0 ? (
                <span className="text-[22px] font-extrabold text-[var(--rw-text)] tabular-nums">₹{j.train_fare.toLocaleString('en-IN')}</span>
              ) : (
                <span className="text-[14px] text-[var(--rw-muted)]">{j.train_legs ? 'Not available' : 'On the booking site'}</span>
              )}
              {j.has_bus && j.train_fare > 0 && <span className="block text-[12px] text-[var(--rw-muted)]">+ bus fare</span>}
            </div>
          </div>
          <div className="shrink-0 lg:[&>button]:w-full">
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
          </div>
        </div>
      </div>

      {expanded && (
        <div id={detailsId} className="animate-slide-up border-t border-[var(--rw-border)] bg-[var(--rw-bg)] rounded-b-[18px] px-4 sm:px-6 py-4 sm:py-5 space-y-3">
          {multi && (
            <div className="rounded-xl border border-[var(--rw-amber-border)] bg-[var(--rw-amber-soft)] p-3.5 text-[13px] text-[var(--rw-text)] flex gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[var(--rw-amber)]" aria-hidden="true" />
              <p>
                Each leg is a separate ticket. {j.has_bus ? "Trains and buses don't wait for each other" : "Trains don't wait for each other"}, so if one runs late you may miss the next.
                {j.train_legs > 1 && ' Book back-to-back trains as a connecting journey on IRCTC so you can claim a refund if a late train makes you miss the next one.'}
                {j.has_bus && ' Bus seats are not shown live: book the bus or reach the bus stand early.'}
                {mode !== 'mixed' && ' Train seats were confirmed when you searched and can sell out, so book the trains first.'}
              </p>
            </div>
          )}
          {j.legs.map((l, i) => (
            <React.Fragment key={i}>
              {legDetails(l, multi ? i + 1 : undefined)}
              {j.changes[i] && changeBox(j.changes[i])}
            </React.Fragment>
          ))}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <p className="text-[12px] text-[var(--rw-muted)]">Seats shown are not a booking. Confirm on IRCTC{j.has_bus ? ' and with the bus operator' : ''} before you travel.</p>
            <button type="button" className="rw-btn-ghost whitespace-nowrap" onClick={addToCalendar} title="Save this journey to your calendar">
              <CalendarPlus className="w-4 h-4" aria-hidden="true" /> Add to calendar
            </button>
          </div>
        </div>
      )}
    </article>
    </LowestFareRing>
  );
};
