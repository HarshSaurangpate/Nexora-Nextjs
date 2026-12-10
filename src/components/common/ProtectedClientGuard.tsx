'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { UserRole } from '@/types';
import Loader from './Loader';

export default function ProtectedClientGuard({
  children,
  allowedRoles = [],
}: {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
}) {
  const { isAuthenticated, user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!isAuthenticated || !user) {
      router.replace('/login');
      return;
    }
    if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
      const target =
        user.role === 'teacher' ? '/teacher/dashboard' : '/student/dashboard';
      router.replace(target);
    }
  }, [loading, isAuthenticated, user, allowedRoles, router]);

  if (loading || !isAuthenticated || !user) {
    return <Loader fullScreen text="Verifying session..." />;
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    return <Loader fullScreen text="Redirecting..." />;
  }

  return <>{children}</>;
}
