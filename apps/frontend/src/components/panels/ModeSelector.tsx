import clsx from 'clsx';
import { usePrefStore } from '@/store/prefSlice';
import { RoutingMode } from '@/types';
import { PanelSection, SectionHeader } from '@/components/layout/AppLayout';
import { IconBolt, IconLeaf, IconScale, IconShield } from '@/components/icons';

const MODES: {
  id: RoutingMode;
  label: string;
  Icon: typeof IconBolt;
  hint: string;
}[] = [
  { id: 'fastest', label: 'Fastest', Icon: IconBolt, hint: 'Minimise travel time' },
  { id: 'flood-safe', label: 'Flood Safe', Icon: IconShield, hint: 'Avoid flood-prone areas' },
  { id: 'shaded', label: 'Shaded', Icon: IconLeaf, hint: 'Maximise shade cover' },
  { id: 'balanced', label: 'Balanced', Icon: IconScale, hint: 'Blend time, flood & shade' },
];

export function ModeSelector() {
  const { mode, setMode } = usePrefStore();

  return (
    <div>
      <SectionHeader title="Routing Mode" />
      <PanelSection>
        <div className="grid grid-cols-2 gap-2">
          {MODES.map(({ id, label, Icon, hint }) => {
            const active = mode === id;
            return (
              <button
                key={id}
                onClick={() => setMode(id)}
                className={clsx(
                  'flex flex-col items-start gap-1 px-3 py-3 rounded-lg border text-left transition-all',
                  active
                    ? 'bg-aegis-accent/15 border-aegis-accent text-aegis-text shadow-sm'
                    : 'bg-aegis-card border-aegis-border text-aegis-textMuted hover:border-aegis-muted'
                )}
                aria-pressed={active}
                aria-label={`${label} mode: ${hint}`}
              >
                <Icon className="w-4 h-4" />
                <span className="text-xs font-semibold">{label}</span>
                <span className="text-[10px] text-aegis-textMuted leading-tight">{hint}</span>
              </button>
            );
          })}
        </div>
      </PanelSection>
    </div>
  );
}
