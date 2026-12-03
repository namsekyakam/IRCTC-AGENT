import React from 'react';
import { X, HelpCircle, ArrowRight, AlertTriangle, CheckCircle2, Clock, Users, Ticket } from 'lucide-react';

interface WaitlistExplainerModalProps {
  onClose: () => void;
}

const WAITLIST_TYPES = [
  {
    code: 'GNWL',
    name: 'General Waitlist',
    color: '#22c55e',
    icon: CheckCircle2,
    meaning: 'You are on the main waiting list for the train. This is the most common type and has the best confirmation chances.',
    when: 'When your boarding station is the train\'s origin and your destination is its terminus (or close to it).',
    chances: 'High',
    chancesNote: 'GNWL tickets up to about 50–80 on popular long-distance trains often confirm before chart preparation.',
    example: 'Booking New Delhi (NDLS) → Mumbai CSMT (CSMT) on Rajdhani Express.',
  },
  {
    code: 'PQWL',
    name: 'Pooled Quota Waitlist',
    color: '#f59e0b',
    icon: Users,
    meaning: 'You are on a separate, smaller waiting list drawn from a shared pool of berths set aside for intermediate stations.',
    when: 'When both your boarding and destination are intermediate stations (neither the train\'s origin nor its terminus).',
    chances: 'Moderate',
    chancesNote: 'PQWL has a smaller pool than GNWL, so the queue is shorter but the available berths are fewer. Single-digit PQWL often confirms.',
    example: 'Booking Kota (KOTA) → Vadodara (BRC) on a train running NDLS→MMCT.',
  },
  {
    code: 'RLWL',
    name: 'Remote Location Waitlist',
    color: '#ef4444',
    icon: AlertTriangle,
    meaning: 'You are on a waitlist reserved for passengers at smaller or less-connected stations along the route.',
    when: 'When your journey starts or ends at a smaller intermediate station that isn\'t the train\'s origin or terminus.',
    chances: 'Low',
    chancesNote: 'RLWL has the fewest berths allocated. Only very low numbers (1–5) have a reasonable chance of confirming.',
    example: 'Booking a small junction like Ratlam (RTM) → Mumbai on a train originating from Delhi.',
  },
  {
    code: 'TQWL',
    name: 'Tatkal Waitlist',
    color: '#a855f7',
    icon: Clock,
    meaning: 'You are on the Tatkal quota waiting list. Tatkal has a very limited number of berths and no RAC.',
    when: 'When you book under the Tatkal quota (available 1 day before departure at 10 AM for AC, 11 AM for Non-AC).',
    chances: 'Very low',
    chancesNote: 'Tatkal waitlisted tickets rarely confirm because the quota is small and there is no RAC provision. Tatkal WL tickets are auto-cancelled if not confirmed after chart preparation.',
    example: 'Booking Tatkal for any train when confirmed Tatkal berths are sold out.',
  },
  {
    code: 'RSWL',
    name: 'Road-Side Waitlist',
    color: '#6b7280',
    icon: Ticket,
    meaning: 'Similar to RLWL, this applies to specific station pairs that fall outside the main and pooled quotas.',
    when: 'Rare. Applies to certain station combinations on specific trains where a separate small quota exists.',
    chances: 'Very low',
    chancesNote: 'RSWL is uncommon and has minimal berth allocation. Confirmation is unlikely unless the number is very low.',
    example: 'Specific short-distance pairs on long-route trains, such as a 2–3 station hop on a cross-country express.',
  },
];

