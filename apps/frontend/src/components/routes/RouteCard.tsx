import clsx from 'clsx';
import { RouteResult } from '@/types';
import { Badge } from '@/components/ui';
import { IconStar } from '@/components/icons';
import { frsTierBadge, frsTierColor, formatDistance } from '@/utils/riskUtils';

interface RouteCardProps {
  route: RouteResult;
  selected: boolean;
  onSelect: (id: string) => void;
}

export function RouteCard({ route, selected, onSelect }: RouteCardProps) {
  const { summary } = route;
  const avgFrs100 = summary.avgFrs100 ?? summary.avgFrs * 100;
  const avgFrsNorm = summary.avgFrs > 1 ? summary.avgFrs / 100 : summary.avgFrs;

  return (
    <button
      onClick={() => onSelect(route.id)}
      className={clsx(
        'w-full text-left rounded-xl border transition-all p-4 space-y-3 group',
        selected
          ? 'bg-aegis-accent/10 border-aegis-accent shadow-md'
          : 'bg-aegis-card border-aegis-border hover:border-aegis-muted'
      )}
      aria-pressed={selected}
      aria-label={`Route ${route.rank}: ${formatDistance(route.distance_m)}`}
    >
      {/* Header row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className={clsx(
            'w-6 h-6 rounded-full text-[11px] font-bold font-mono flex items-center justify-center',
            selected ? 'bg-aegis-accent text-white' : 'bg-aegis-border text-aegis-textMuted'
          )}>
            {route.rank}
          </span>
          <span className="text-sm font-semibold text-aegis-text capitalize">
            {route.mode.replace('-', ' ')}
          </span>
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {route.recommended && (
            <Badge className="bg-aegis-accent/20 text-aegis-accent border-aegis-accent/30 gap-1">
              <IconStar className="w-3 h-3" />
              Best
            </Badge>
          )}
          <Badge className={frsTierBadge(summary.maxFrsTier)}>
            {summary.maxFrsTier}
          </Badge>
        </div>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-2 gap-2 text-xs">
        <Metric label="Distance" value={formatDistance(route.distance_m)} />
        <Metric
          label="Avg FRS"
          value={`${avgFrs100.toFixed(0)}/100`}
          valueClass={frsTierColor(summary.maxFrsTier)}
        />
        <Metric label="Avg Shade" value={`${Math.round(summary.avgSs * 100)}%`} />
        {route.confidencePct != null && (
          <Metric label="Confidence" value={`${route.confidencePct.toFixed(0)}%`} />
        )}
        {route.rerouteRecommendations && route.rerouteRecommendations.length > 0 && (
          <Metric label="Reroute" value="Recommended" valueClass="text-amber-400" />
        )}
      </div>

      {/* Risk bar */}
      <div className="space-y-1">
        <div className="flex justify-between text-[10px] text-aegis-textMuted font-mono">
          <span>Flood Risk</span>
          <span className={frsTierColor(summary.maxFrsTier)}>
            {summary.criticalSegmentCount > 0
              ? `${summary.criticalSegmentCount} critical seg${summary.criticalSegmentCount > 1 ? 's' : ''}`
              : 'No critical'}
          </span>
        </div>
        <div className="h-1.5 rounded-full bg-aegis-border overflow-hidden">
          <div
            className="h-full rounded-full transition-all"
            style={{
              width: `${Math.min(avgFrs100, 100)}%`,
              backgroundColor: getFrsBarColor(avgFrsNorm),
            }}
          />
        </div>
      </div>
    </button>
  );
}

function Metric({ label, value, valueClass }: { label: string; value: string; valueClass?: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[10px] text-aegis-textMuted font-mono uppercase tracking-wider">{label}</span>
      <span className={clsx('font-semibold text-aegis-text', valueClass)}>{value}</span>
    </div>
  );
}

function getFrsBarColor(frs: number): string {
  if (frs < 0.3) return '#22c55e';
  if (frs < 0.55) return '#f59e0b';
  if (frs < 0.75) return '#f97316';
  return '#ef4444';
}
