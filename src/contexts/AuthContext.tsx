'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api/client';
import { queryKeys } from '@/lib/query/query-keys';
import { clearBrowserSessionCaches } from '@/lib/storage/offline-db';
import { ApiResponse, Course, User } from '@/types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  isAuthenticated: boolean;
  selectedCourse: Course | null;
  selectCourse: (course: Course) => void;
  clearSelectedCourse: () => void;
  login: (
    email: string,
    password: string
  ) => Promise<ApiResponse<{ user: User }>>;
  register: (formData: Record<string, unknown>) => Promise<ApiResponse<{ user: User }>>;
  logout: () => Promise<void>;
  updateUser: (updatedUser: User) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const getCourseStorageKey = (userId?: number) =>
  userId ? `nexora_selected_course_${userId}` : 'nexora_selected_course';

const getLegacyCourseStorageKey = (userId?: number) =>
  userId ? `edusphere_selected_course_${userId}` : 'edusphere_selected_course';

const readSavedCourse = (userId?: number): Course | null => {
  if (!userId || typeof window === 'undefined') return null;
  try {
    const raw =
      window.localStorage.getItem(getCourseStorageKey(userId)) ||
      window.localStorage.getItem(getLegacyCourseStorageKey(userId));
    return raw ? (JSON.parse(raw) as Course) : null;
  } catch {
    return null;
  }
};

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [selectedCourseOverride, setSelectedCourseOverride] = useState<{
    userId: number;
    course: Course | null;
  } | null>(null);

  const authQuery = useQuery<User | null>({
    queryKey: queryKeys.authSession(),
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      try {
        const res = await apiClient.get<User>('/auth/me');
        if (res.success && res.data) {
          return res.data;
        }
        return null;
      } catch {
        return null;
      }
    },
  });

  const user = authQuery.data ?? null;
  const userId = user?.id;
  const loading = authQuery.isPending;

  const selectedCourse = useMemo(() => {
    if (!userId) return null;
    if (selectedCourseOverride && selectedCourseOverride.userId === userId) {
      return selectedCourseOverride.course;
    }
    return readSavedCourse(userId);
  }, [userId, selectedCourseOverride]);

  const selectCourse = useCallback(
    (course: Course) => {
      if (user?.id) {
        setSelectedCourseOverride({ userId: user.id, course });
        if (course && typeof window !== 'undefined') {
          window.localStorage.setItem(
            getCourseStorageKey(user.id),
            JSON.stringify(course)
          );
        }
      }
    },
    [user]
  );

  const clearSelectedCourse = useCallback(() => {
    if (user?.id) {
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(getCourseStorageKey(user.id));
        window.localStorage.removeItem(getLegacyCourseStorageKey(user.id));
      }
      setSelectedCourseOverride({ userId: user.id, course: null });
    } else {
      setSelectedCourseOverride(null);
    }
  }, [user]);

  const login = async (email: string, password: string) => {
    const res = await apiClient.post<{ user: User }>('/auth/login', {
      email,
      password,
    });
    if (res.success && res.data?.user) {
      const userData = res.data.user;
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(getCourseStorageKey(userData.id));
        window.localStorage.removeItem(getLegacyCourseStorageKey(userData.id));
      }
      queryClient.clear();
      await clearBrowserSessionCaches();
      setSelectedCourseOverride({ userId: userData.id, course: null });
      queryClient.setQueryData(queryKeys.authSession(), userData);
    }
    return res;
  };

  const register = async (formData: Record<string, unknown>) => {
    const res = await apiClient.post<{ user: User }>(
      '/auth/register',
      formData
    );
    if (res.success && res.data?.user) {
      const userData = res.data.user;
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(getCourseStorageKey(userData.id));
        window.localStorage.removeItem(getLegacyCourseStorageKey(userData.id));
      }
      queryClient.clear();
      await clearBrowserSessionCaches();
      setSelectedCourseOverride({ userId: userData.id, course: null });
      queryClient.setQueryData(queryKeys.authSession(), userData);
    }
    return res;
  };

  const logout = async () => {
    const previousUserId = user?.id;
    try {
      await apiClient.post('/auth/logout');
    } catch {
      // ignore network error on logout
    } finally {
      queryClient.clear();
      queryClient.setQueryData(queryKeys.authSession(), null);
      setSelectedCourseOverride(null);
      await clearBrowserSessionCaches(previousUserId);
    }
  };

  const updateUser = (updatedUser: User) => {
    queryClient.setQueryData(queryKeys.authSession(), updatedUser);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        selectedCourse,
        selectCourse,
        clearSelectedCourse,
        login,
        register,
        logout,
        updateUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
