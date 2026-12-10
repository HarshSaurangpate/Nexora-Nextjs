'use client';

import React, { useState } from 'react';
import { UserRole } from '@/types';
import ProtectedClientGuard from './ProtectedClientGuard';
import Sidebar from './Sidebar';
import Navbar from './Navbar';
import Footer from './Footer';

export default function PortalShell({
  role,
  children,
}: {
  role: UserRole;
  children: React.ReactNode;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <ProtectedClientGuard allowedRoles={[role]}>
      <div className="min-h-screen bg-slate-50 flex">
        <Sidebar
          role={role}
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
        />
        <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
          <Navbar onMenuClick={() => setSidebarOpen(true)} />
          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
            {children}
          </main>
          <Footer />
        </div>
      </div>
    </ProtectedClientGuard>
  );
}
