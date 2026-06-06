import { usePrefStore } from '@/store/prefSlice';
import { PanelSection, SectionHeader } from '@/components/layout/AppLayout';
import type { RoutingMode } from '@/types';

const MODE_DESCRIPTIONS: Record<RoutingMode, string> = {
  fastest: 'Prioritises travel time (80% time, 10% flood, 10% shade)',
  'flood-safe': 'Avoids flood-prone segments (70% flood, 20% time, 10% shade)',
  shaded: 'Maximises shade coverage (70% shade, 20% time, 10% flood)',
  balanced: 'Equal weight across time, flood safety, and shade (35% each)',
};

export function PreferenceControls() {
  const { mode, maxRoutes, setMaxRoutes, avoidHighways, setAvoidHighways } = usePrefStore();

  return (
    <div>
      <SectionHeader title="Preferences" />
      <PanelSection className="space-y-5">
        <div className="space-y-1.5">
          <p className="text-[10px] text-aegis-textMuted font-mono uppercase tracking-wider">
            Ranking preset
          </p>
          <p className="text-xs text-aegis-text leading-relaxed">
            {MODE_DESCRIPTIONS[mode]}
          </p>
          <p className="text-[10px] text-aegis-textMuted">
            Weights are set by the selected mode above. Change mode in the sidebar to adjust priorities.
          </p>
        </div>

        <div className="flex items-center justify-between gap-3">
          <label className="text-[11px] font-mono text-aegis-textMuted uppercase tracking-wider flex-shrink-0">
            Max Routes
          </label>
          <select
            value={maxRoutes}
            onChange={(e) => setMaxRoutes(parseInt(e.target.value, 10))}
            className="bg-aegis-card border border-aegis-border rounded-lg px-2 py-1 text-xs text-aegis-text focus:outline-none focus:border-aegis-accent"
            aria-label="Maximum number of routes"
          >
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </div>

        <label className="flex items-center justify-between gap-3 cursor-pointer">
          <span className="text-[11px] font-mono text-aegis-textMuted uppercase tracking-wider">
            Avoid Highways
          </span>
          <button
            role="switch"
            aria-checked={avoidHighways}
            onClick={() => setAvoidHighways(!avoidHighways)}
            className={`w-8 h-4 rounded-full transition-colors relative flex-shrink-0 ${
              avoidHighways ? 'bg-aegis-accent' : 'bg-aegis-border'
            }`}
            aria-label="Toggle avoid highways"
          >
            <span
              className={`absolute top-0.5 w-3 h-3 rounded-full bg-white transition-all ${
                avoidHighways ? 'left-4' : 'left-0.5'
              }`}
            />
          </button>
        </label>
      </PanelSection>
    </div>
  );
}
