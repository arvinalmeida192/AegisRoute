import { useEffect } from 'react';
import {
  completeEmailSignInFromLink,
  getFirebaseAuth,
  isFirebaseClientConfigured,
  readEmailForSignIn,
} from '@/lib/firebase';
import { isSignInWithEmailLink } from 'firebase/auth';
import { Link, useNavigate } from '@/router';
import { Button } from '@/components/ui';

export function AuthFinishPage() {
  const navigate = useNavigate();

  useEffect(() => {
    if (!isFirebaseClientConfigured()) return;
    const auth = getFirebaseAuth();
    const link = window.location.href;
    if (!isSignInWithEmailLink(auth, link)) return;

    const email = readEmailForSignIn();
    if (!email) return;

    void completeEmailSignInFromLink(link, email).then(() => {
      navigate('/app', { replace: true });
    });
  }, [navigate]);

  return (
    <div className="min-h-screen bg-aegis-bg text-aegis-text flex items-center justify-center p-6">
      <div className="max-w-md w-full rounded-xl border border-aegis-border bg-aegis-surface p-6 space-y-4 text-center">
        <h1 className="text-lg font-semibold">Completing sign in…</h1>
        <p className="text-sm text-aegis-textMuted">
          If you are not redirected automatically, open the navigator to continue.
        </p>
        <Link to="/app">
          <Button>Open Navigator</Button>
        </Link>
      </div>
    </div>
  );
}
