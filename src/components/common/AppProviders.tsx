'use client';

import React from 'react';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { AuthProvider } from '@/contexts/AuthContext';
import { PwaProvider } from '@/components/pwa/PwaContext';
import OfflineIndicator from '@/components/pwa/OfflineIndicator';
import InstallPrompt from '@/components/pwa/InstallPrompt';
import InstallInstructions from '@/components/pwa/InstallInstructions';
import UpdateAvailable from '@/components/pwa/UpdateAvailable';

export default function AppProviders({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <PwaProvider>
      <AuthProvider>
        <OfflineIndicator />
        {children}
        <InstallPrompt />
        <InstallInstructions />
        <UpdateAvailable />
        <ToastContainer
          position="top-right"
          autoClose={3500}
          hideProgressBar={false}
          newestOnTop
          closeOnClick
          pauseOnHover
          theme="light"
        />
      </AuthProvider>
    </PwaProvider>
  );
}
