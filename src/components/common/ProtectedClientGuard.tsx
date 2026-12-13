'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { UserRole } from '@/types';
import Loader from './Loader';

function getRoleRedirectTarget(role: UserRole): string {
  if (role === 'admin') return '/admin/teachers';
  if (role === 'teacher') return '/teacher/dashboard';
  return '/student/dashboard';
}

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
    if (user.account_status && user.account_status !== 'ACTIVE') {
      router.replace('/login');
      return;
    }
    if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
      router.replace(getRoleRedirectTarget(user.role));
    }
  }, [loading, isAuthenticated, user, allowedRoles, router]);

  if (
    loading ||
    !isAuthenticated ||
    !user ||
    (user.account_status && user.account_status !== 'ACTIVE')
  ) {
    return <Loader fullScreen text="Verifying session..." />;
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    return <Loader fullScreen text="Redirecting..." />;
  }

  return <>{children}</>;
}
