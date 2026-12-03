import React from 'react';
import { ArrowRight } from 'lucide-react';

interface StationArrowProps {
  from: string;
  to: string;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES = {
  sm: 'text-xs gap-1.5',
  md: 'text-sm gap-2',
  lg: 'text-lg gap-3',
};

export const StationArrow: React.FC<StationArrowProps> = ({ from, to, size = 'md' }) => {
  return (
    <span className={`inline-flex items-center font-mono font-bold ${SIZE_CLASSES[size]}`}>
      <span className="text-zinc-900 dark:text-white">{from}</span>
      <span className="flex items-center text-[var(--accent)]">
        <span className="w-4 h-px bg-current opacity-60" />
        <ArrowRight className="w-3.5 h-3.5" />
      </span>
      <span className="text-zinc-900 dark:text-white">{to}</span>
    </span>
  );
};
