import { Link } from '@/router';
import clsx from 'clsx';
import { AegisLogo } from '@/components/brand/AegisLogo';
import { Button } from '@/components/ui';
import { useAuthStore } from '@/store/authSlice';
import { isFirebaseClientConfigured } from '@/lib/firebase';
import {
  IconBolt,
  IconChart,
  IconCompass,
  IconLayers,
  IconLeaf,
  IconRoute,
  IconShield,
  IconThermometer,
  IconWave,
} from '@/components/icons';

const FEATURES = [
  {
    icon: IconShield,
    title: 'Flood-safe routing',
    description:
      'Routes are scored with Flood Risk Score (FRS) using flood-zone overlap, rainfall, and elevation so you avoid high-risk segments.',
    accent: 'text-risk-high',
  },
  {
    icon: IconLeaf,
    title: 'Shade-aware paths',
    description:
      'Shade Score (SS) ranks routes by canopy cover and shadow analysis — better comfort during heat and sun exposure.',
    accent: 'text-risk-low',
  },
  {
    icon: IconBolt,
    title: 'Adaptive routing modes',
    description:
      'Choose fastest, flood-safe, shaded, or balanced modes. Each mode applies a fixed ranking preset on the server.',
    accent: 'text-aegis-accent',
  },
  {
    icon: IconChart,
    title: 'Composite route ranking',
    description:
      'Multiple candidates are computed, environmentally enriched, and ranked — not just shortest distance.',
    accent: 'text-aegis-text',
  },
  {
    icon: IconLayers,
    title: 'Interactive map layers',
    description:
      'Visualize FRS and SS on route segments, toggle markers, and inspect per-segment breakdowns on the map.',
    accent: 'text-aegis-text',
  },
  {
    icon: IconCompass,
    title: 'Place search and GPS',
    description:
      'Set origin and destination by place name, address, coordinates, or your current location with geocoded autocomplete.',
    accent: 'text-aegis-text',
  },
] as const;

const MODES = [
  { label: 'Fastest', detail: 'Minimise travel time' },
  { label: 'Flood Safe', detail: 'Avoid flood-prone areas' },
  { label: 'Shaded', detail: 'Maximise shade cover' },
  { label: 'Balanced', detail: 'Blend time, flood and shade' },
] as const;

const SIGNALS = [
  { icon: IconWave, label: 'Flood zones' },
  { icon: IconThermometer, label: 'Weather' },
  { icon: IconLeaf, label: 'Canopy and shadow' },
  { icon: IconRoute, label: 'Street network' },
] as const;

