'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import Loader from '@/components/common/Loader';

export default function HomePage() {
  const { isAuthenticated, user, loading, selectedCourse } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!isAuthenticated || !user) {
      router.replace('/login');
      return;
    }
    if (user.role === 'admin') {
      router.replace('/admin/teachers');
      return;
    }
    if (user.role === 'teacher') {
      router.replace(
        selectedCourse ? '/teacher/dashboard' : '/teacher/select-course'
      );
      return;
    }
    router.replace(
      selectedCourse ? '/student/dashboard' : '/student/select-course'
    );
  }, [loading, isAuthenticated, user, selectedCourse, router]);

  return <Loader fullScreen text="Loading EduSphere..." />;
}
