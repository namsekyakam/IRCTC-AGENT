import React from 'react';
import {
  Ticket,
  Radio,
  Bot,
  Zap,
  HelpCircle,
  Timer,
  CalendarRange,
  LayoutGrid,
  IndianRupee,
  Route,
  ArrowRight,
  Search,
  Train,
} from 'lucide-react';

interface FeatureItem {
  icon: React.ElementType;
  title: string;
  desc: string;
  onClick: () => void;
  live?: boolean;
  badge?: string;
}

interface FeatureSection {
  label: string;
  items: FeatureItem[];
}

interface FeatureHubProps {
  onOpenPnr: () => void;
  onOpenTrack: () => void;
  onOpenAgent: () => void;
  onOpenTatkal: () => void;
  onOpenWaitlist: () => void;
  onOpenChart: () => void;
  onSearch: () => void;
  onOpenVacancy: () => void;
  onOpenCoachLayout: () => void;
  onOpenFareBreakdown: () => void;
  onOpenMultiDate: () => void;
}

export const FeatureHub: React.FC<FeatureHubProps> = ({
  onOpenPnr,
  onOpenTrack,
  onOpenAgent,
  onOpenTatkal,
  onOpenWaitlist,
  onOpenChart,
  onSearch,
  onOpenVacancy,
  onOpenCoachLayout,
  onOpenFareBreakdown,
  onOpenMultiDate,
}) => {
  const sections: FeatureSection[] = [
    {
      label: 'Search & Book',
      items: [
        {
          icon: Route,
          title: 'Find trains',
          desc: 'Direct and one-transfer routes with live availability',
          onClick: onSearch,
        },
        {
          icon: CalendarRange,
          title: '60-day availability',
          desc: 'Color-coded heatmap across dates for instant confirmation',
          onClick: onOpenMultiDate,
          badge: '2-Month',
        },
        {
          icon: Search,
          title: 'Vacancy finder',
          desc: 'Find vacant berths after chart preparation',
          onClick: onOpenVacancy,
          badge: 'New',
        },
      ],
    },
    {
      label: 'Track & Status',
      items: [
        {
          icon: Ticket,
          title: 'PNR status',
          desc: 'Check booking, berth and confirmation status',
          onClick: onOpenPnr,
        },
        {
          icon: Radio,
          title: 'Live train tracking',
          desc: 'Real-time running updates, delays and platform',
          onClick: onOpenTrack,
          live: true,
        },
        {
          icon: Timer,
          title: 'Chart freeze countdown',
          desc: 'Know when your waitlist confirms or cancels',
          onClick: onOpenChart,
          badge: 'New',
        },
      ],
    },
    {
      label: 'Smart Tools',
      items: [
        {
          icon: Zap,
          title: 'Tatkal timing advisor',
          desc: 'Countdown, surcharges and booking window tips',
          onClick: onOpenTatkal,
          badge: 'New',
        },
        {
          icon: HelpCircle,
          title: 'Waitlist guide',
          desc: 'GNWL, PQWL, RLWL explained with confirmation chances',
          onClick: onOpenWaitlist,
          badge: 'New',
        },
        {
          icon: Train,
          title: 'Coach position & layout',
          desc: 'Berth map, rake order and seat finder',
          onClick: onOpenCoachLayout,
        },
        {
          icon: IndianRupee,
          title: 'Fare breakdown',
          desc: 'Detailed base fare, surcharges and GST split',
          onClick: onOpenFareBreakdown,
        },
      ],
    },
    {
      label: 'AI & Planning',
      items: [
        {
          icon: Bot,
          title: 'AI travel agent',
          desc: 'Plan your journey in natural language',
          onClick: onOpenAgent,
        },
      ],
    },
  ];

  return (
    <section className="mt-10 mb-4">
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-base font-bold flex items-center gap-2" style={{ color: 'var(--ink)' }}>
          <LayoutGrid className="w-4 h-4" style={{ color: 'var(--muted)' }} aria-hidden="true" />
          Tools &amp; Features
        </h2>
      </div>

      <div className="space-y-6">
        {sections.map((section) => (
          <div key={section.label}>
            <div className="flex items-center gap-2 mb-3">
              <span
                className="w-1 h-4 rounded-full"
                style={{ backgroundColor: 'var(--accent)' }}
              />
              <span
                className="text-[11px] font-bold uppercase tracking-wider"
                style={{ color: 'var(--muted)' }}
              >
                {section.label}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {section.items.map(({ icon: Icon, title, desc, onClick, live, badge }) => (
                <button
                  key={title}
                  type="button"
                  onClick={onClick}
                  className="group flex items-center gap-3 p-4 rounded-2xl border text-left transition hover:shadow-sm hover:border-zinc-300"
                  style={{ borderColor: 'var(--warm-border)', backgroundColor: 'var(--card-bg)' }}
                >
                  <span
                    className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--accent) 10%, transparent)',
                      color: 'var(--accent)',
                    }}
                  >
                    <Icon className={`w-5 h-5 ${live ? 'live-blink' : ''}`} aria-hidden="true" />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="flex items-center gap-1.5">
                      <span className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>{title}</span>
                      {badge && (
                        <span
                          className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-full"
                          style={{ backgroundColor: 'color-mix(in srgb, var(--accent) 12%, transparent)', color: 'var(--accent)' }}
                        >
                          {badge}
                        </span>
                      )}
                    </span>
                    <span className="block text-xs mt-0.5" style={{ color: 'var(--muted)' }}>{desc}</span>
                  </span>
                  <ArrowRight className="w-4 h-4 shrink-0 opacity-40 group-hover:opacity-80 transition" aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