export function LandingPage() {
  const openAuthModal = useAuthStore((s) => s.openAuthModal);
  const firebaseConfigured = isFirebaseClientConfigured();

  return (
    <div className="min-h-screen bg-aegis-bg text-aegis-text">
      <header className="border-b border-aegis-border bg-aegis-surface/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link to="/" className="hover:opacity-90 transition-opacity" aria-label="AegisRoute home">
            <AegisLogo size="sm" />
          </Link>
          <nav className="hidden sm:flex items-center gap-8 text-xs font-mono uppercase tracking-wider text-aegis-textMuted">
            <a href="#features" className="hover:text-aegis-text transition-colors">Features</a>
            <a href="#modes" className="hover:text-aegis-text transition-colors">Modes</a>
            <a href="#pipeline" className="hover:text-aegis-text transition-colors">How it works</a>
          </nav>
          <div className="flex items-center gap-3">
            {firebaseConfigured && (
              <Button size="sm" variant="ghost" className="border border-aegis-border" onClick={openAuthModal}>
                Sign in
              </Button>
            )}
            <Link to="/app">
              <Button size="sm">Open Navigator</Button>
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden border-b border-aegis-border">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(33,136,255,0.12)_0%,_transparent_60%)]" />
          <div className="max-w-6xl mx-auto px-6 py-20 md:py-28 relative">
            <div className="max-w-3xl">
              <p className="text-xs font-mono uppercase tracking-[0.2em] text-aegis-accent mb-4">
                Environmental intelligence navigation
              </p>
              <h1 className="text-4xl md:text-5xl font-bold tracking-tight leading-tight mb-6">
                Routes built for safety, shade, and survivability — not just speed.
              </h1>
              <p className="text-lg text-aegis-textMuted leading-relaxed mb-10 max-w-2xl">
                AegisRoute computes and ranks paths using flood risk, shade cover, weather,
                and urban resilience signals. Navigate with awareness of the environment around you.
              </p>
              <div className="flex flex-wrap gap-4">
                <Link to="/app">
                  <Button size="lg">Start routing</Button>
                </Link>
                <a href="#features">
                  <Button variant="ghost" size="lg" className="border border-aegis-border">
                    Explore features
                  </Button>
                </a>
              </div>
            </div>

            <div className="mt-16 grid grid-cols-2 md:grid-cols-4 gap-4">
              {SIGNALS.map(({ icon: Icon, label }) => (
                <div
                  key={label}
                  className="flex items-center gap-3 rounded-xl border border-aegis-border bg-aegis-card/60 px-4 py-3"
                >
                  <Icon className="w-5 h-5 text-aegis-accent" />
                  <span className="text-xs font-mono text-aegis-textMuted uppercase tracking-wide">{label}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="features" className="max-w-6xl mx-auto px-6 py-20">
          <div className="mb-12">
            <h2 className="text-2xl font-bold mb-3">Platform features</h2>
            <p className="text-aegis-textMuted max-w-2xl">
              Everything you need for climate-aware navigation in one map-first workspace.
            </p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURES.map(({ icon: Icon, title, description, accent }) => (
              <article
                key={title}
                className="rounded-xl border border-aegis-border bg-aegis-card p-6 hover:border-aegis-muted transition-colors"
              >
                <div className={clsx('mb-4 w-10 h-10 rounded-lg bg-aegis-surface border border-aegis-border flex items-center justify-center', accent)}>
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-base font-semibold mb-2">{title}</h3>
                <p className="text-sm text-aegis-textMuted leading-relaxed">{description}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="modes" className="border-y border-aegis-border bg-aegis-surface">
          <div className="max-w-6xl mx-auto px-6 py-20">
            <div className="grid lg:grid-cols-2 gap-12 items-center">
              <div>
                <h2 className="text-2xl font-bold mb-3">Routing modes</h2>
                <p className="text-aegis-textMuted mb-8 leading-relaxed">
                  Pick a preference profile for walking, cycling, or driving. Each mode
                  reweights flood safety, shade, and travel time to match your priority.
                </p>
                <ul className="space-y-4">
                  {MODES.map(({ label, detail }) => (
                    <li key={label} className="flex items-start gap-3">
                      <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-aegis-accent flex-shrink-0" />
                      <div>
                        <span className="text-sm font-semibold">{label}</span>
                        <p className="text-xs text-aegis-textMuted mt-0.5">{detail}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-xl border border-aegis-border bg-aegis-card p-6 space-y-4">
                <p className="text-xs font-mono uppercase tracking-widest text-aegis-textMuted">Route card preview</p>
                <div className="rounded-lg border border-aegis-accent/40 bg-aegis-accent/10 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold capitalize">Balanced</span>
                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full border border-aegis-accent/30 bg-aegis-accent/20 text-aegis-accent">
                      Recommended
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <p className="text-aegis-textMuted font-mono uppercase text-[10px]">Distance</p>
                      <p className="font-semibold">4.2 km</p>
                    </div>
                    <div>
                      <p className="text-aegis-textMuted font-mono uppercase text-[10px]">Avg FRS</p>
                      <p className="font-semibold text-risk-moderate">32/100</p>
                    </div>
                    <div>
                      <p className="text-aegis-textMuted font-mono uppercase text-[10px]">Avg Shade</p>
                      <p className="font-semibold text-risk-low">68%</p>
                    </div>
                    <div>
                      <p className="text-aegis-textMuted font-mono uppercase text-[10px]">Confidence</p>
                      <p className="font-semibold">91%</p>
                    </div>
                  </div>
                  <div className="h-1.5 rounded-full bg-aegis-border overflow-hidden">
                    <div className="h-full w-[32%] rounded-full bg-risk-moderate" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="pipeline" className="max-w-6xl mx-auto px-6 py-20">
          <h2 className="text-2xl font-bold mb-3">How it works</h2>
          <p className="text-aegis-textMuted mb-12 max-w-2xl">
            Every search runs the full environmental pipeline — real scoring, real data, ranked results.
          </p>
          <ol className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              'Fetch street routes from OSRM',
              'Acquire weather and flood overlap',
              'Score segments with FRS and SS',
              'Rank, persist, and render on map',
            ].map((step, i) => (
              <li key={step} className="relative rounded-xl border border-aegis-border bg-aegis-card p-5">
                <span className="text-xs font-mono text-aegis-accent font-bold mb-3 block">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <p className="text-sm font-medium leading-snug">{step}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="border-t border-aegis-border bg-aegis-surface">
          <div className="max-w-6xl mx-auto px-6 py-16 text-center">
            <h2 className="text-2xl font-bold mb-4">Ready to navigate smarter?</h2>
            <p className="text-aegis-textMuted mb-8 max-w-xl mx-auto">
              Open the navigator, set your origin and destination, and compare environmentally ranked routes.
            </p>
            <Link to="/app">
              <Button size="lg">Open Navigator</Button>
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-aegis-border py-8">
        <div className="max-w-6xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <AegisLogo size="sm" />
          <p className="text-xs text-aegis-textMuted font-mono">
            Environmental intelligence for adaptive navigation
          </p>
        </div>
      </footer>
    </div>
  );
}
