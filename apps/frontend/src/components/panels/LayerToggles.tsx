import clsx from 'clsx';
import { useMapStore } from '@/store/mapSlice';
import { MapLayerId } from '@/types';
import { PanelSection, SectionHeader } from '@/components/layout/AppLayout';
import { IconPin, IconRoute, IconTree, IconWave } from '@/components/icons';

const LAYERS: {
  id: MapLayerId;
  label: string;
  Icon: typeof IconWave;
  description: string;
}[] = [
  { id: 'flood', label: 'Flood Risk (FRS)', Icon: IconWave, description: 'Flood risk score overlay on segments' },
  { id: 'shade', label: 'Shade Score (SS)', Icon: IconTree, description: 'Tree and structure shade overlay' },
  { id: 'segments', label: 'Route Lines', Icon: IconRoute, description: 'Route polylines on map' },
  { id: 'markers', label: 'Markers', Icon: IconPin, description: 'Origin and destination pins' },
];

export function LayerToggles() {
  const { layers, toggleLayer } = useMapStore();

  return (
    <div>
      <SectionHeader title="Map Layers" />
      <PanelSection>
        <div className="space-y-2">
          {LAYERS.map(({ id, label, Icon, description }) => {
            const active = layers[id];
            return (
              <button
                key={id}
                onClick={() => toggleLayer(id)}
                className={clsx(
                  'w-full flex items-center gap-3 px-3 py-2.5 rounded-lg border text-left transition-all',
                  active
                    ? 'bg-aegis-accent/10 border-aegis-accent/40 text-aegis-text'
                    : 'bg-aegis-card border-aegis-border text-aegis-textMuted hover:border-aegis-muted'
                )}
                aria-pressed={active}
                aria-label={`Toggle ${label} layer`}
              >
                <Icon className="w-4 h-4 flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-medium">{label}</div>
                  <div className="text-[10px] text-aegis-textMuted truncate">{description}</div>
                </div>
                <div className={clsx(
                  'w-8 h-4 rounded-full transition-colors relative flex-shrink-0',
                  active ? 'bg-aegis-accent' : 'bg-aegis-border'
                )}>
                  <div className={clsx(
                    'absolute top-0.5 w-3 h-3 rounded-full bg-white transition-all',
                    active ? 'left-4' : 'left-0.5'
                  )} />
                </div>
              </button>
            );
          })}
        </div>
      </PanelSection>
    </div>
  );
}
