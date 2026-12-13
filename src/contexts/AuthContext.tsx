'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { apiClient } from '@/lib/api/client';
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
  const [user, setUser] = useState<User | null>(null);
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [loading, setLoading] = useState(true);

  const clearSession = useCallback(() => {
    setUser(null);
    setSelectedCourse(null);
  }, []);

  const selectCourse = useCallback(
    (course: Course) => {
      setSelectedCourse(course);
      if (user?.id && course && typeof window !== 'undefined') {
        window.localStorage.setItem(
          getCourseStorageKey(user.id),
          JSON.stringify(course)
        );
      }
    },
    [user]
  );

  const clearSelectedCourse = useCallback(() => {
    if (user?.id && typeof window !== 'undefined') {
      window.localStorage.removeItem(getCourseStorageKey(user.id));
      window.localStorage.removeItem(getLegacyCourseStorageKey(user.id));
    }
    setSelectedCourse(null);
  }, [user]);

  useEffect(() => {
    let active = true;
    const verifySession = async () => {
      try {
        const res = await apiClient.get<User>('/auth/me');
        if (active && res.success && res.data) {
          setUser(res.data);
          setSelectedCourse(readSavedCourse(res.data.id));
        } else if (active) {
          clearSession();
        }
      } catch {
        if (active) clearSession();
      } finally {
        if (active) setLoading(false);
      }
    };
    verifySession();
    return () => {
      active = false;
    };
  }, [clearSession]);

  const login = async (email: string, password: string) => {
    const res = await apiClient.post<{ user: User }>('/auth/login', {
      email,
      password,
    });
    if (res.success && res.data?.user) {
      const userData = res.data.user;
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(getCourseStorageKey(userData.id));
      }
      setUser(userData);
      setSelectedCourse(null);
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
      }
      setUser(userData);
      setSelectedCourse(null);
    }
    return res;
  };

  const logout = async () => {
    try {
      await apiClient.post('/auth/logout');
    } catch {
      // ignore network error on logout
    } finally {
      clearSession();
    }
  };

  const updateUser = (updatedUser: User) => {
    setUser(updatedUser);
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
