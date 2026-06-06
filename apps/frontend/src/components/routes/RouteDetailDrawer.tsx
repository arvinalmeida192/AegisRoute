import { useState } from 'react';
import clsx from 'clsx';
import { useRouteStore } from '@/store/routeSlice';
import { RouteSegment, FrsTier } from '@/types';
import { frsTierHex, formatDistance, frsDisplay100, ssDisplay100 } from '@/utils/riskUtils';

export function RouteDetailDrawer() {
  const { routes, selectedRouteId } = useRouteStore();
  const route = routes.find((r) => r.id === selectedRouteId);
  const [open, setOpen] = useState(false);

  if (!route) return null;

  return (
    <div className="border-t border-aegis-border">
      <button
        className="w-full flex items-center justify-between px-4 py-3 hover:bg-aegis-card/50 transition-colors"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="segment-table"
      >
        <span className="text-xs font-mono font-semibold text-aegis-textMuted uppercase tracking-widest">
          Segment Breakdown
        </span>
        <svg
          className={clsx('w-3.5 h-3.5 text-aegis-textMuted transition-transform', open && 'rotate-180')}
          fill="none" stroke="currentColor" viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div id="segment-table" className="px-2 pb-4 overflow-x-auto">
          <table className="w-full text-[11px] font-mono border-collapse" role="table" aria-label="Route segments">
            <thead>
              <tr className="text-aegis-textMuted border-b border-aegis-border">
                <th className="px-2 py-1.5 text-left font-semibold">#</th>
                <th className="px-2 py-1.5 text-left font-semibold">Name</th>
                <th className="px-2 py-1.5 text-right font-semibold">Dist</th>
                <th className="px-2 py-1.5 text-center font-semibold">FRS</th>
                <th className="px-2 py-1.5 text-center font-semibold">SS</th>
                <th className="px-2 py-1.5 text-center font-semibold">Risk</th>
              </tr>
            </thead>
            <tbody>
              {route.segments.map((seg) => (
                <SegmentRow key={seg.id} seg={seg} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function SegmentRow({ seg }: { seg: RouteSegment }) {
  const [hover, setHover] = useState(false);
  const hex = frsTierHex(seg.frs_tier);

  return (
    <tr
      className={clsx(
        'border-b border-aegis-border/40 transition-colors cursor-default',
        hover ? 'bg-aegis-card' : 'bg-transparent'
      )}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      title={buildTooltip(seg)}
    >
      <td className="px-2 py-1.5 text-aegis-textMuted">{seg.sequence}</td>
      <td className="px-2 py-1.5 text-aegis-text max-w-[100px] truncate">
        {seg.name ?? `Seg ${seg.sequence}`}
      </td>
      <td className="px-2 py-1.5 text-right text-aegis-textMuted">{formatDistance(seg.length_m)}</td>
      <td className="px-2 py-1.5 text-center" style={{ color: hex }}>
        {frsDisplay100(seg).toFixed(0)}
      </td>
      <td className="px-2 py-1.5 text-center text-aegis-textMuted">
        {Math.round(ssDisplay100(seg))}%
      </td>
      <td className="px-2 py-1.5 text-center">
        <span className={clsx(
          'inline-block px-1.5 py-0.5 rounded text-[9px] uppercase font-bold tracking-wider',
          tierBg(seg.frs_tier)
        )}>
          {seg.frs_tier}
        </span>
      </td>
    </tr>
  );
}

function tierBg(tier: FrsTier): string {
  switch (tier) {
    case 'low':      return 'bg-risk-low/20 text-risk-low';
    case 'moderate': return 'bg-risk-moderate/20 text-risk-moderate';
    case 'high':     return 'bg-risk-high/20 text-risk-high';
    case 'critical': return 'bg-risk-critical/20 text-risk-critical';
  }
}

function buildTooltip(seg: RouteSegment): string {
  const parts = [
    `FRS: ${frsDisplay100(seg).toFixed(0)}/100`,
    `SS: ${Math.round(ssDisplay100(seg))}%`,
    `Length: ${formatDistance(seg.length_m)}`,
  ];
  if (seg.tags?.length) parts.push(`Tags: ${seg.tags.join(', ')}`);
  if (seg.elevation) parts.push(`Elev Δ: ${seg.elevation.delta_m > 0 ? '+' : ''}${seg.elevation.delta_m}m`);
  return parts.join(' | ');
}
