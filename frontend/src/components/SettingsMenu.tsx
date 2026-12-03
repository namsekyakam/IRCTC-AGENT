import React, { useEffect, useRef, useState } from 'react';
import { Settings2, X, Route, Bot, Info, ExternalLink, Check } from 'lucide-react';
import { useTheme, ACCENT_PRESETS, UI_THEMES } from '../context/ThemeContext';

type Mode = 'OPTIMIZER' | 'AGENT';

interface SettingsMenuProps {
  activeMode: Mode;
  onChangeMode: (m: Mode) => void;
  onOpenHowItWorks: () => void;
  /** 'light' for a dark photo behind the trigger (hero), 'default' elsewhere. */
  tone?: 'default' | 'light';
}

const Segmented: React.FC<{
  label: string;
  options: { id: string; label: string }[];
  value: string;
  onChange: (id: string) => void;
}> = ({ label, options, value, onChange }) => (
  <div className="flex items-center justify-between gap-3">
    <span className="text-sm" style={{ color: 'var(--ink)' }}>{label}</span>
    <div role="radiogroup" aria-label={label} className="inline-flex p-0.5 rounded-lg border" style={{ borderColor: 'var(--warm-border)' }}>
      {options.map(o => {
        const on = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.id)}
            className="px-2.5 h-7 rounded-md text-xs font-semibold transition"
            style={on ? { backgroundColor: 'var(--accent)', color: '#fff' } : { color: 'var(--muted)' }}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  </div>
);

const SectionTitle: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="px-1 pb-2 text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
    {children}
  </div>
);

export const SettingsMenu: React.FC<SettingsMenuProps> = ({ activeMode, onChangeMode, onOpenHowItWorks, tone = 'default' }) => {
  const { isDark, toggleTheme, use12Hour, toggleTimeFormat, accentColor, setAccentColor, uiTheme, setUiTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const modeItem = (mode: Mode, icon: React.ReactNode, title: string, desc: string) => {
    const on = activeMode === mode;
    return (
      <button
        type="button"
        onClick={() => {
          onChangeMode(mode);
          setOpen(false);
        }}
        className="w-full flex items-center gap-3 p-2.5 rounded-xl border text-left transition"
        style={{
          borderColor: on ? 'var(--accent)' : 'var(--warm-border)',
          backgroundColor: on ? 'color-mix(in srgb, var(--accent) 7%, transparent)' : 'transparent',
        }}
      >
        <span
          className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
          style={{ backgroundColor: on ? 'var(--accent)' : 'color-mix(in srgb, var(--muted) 12%, transparent)', color: on ? '#fff' : 'var(--ink)' }}
        >
          {icon}
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-semibold" style={{ color: 'var(--ink)' }}>{title}</span>
          <span className="block text-xs" style={{ color: 'var(--muted)' }}>{desc}</span>
        </span>
        {on && <Check className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />}
      </button>
    );
  };

  const triggerClass =
    tone === 'light'
      ? 'border-white/40 text-white hover:bg-white/10'
      : 'border-[var(--warm-border)] hover:border-zinc-400 bg-white dark:bg-zinc-900';

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Settings"
        className={`h-9 px-3 rounded-full border inline-flex items-center gap-1.5 text-xs font-semibold transition ${triggerClass}`}
        style={tone === 'light' ? undefined : { color: 'var(--ink)' }}
      >
        {open ? <X className="w-4 h-4" /> : <Settings2 className="w-4 h-4" />}
        <span className="hidden sm:inline">Settings</span>
      </button>

      {open && (
        <>
          <div className="fixed inset-0 bg-black/30 z-40 sm:hidden" aria-hidden="true" onClick={() => setOpen(false)} />
          <div
            role="dialog"
            aria-label="Settings"
            className="fixed sm:absolute inset-x-3 sm:inset-x-auto bottom-3 sm:bottom-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[340px] z-50 rounded-2xl border shadow-2xl p-4 space-y-5 max-h-[80vh] overflow-y-auto text-left"
            style={{ backgroundColor: 'var(--card-bg)', borderColor: 'var(--warm-border)' }}
          >
            <div>
              <SectionTitle>Search mode</SectionTitle>
              <div className="space-y-2">
                {modeItem('OPTIMIZER', <Route className="w-4 h-4" />, 'Route search', 'Direct and one-transfer trains')}
                {modeItem('AGENT', <Bot className="w-4 h-4" />, 'AI travel agent', 'Ask in plain language')}
              </div>
            </div>

            <div>
              <SectionTitle>Appearance</SectionTitle>
              <div className="space-y-3">
                <Segmented
                  label="Mode"
                  options={[{ id: 'light', label: 'Light' }, { id: 'dark', label: 'Dark' }]}
                  value={isDark ? 'dark' : 'light'}
                  onChange={id => (id === 'dark') !== isDark && toggleTheme()}
                />
                <Segmented
                  label="Time format"
                  options={[{ id: '12', label: '12-hour' }, { id: '24', label: '24-hour' }]}
                  value={use12Hour ? '12' : '24'}
                  onChange={id => (id === '12') !== use12Hour && toggleTimeFormat()}
                />
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm" style={{ color: 'var(--ink)' }}>Accent</span>
                  <div className="flex items-center gap-1.5">
                    {ACCENT_PRESETS.map(p => {
                      const on = accentColor === p.value;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          title={p.label}
                          aria-label={`${p.label} accent`}
                          aria-pressed={on}
                          onClick={() => setAccentColor(p.id)}
                          className="w-6 h-6 rounded-full flex items-center justify-center transition"
                          style={{ backgroundColor: p.value, boxShadow: on ? `0 0 0 2px var(--card-bg), 0 0 0 4px ${p.value}` : 'none' }}
                        >
                          {on && <Check className="w-3.5 h-3.5 text-white" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  {UI_THEMES.map(t => {
                    const on = uiTheme === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setUiTheme(t.id)}
                        aria-pressed={on}
                        title={t.description}
                        className="flex items-center gap-2 p-2 rounded-xl border text-left transition"
                        style={{ borderColor: on ? 'var(--accent)' : 'var(--warm-border)' }}
                      >
                        <span className="flex -space-x-1 shrink-0">
                          {t.preview.map((c, i) => (
                            <span key={i} className="w-4 h-4 rounded-full border border-black/10" style={{ backgroundColor: c }} />
                          ))}
                        </span>
                        <span className="text-xs font-semibold" style={{ color: 'var(--ink)' }}>{t.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="pt-3 border-t flex items-center justify-between" style={{ borderColor: 'var(--warm-border)' }}>
              <button
                type="button"
                onClick={() => {
                  onOpenHowItWorks();
                  setOpen(false);
                }}
                className="inline-flex items-center gap-1.5 text-sm font-semibold"
                style={{ color: 'var(--ink)' }}
              >
                <Info className="w-4 h-4" style={{ color: 'var(--muted)' }} />
                How it works
              </button>
              <a
                href="https://www.irctc.co.in"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-sm font-semibold"
                style={{ color: 'var(--accent)' }}
              >
                Official IRCTC
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
