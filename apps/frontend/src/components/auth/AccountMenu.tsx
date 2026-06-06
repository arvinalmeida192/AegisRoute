import { useState } from 'react';
import clsx from 'clsx';
import { Button } from '@/components/ui';
import { useAuthStore } from '@/store/authSlice';
import { isFirebaseClientConfigured } from '@/lib/firebase';

export function AccountMenu() {
  const { user, profile, openAuthModal, logout, loading } = useAuthStore();
  const [open, setOpen] = useState(false);

  if (!isFirebaseClientConfigured()) return null;

  if (!user) {
    return (
      <Button size="sm" variant="ghost" className="w-full border border-aegis-border" onClick={openAuthModal}>
        Sign in
      </Button>
    );
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-3 py-2 rounded-lg border border-aegis-border bg-aegis-card hover:border-aegis-muted transition-colors"
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <span className="text-xs truncate">{profile?.email ?? user.email ?? 'Account'}</span>
        <span className="text-[10px] font-mono uppercase text-aegis-textMuted">{profile?.role ?? 'user'}</span>
      </button>
      {open && (
        <div className="absolute left-0 right-0 mt-1 rounded-lg border border-aegis-border bg-aegis-surface shadow-lg z-50 p-2 space-y-1" role="menu">
          <button
            type="button"
            className={clsx('w-full text-left px-3 py-2 rounded text-xs hover:bg-aegis-card text-aegis-text')}
            onClick={() => { setOpen(false); void logout(); }}
            disabled={loading}
          >
            Log out
          </button>
        </div>
      )}
    </div>
  );
}
