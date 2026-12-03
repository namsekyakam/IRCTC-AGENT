import React from 'react';
import { Bot, ChevronRight, HelpCircle, Radio, Repeat, Ticket } from 'lucide-react';

interface ToolsPageProps {
  onTrackTrain: () => void;
  onPnr: () => void;
  onSeatHop: () => void;
  onAiAgent: () => void;
  onHowItWorks: () => void;
}

const ToolCard: React.FC<{ icon: React.ReactNode; title: string; text: string; onClick: () => void }> = ({ icon, title, text, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="group text-left rounded-[18px] border border-[var(--rw-border)] bg-[var(--rw-card)] p-5 flex items-start gap-4 hover:border-[var(--rw-primary)] hover:shadow-[0_6px_20px_rgba(27,41,66,0.08)] transition"
  >
    <span className="shrink-0 w-11 h-11 rounded-xl bg-[var(--rw-primary-soft)] text-[var(--rw-primary)] flex items-center justify-center">{icon}</span>
    <span className="min-w-0 flex-1">
      <span className="block text-[16px] font-semibold text-[var(--rw-text)]">{title}</span>
      <span className="block text-[13px] text-[var(--rw-muted)] mt-1 leading-relaxed">{text}</span>
    </span>
    <ChevronRight className="w-5 h-5 shrink-0 mt-3 text-[var(--rw-muted)] group-hover:text-[var(--rw-primary)]" aria-hidden="true" />
  </button>
);

/** "Tools": every helper in one place. */
export const ToolsPage: React.FC<ToolsPageProps> = ({ onTrackTrain, onPnr, onSeatHop, onAiAgent, onHowItWorks }) => (
  <div className="max-w-[980px] mx-auto px-4 sm:px-6 pt-7 sm:pt-10 pb-12">
    <h1 className="text-[26px] sm:text-[30px] font-bold tracking-tight text-[var(--rw-text)]">Tools</h1>
    <p className="text-[14px] text-[var(--rw-muted)] mt-1 mb-6">Helpers for before and during your trip. Live data comes from public railway sources and can be unavailable at times.</p>
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
      <ToolCard
        icon={<Radio className="w-5 h-5" aria-hidden="true" />}
        title="Track a train"
        text="Live running status and the stops ahead, by train number or name."
        onClick={onTrackTrain}
      />
      <ToolCard icon={<Ticket className="w-5 h-5" aria-hidden="true" />} title="PNR status" text="Check booking and current status for each passenger on a 10-digit PNR." onClick={onPnr} />
      <ToolCard
        icon={<Repeat className="w-5 h-5" aria-hidden="true" />}
        title="Seat-hop finder"
        text="Waitlisted? Check live seats on one train and find same-train seat-hop options across stations along the way."
        onClick={onSeatHop}
      />
      <ToolCard icon={<Bot className="w-5 h-5" aria-hidden="true" />} title="AI agent" text="Ask in plain words, for example “Delhi to Patna this Friday in 3A”." onClick={onAiAgent} />
      <ToolCard
        icon={<HelpCircle className="w-5 h-5" aria-hidden="true" />}
        title="How it works"
        text="How direct, train + train and split-ticket options are found, and what the availability labels mean."
        onClick={onHowItWorks}
      />
    </div>
  </div>
);
