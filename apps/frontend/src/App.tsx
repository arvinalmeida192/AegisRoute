import { useEffect, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from '@/router';
import { AuthModal } from '@/components/auth/AuthModal';
import { LandingPage } from '@/pages/LandingPage';
import { MapAppPage } from '@/pages/MapAppPage';
import { AuthFinishPage } from '@/pages/AuthFinishPage';
import { useAuthStore } from '@/store/authSlice';
import { setAuthTokenProvider } from '@/services/api/client';
import { isFirebaseClientConfigured } from '@/lib/firebase';

function AuthBootstrap({ children }: { children: ReactNode }) {
  const initialize = useAuthStore((s) => s.initialize);
  const getToken = useAuthStore((s) => s.getToken);
  const initialized = useAuthStore((s) => s.initialized);
  const firebaseConfigured = isFirebaseClientConfigured();

  useEffect(() => {
    if (firebaseConfigured) {
      setAuthTokenProvider((forceRefresh) => getToken(forceRefresh));
    } else {
      setAuthTokenProvider(null);
    }
    return initialize();
  }, [initialize, getToken, firebaseConfigured]);

  if (firebaseConfigured && !initialized) {
    return (
      <div className="min-h-screen bg-aegis-bg flex items-center justify-center">
        <p className="text-sm text-aegis-textMuted font-mono">Restoring session…</p>
      </div>
    );
  }

  return (
    <>
      {children}
      <AuthModal />
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthBootstrap>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/app" element={<MapAppPage />} />
          <Route path="/auth/finish" element={<AuthFinishPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthBootstrap>
    </BrowserRouter>
  );
}
