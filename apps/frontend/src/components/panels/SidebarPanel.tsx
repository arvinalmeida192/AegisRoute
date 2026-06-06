import { Link } from '@/router';
import { Divider } from '@/components/ui';
import { AegisLogo } from '@/components/brand/AegisLogo';
import { AccountMenu } from '@/components/auth/AccountMenu';
import { SearchPanel } from './SearchPanel';
import { SearchCTA } from './SearchCTA';
import { ModeSelector } from './ModeSelector';
import { PreferenceControls } from './PreferenceControls';
import { LayerToggles } from './LayerToggles';
import { SavedPlacesManager } from '@/components/user/SavedPlacesManager';

export function SidebarPanel() {
  return (
    <div className="flex flex-col min-h-full pb-6 text-aegis-text">
      <div className="px-4 pt-4 pb-2 border-b border-aegis-border space-y-3">
        <Link to="/" className="inline-flex hover:opacity-90 transition-opacity" aria-label="Back to home">
          <AegisLogo size="sm" />
        </Link>
        <AccountMenu />
      </div>

      <SearchPanel />
      <Divider />
      <SearchCTA />
      <Divider />
      <ModeSelector />
      <Divider />
      <PreferenceControls />
      <Divider />
      <LayerToggles />
      <Divider />
      <SavedPlacesManager />
    </div>
  );
}
