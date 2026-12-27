'use client';

import React, { useEffect, useState } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { AuthProvider } from '@/contexts/AuthContext';
import { ThemeProvider, useNexoraTheme } from '@/contexts/ThemeContext';
import { PwaProvider } from '@/components/pwa/PwaContext';
import OfflineIndicator from '@/components/pwa/OfflineIndicator';
import InstallPrompt from '@/components/pwa/InstallPrompt';
import InstallInstructions from '@/components/pwa/InstallInstructions';
import UpdateAvailable from '@/components/pwa/UpdateAvailable';
import { createQueryClient } from '@/lib/query/query-client';
import { offlineStore } from '@/lib/storage/offline-db';

function ProvidersInner({ children }: { children: React.ReactNode }) {
  const { isDark } = useNexoraTheme();
  const [isMobileViewport, setIsMobileViewport] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)');
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  return (
    <PwaProvider>
      <AuthProvider>
        <OfflineIndicator />
        {children}
        <InstallPrompt />
        <InstallInstructions />
        <UpdateAvailable />
        <ToastContainer
          position={isMobileViewport ? 'bottom-center' : 'top-right'}
          autoClose={3500}
          hideProgressBar={false}
          newestOnTop
          closeOnClick
          pauseOnHover
          theme={isDark ? 'dark' : 'light'}
          toastClassName="!rounded-xl !text-sm !mx-3 sm:!mx-0 !border !border-[var(--nx-border)]"
        />
      </AuthProvider>
    </PwaProvider>
  );
}

export default function AppProviders({
  children,
}: {
  children: React.ReactNode;
}) {
  const [queryClient] = useState(() => createQueryClient());

  useEffect(() => {
    void offlineStore.purgeExpired();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <ProvidersInner>{children}</ProvidersInner>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
