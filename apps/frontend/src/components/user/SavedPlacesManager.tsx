import { useState } from 'react';
import { Button } from '@/components/ui';
import { PanelSection, SectionHeader } from '@/components/layout/AppLayout';
import { useAuthStore } from '@/store/authSlice';
import { useUserStore } from '@/store/userSlice';

export function SavedPlacesManager() {
  const { user } = useAuthStore();
  const { savedPlaces, deleteSavedPlace, updateSavedPlace, loading } = useUserStore();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState('');

  if (!user) return null;

  return (
    <div>
      <SectionHeader title="Saved Places" subtitle="Your favorite locations" />
      <PanelSection className="space-y-2">
        {loading && savedPlaces.length === 0 && (
          <p className="text-[10px] text-aegis-textMuted font-mono">Loading saved places…</p>
        )}
        {!loading && savedPlaces.length === 0 && (
          <p className="text-xs text-aegis-textMuted">No saved places yet. Save a location from the search fields.</p>
        )}
        {savedPlaces.map((place) => (
          <div key={place.id} className="rounded-lg border border-aegis-border bg-aegis-card p-3 space-y-2">
            {editingId === place.id ? (
              <div className="flex gap-2">
                <input
                  value={editLabel}
                  onChange={(e) => setEditLabel(e.target.value)}
                  className="flex-1 px-2 py-1.5 rounded border border-aegis-border bg-aegis-surface text-xs text-aegis-text"
                  aria-label="Edit saved place label"
                />
                <Button
                  size="sm"
                  onClick={async () => {
                    await updateSavedPlace(place.id, { label: editLabel });
                    setEditingId(null);
                  }}
                >
                  Save
                </Button>
              </div>
            ) : (
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate">{place.label}</p>
                  <p className="text-[10px] text-aegis-textMuted truncate">{place.address}</p>
                </div>
                <div className="flex gap-1 flex-shrink-0">
                  <button
                    type="button"
                    className="text-[10px] text-aegis-accent"
                    onClick={() => { setEditingId(place.id); setEditLabel(place.label); }}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="text-[10px] text-risk-critical"
                    onClick={() => void deleteSavedPlace(place.id)}
                  >
                    Delete
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
      </PanelSection>
    </div>
  );
}
