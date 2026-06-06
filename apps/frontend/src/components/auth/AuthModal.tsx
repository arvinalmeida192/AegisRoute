import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { Button } from '@/components/ui';
import { useAuthStore } from '@/store/authSlice';
import { isFirebaseClientConfigured } from '@/lib/firebase';

type Step = 'choose' | 'email' | 'sent';

export function AuthModal() {
  const { authModalOpen, closeAuthModal, loginWithGoogle, sendEmailCode, loading, error } =
    useAuthStore();
  const [step, setStep] = useState<Step>('choose');
  const [email, setEmail] = useState('');

  useEffect(() => {
    if (!authModalOpen) {
      setStep('choose');
      setEmail('');
    }
  }, [authModalOpen]);

  if (!authModalOpen || !isFirebaseClientConfigured()) return null;

  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/60" role="dialog" aria-modal="true" aria-labelledby="auth-modal-title">
      <div className="w-full max-w-md rounded-xl border border-aegis-border bg-aegis-surface shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-aegis-border">
          <h2 id="auth-modal-title" className="text-sm font-semibold">Sign in to AegisRoute</h2>
          <button
            type="button"
            onClick={closeAuthModal}
            className="text-aegis-textMuted hover:text-aegis-text text-xs"
            aria-label="Close sign in dialog"
          >
            Close
          </button>
        </div>

        <div className="p-5 space-y-4">
          {step === 'choose' && (
            <>
              <p className="text-xs text-aegis-textMuted leading-relaxed">
                Save places, sync across devices, and access personalized search.
              </p>
              <Button className="w-full" onClick={() => void loginWithGoogle()} loading={loading}>
                Continue with Google
              </Button>
              <Button variant="ghost" className="w-full border border-aegis-border" onClick={() => setStep('email')}>
                Continue with Email
              </Button>
            </>
          )}

          {step === 'email' && (
            <>
              <p className="text-xs text-aegis-textMuted">
                We will email you a secure sign-in link. Open the link on this device to complete sign-in.
              </p>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3 py-2.5 rounded-lg text-sm bg-aegis-card border border-aegis-border text-aegis-text outline-none focus:border-aegis-accent"
                aria-label="Email address"
              />
              <Button
                className="w-full"
                loading={loading}
                disabled={!email.trim()}
                onClick={async () => {
                  await sendEmailCode(email);
                  setStep('sent');
                }}
              >
                Send sign-in link
              </Button>
              <button type="button" className="text-xs text-aegis-textMuted hover:text-aegis-text" onClick={() => setStep('choose')}>
                Back
              </button>
            </>
          )}

          {step === 'sent' && (
            <>
              <p className="text-xs text-aegis-textMuted leading-relaxed">
                Check your inbox at <span className="text-aegis-text">{email}</span> and click the sign-in link.
                The link opens this app and completes authentication automatically.
              </p>
              <Button variant="ghost" className="w-full border border-aegis-border" onClick={closeAuthModal}>
                Close
              </Button>
              <button
                type="button"
                className="text-xs text-aegis-textMuted hover:text-aegis-text"
                onClick={async () => {
                  await sendEmailCode(email);
                }}
              >
                Resend link
              </button>
            </>
          )}

          {error && (
            <p className={clsx('text-xs font-mono text-risk-critical')} role="alert">{error}</p>
          )}
        </div>
      </div>
    </div>
  );
}