export const WaitlistExplainerModal: React.FC<WaitlistExplainerModalProps> = ({ onClose }) => (
  <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-zinc-950/60 backdrop-blur-xs">
    <div
      className="w-full sm:max-w-2xl sm:rounded-2xl rounded-t-2xl border shadow-2xl overflow-hidden animate-slide-up max-h-[92vh] flex flex-col"
      style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--warm-border)' }}
    >
      {/* Header */}
      <div
        className="px-5 py-4 border-b flex items-center justify-between shrink-0"
        style={{ borderColor: 'var(--warm-border)' }}
      >
        <h2 className="text-base font-bold flex items-center gap-2" style={{ color: 'var(--ink)' }}>
          <HelpCircle className="w-5 h-5" style={{ color: 'var(--accent)' }} aria-hidden="true" />
          Waitlist Types Explained
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg border transition hover:opacity-80"
          style={{ borderColor: 'var(--warm-border)', color: 'var(--muted)' }}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable body */}
      <div className="overflow-y-auto p-5 space-y-5">
        <p className="text-sm leading-relaxed" style={{ color: 'var(--muted)' }}>
          When a train is fully booked, Indian Railways places you on a waitlist. The type of waitlist
          depends on <strong style={{ color: 'var(--ink)' }}>where you board and where you get off</strong> relative
          to the train's origin and terminus.
        </p>

        {/* Waitlist type cards */}
        {WAITLIST_TYPES.map(wl => {
          const Icon = wl.icon;
          return (
            <div
              key={wl.code}
              className="rounded-xl border overflow-hidden"
              style={{ borderColor: 'var(--warm-border)' }}
            >
              <div className="flex items-stretch">
                <div className="w-1.5 shrink-0" style={{ backgroundColor: wl.color }} />
                <div className="p-4 flex-1 space-y-2.5">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                      style={{ backgroundColor: `${wl.color}18`, color: wl.color }}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    <div className="flex-1 min-w-0">
                      <span className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
                        {wl.code}
                      </span>
                      <span className="text-sm ml-1.5" style={{ color: 'var(--muted)' }}>
                        {wl.name}
                      </span>
                    </div>
                    <span
                      className="text-[11px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full shrink-0"
                      style={{ backgroundColor: `${wl.color}18`, color: wl.color }}
                    >
                      {wl.chances}
                    </span>
                  </div>

                  <p className="text-sm leading-relaxed" style={{ color: 'var(--ink)' }}>
                    {wl.meaning}
                  </p>

                  <div className="text-xs space-y-1.5" style={{ color: 'var(--muted)' }}>
                    <p>
                      <strong style={{ color: 'var(--ink)' }}>When you get this:</strong> {wl.when}
                    </p>
                    <p>
                      <strong style={{ color: 'var(--ink)' }}>Chances:</strong> {wl.chancesNote}
                    </p>
                    <p className="flex items-start gap-1.5">
                      <ArrowRight className="w-3.5 h-3.5 mt-0.5 shrink-0 opacity-60" aria-hidden="true" />
                      <span><em>Example:</em> {wl.example}</span>
                    </p>
                  </div>
                </div>
              </div>
            </div>
          );
        })}

        {/* GNWL Chances by Number */}
        <div
          className="rounded-xl border p-4 space-y-3"
          style={{ borderColor: 'var(--warm-border)' }}
        >
          <h3 className="text-sm font-bold flex items-center gap-2" style={{ color: 'var(--ink)' }}>
            <Users className="w-4 h-4" style={{ color: 'var(--accent)' }} aria-hidden="true" />
            GNWL Chances by Number
          </h3>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
            Approximate confirmation likelihood based on typical long-distance trains. Actual results vary by route, season, and demand.
          </p>
          <div className="space-y-1.5">
            {([
              { range: 'WL 1–10', pct: '≈95%', bar: 95, color: 'var(--success)' },
              { range: 'WL 11–30', pct: '≈85%', bar: 85, color: 'var(--success)' },
              { range: 'WL 31–60', pct: '≈65%', bar: 65, color: '#f59e0b' },
              { range: 'WL 61–100', pct: '≈40%', bar: 40, color: '#f59e0b' },
              { range: 'WL 101–150', pct: '≈20%', bar: 20, color: 'var(--signal)' },
              { range: 'WL 150+', pct: '≈5%', bar: 5, color: 'var(--signal)' },
            ] as const).map(row => (
              <div key={row.range} className="flex items-center gap-3 text-xs font-mono">
                <span className="w-20 shrink-0 font-semibold" style={{ color: 'var(--ink)' }}>{row.range}</span>
                <div className="flex-1 h-4 rounded-full overflow-hidden" style={{ backgroundColor: 'color-mix(in srgb, var(--muted) 12%, transparent)' }}>
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${row.bar}%`, backgroundColor: row.color }}
                  />
                </div>
                <span className="w-10 text-right font-bold" style={{ color: row.color }}>{row.pct}</span>
              </div>
            ))}
          </div>
          <p className="text-[10px] italic" style={{ color: 'var(--muted)' }}>
            Estimates based on historical patterns for Sleeper and 3AC on popular routes. Not a guarantee.
          </p>
        </div>

        {/* How to read your waitlist number */}
        <div
          className="rounded-xl border p-4 space-y-3"
          style={{ borderColor: 'var(--warm-border)', backgroundColor: 'color-mix(in srgb, var(--accent) 4%, transparent)' }}
        >
          <h3 className="text-sm font-bold flex items-center gap-2" style={{ color: 'var(--ink)' }}>
            <Ticket className="w-4 h-4" style={{ color: 'var(--accent)' }} aria-hidden="true" />
            How to read your waitlist number
          </h3>
          <div className="text-sm space-y-2 leading-relaxed" style={{ color: 'var(--muted)' }}>
            <p>
              <strong style={{ color: 'var(--ink)' }}>WL 5</strong> means you are 5th in the queue for that
              waitlist type. Lower numbers have better chances.
            </p>
            <p>
              When <strong style={{ color: 'var(--ink)' }}>chart preparation</strong> happens (about 4 hours
              before departure), each waitlisted ticket either:
            </p>
            <ul className="ml-4 space-y-1 list-none">
              <li className="flex items-start gap-2">
                <span className="w-1.5 h-1.5 rounded-full mt-1.5 shrink-0" style={{ backgroundColor: 'var(--success)' }} />
                <span><strong style={{ color: 'var(--ink)' }}>Confirms</strong> — you get a full berth with a coach and berth number.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="w-1.5 h-1.5 rounded-full mt-1.5 shrink-0" style={{ backgroundColor: '#f59e0b' }} />
                <span><strong style={{ color: 'var(--ink)' }}>Moves to RAC</strong> — you get a seat (shared berth) and can board, but won't have a full berth to sleep on.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="w-1.5 h-1.5 rounded-full mt-1.5 shrink-0" style={{ backgroundColor: 'var(--signal)' }} />
                <span><strong style={{ color: 'var(--ink)' }}>Gets cancelled</strong> — if the ticket doesn't confirm or move to RAC, it is automatically cancelled and a refund is initiated.</span>
              </li>
            </ul>
            <p>
              <strong style={{ color: 'var(--ink)' }}>RAC (Reservation Against Cancellation)</strong> means
              you can board the train and sit on a shared berth. If someone ahead of you cancels, your RAC can upgrade to a confirmed berth.
            </p>
          </div>
        </div>

        {/* Disclaimer */}
        <p className="text-[11px] leading-relaxed px-1" style={{ color: 'var(--muted)' }}>
          Confirmation chances are general guidance based on typical patterns. Actual confirmation depends on
          cancellations, train capacity, route demand, and time of year. This is not an official IRCTC tool.
        </p>
      </div>
    </div>
  </div>
);
