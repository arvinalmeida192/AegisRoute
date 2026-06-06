import React, { useState } from 'react';
import clsx from 'clsx';

interface LayoutProps {
  sidebar: React.ReactNode;
  map: React.ReactNode;
  panel: React.ReactNode;
}

export function AppLayout({ sidebar, map, panel }: LayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [panelOpen, setPanelOpen] = useState(true);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-aegis-bg font-sans text-aegis-text">
      {/* ─── Sidebar ─────────────────────────────────────────────────── */}
      <aside
        className={clsx(
          'relative flex flex-col flex-shrink-0 border-r border-aegis-border bg-aegis-surface text-aegis-text transition-all duration-300 z-20',
          sidebarOpen ? 'w-72' : 'w-0 overflow-hidden'
        )}
        aria-label="Route search panel"
      >
        <div className="flex-1 overflow-y-auto">{sidebar}</div>
        <button
          className="absolute -right-3 top-1/2 -translate-y-1/2 z-30 flex h-6 w-6 items-center justify-center rounded-full bg-aegis-card border border-aegis-border text-aegis-textMuted hover:text-aegis-text transition-colors shadow-md"
          onClick={() => setSidebarOpen((v) => !v)}
          aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
        >
          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d={sidebarOpen ? 'M15 19l-7-7 7-7' : 'M9 5l7 7-7 7'} />
          </svg>
        </button>
      </aside>

      {/* ─── Map Canvas ──────────────────────────────────────────────── */}
      <main className="relative flex-1 min-w-0" aria-label="Map canvas">
        {map}
        {/* Mobile sidebar toggle */}
        {!sidebarOpen && (
          <button
            className="absolute top-4 left-4 z-30 flex items-center gap-1.5 px-3 py-2 rounded-lg bg-aegis-surface border border-aegis-border text-xs text-aegis-text shadow-lg lg:hidden"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open search panel"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h7" />
            </svg>
            Search
          </button>
        )}
      </main>

      {/* ─── Route Panel ─────────────────────────────────────────────── */}
      <aside
        className={clsx(
          'relative flex flex-col flex-shrink-0 border-l border-aegis-border bg-aegis-surface text-aegis-text transition-all duration-300 z-20',
          panelOpen ? 'w-80' : 'w-0 overflow-hidden'
        )}
        aria-label="Route results panel"
      >
        <div className="flex-1 overflow-y-auto">{panel}</div>
        <button
          className="absolute -left-3 top-1/2 -translate-y-1/2 z-30 flex h-6 w-6 items-center justify-center rounded-full bg-aegis-card border border-aegis-border text-aegis-textMuted hover:text-aegis-text transition-colors shadow-md"
          onClick={() => setPanelOpen((v) => !v)}
          aria-label={panelOpen ? 'Collapse route panel' : 'Expand route panel'}
        >
          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d={panelOpen ? 'M9 5l7 7-7 7' : 'M15 19l-7-7 7-7'} />
          </svg>
        </button>
      </aside>
    </div>
  );
}

// ─── Section Header ───────────────────────────────────────────────────────────

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}

export function SectionHeader({ title, subtitle, action }: SectionHeaderProps) {
  return (
    <div className="flex items-start justify-between px-4 pt-5 pb-3">
      <div>
        <h2 className="text-xs font-mono font-semibold tracking-widest text-aegis-textMuted uppercase">
          {title}
        </h2>
        {subtitle && <p className="text-[11px] text-aegis-textMuted/70 mt-0.5">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

// ─── Panel Section ────────────────────────────────────────────────────────────

interface PanelSectionProps {
  children: React.ReactNode;
  className?: string;
}

export function PanelSection({ children, className }: PanelSectionProps) {
  return (
    <div className={clsx('px-4 pb-4', className)}>
      {children}
    </div>
  );
}
