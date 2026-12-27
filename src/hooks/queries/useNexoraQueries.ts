'use client';

import { useEffect, useState } from 'react';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { apiClient } from '@/lib/api/client';
import {
  offlineStore,
  QuestionBankCachePayload,
} from '@/lib/storage/offline-db';
import {
  Course,
  CourseModule,
  NotificationItem,
  QuestionBankStats,
  Quiz,
  StudyMaterial,
} from '@/types';
import { QuestionBankQueryFilters, queryKeys } from '@/lib/query/query-keys';

export interface StudentDashboardPayload {
  stats: {
    enrolled_courses: number;
    pending_assignments: number;
    completed_assignments: number;
    upcoming_quizzes: number;
    attendance_percentage: number;
  };
  qb_stats?: QuestionBankStats | null;
  attendance_breakdown: Array<{ name: string; value: number }>;
  quiz_performance: Array<{
    title: string;
    obtained: number;
    max_marks: number;
    percentage: number;
  }>;
  course_progress: Array<{
    id: number;
    title: string;
    total_assignments: number;
    completed_assignments: number;
    progress_percentage: number;
  }>;
  recent_activities: Array<{ type: string; description: string; time: string }>;
}

export interface NotificationsPayload {
  notifications: NotificationItem[];
  unread_count: number;
}

export function useStudentDashboardQuery(
  userId?: number | null,
  courseId?: number | null
) {
  const [cachedSnapshot, setCachedSnapshot] =
    useState<StudentDashboardPayload | undefined>(undefined);

  useEffect(() => {
    let active = true;
    if (!userId) return;
    offlineStore
      .getDashboardSnapshot<StudentDashboardPayload>(
        userId,
        'student',
        courseId ?? 0
      )
      .then((snap) => {
        if (active && snap) setCachedSnapshot(snap);
      });
    return () => {
      active = false;
    };
  }, [userId, courseId]);

  return useQuery({
    queryKey: queryKeys.studentDashboard(userId || 0, courseId),
    enabled: Boolean(userId),
    staleTime: 45_000,
    placeholderData: cachedSnapshot,
    queryFn: async () => {
      const qs = courseId ? `?courseId=${courseId}` : '';
      const res = await apiClient.get<StudentDashboardPayload>(
        `/dashboard/student${qs}`
      );
      if (userId && res.data) {
        void offlineStore.saveDashboardSnapshot(
          userId,
          'student',
          courseId ?? 0,
          res.data as unknown as Record<string, unknown>
        );
      }
      return res.data!;
    },
  });
}

export interface TeacherDashboardPayload {
  course: {
    id: number;
    title: string;
    course_code: string;
    category: string | null;
    description: string | null;
    thumbnail_url: string | null;
    teacher_id: number;
  };
  stats: {
    total_courses: number;
    total_students: number;
    total_assignments: number;
    pending_submissions: number;
    evaluated_submissions: number;
    upcoming_quizzes: number;
    total_quizzes: number;
    total_modules: number;
    total_materials: number;
    attendance_rate: number;
    attendance_records: number;
    course_progress: number;
  };
  attendance_stats: {
    total: number;
    present: number;
    late: number;
    absent: number;
    rate: number;
  };
  attendance_chart: Array<{ name: string; value: number }>;
  course_progress: {
    total_modules: number;
    total_assignments: number;
    evaluated_submissions: number;
    total_submitted: number;
    total_expected_submissions: number;
    completion_percentage: number;
  };
  enrollment_stats: Array<{
    id: number;
    full_name: string;
    email: string;
    enrolled_at: string;
  }>;
  submission_stats: Array<{ title: string; pending: number; evaluated: number }>;
  course_performance: Array<{
    title: string;
    kind: string;
    avg_quiz_score: number;
    avg_assignment_score: number;
  }>;
  recent_activities: Array<{ type: string; description: string; time: string }>;
  upcoming_events: Array<{
    kind: string;
    id: number;
    title: string;
    event_time: string | null;
    meta: string;
  }>;
}

export function useTeacherDashboardQuery(
  userId?: number | null,
  courseId?: number | null
) {
  const [cachedSnapshot, setCachedSnapshot] =
    useState<TeacherDashboardPayload | undefined>(undefined);

  useEffect(() => {
    let active = true;
    if (!userId || !courseId) return;
    offlineStore
      .getDashboardSnapshot<TeacherDashboardPayload>(userId, 'teacher', courseId)
      .then((snap) => {
        if (active && snap) setCachedSnapshot(snap);
      });
    return () => {
      active = false;
    };
  }, [userId, courseId]);

  return useQuery({
    queryKey: queryKeys.teacherDashboard(userId || 0, courseId),
    enabled: Boolean(userId && courseId),
    staleTime: 45_000,
    placeholderData: cachedSnapshot,
    queryFn: async () => {
      const res = await apiClient.get<TeacherDashboardPayload>(
        `/teacher/courses/${courseId}/dashboard`
      );
      if (userId && courseId && res.data) {
        void offlineStore.saveDashboardSnapshot(
          userId,
          'teacher',
          courseId,
          res.data as unknown as Record<string, unknown>
        );
      }
      return res.data!;
    },
  });
}

export function useEnrolledCoursesQuery(userId?: number | null) {
  const [cached, setCached] = useState<Course[] | undefined>(undefined);

  useEffect(() => {
    let active = true;
    if (!userId) return;
    offlineStore.getCourses(userId, 'enrolled').then((list) => {
      if (active && list) setCached(list);
    });
    return () => {
      active = false;
    };
  }, [userId]);

  return useQuery({
    queryKey: queryKeys.enrolledCourses(userId || 0),
    enabled: Boolean(userId),
    staleTime: 2 * 60_000,
    placeholderData: cached,
    queryFn: async () => {
      const res = await apiClient.get<Course[]>('/courses/enrolled');
      const list = res.data || [];
      if (userId) {
        void offlineStore.saveCourses(userId, 'enrolled', list);
      }
      return list;
    },
  });
}

export function useCoursesQuery(
  userId?: number | null,
  role: string = 'student'
) {
  const [cached, setCached] = useState<Course[] | undefined>(undefined);

  useEffect(() => {
    let active = true;
    if (!userId) return;
    offlineStore.getCourses(userId, `catalog:${role}`).then((list) => {
      if (active && list) setCached(list);
    });
    return () => {
      active = false;
    };
  }, [userId, role]);

  return useQuery({
    queryKey: queryKeys.courses(userId || 0, role),
    enabled: Boolean(userId),
    staleTime: 2 * 60_000,
    placeholderData: cached,
    queryFn: async () => {
      const endpoint = role === 'teacher' ? '/teacher/courses' : '/courses';
      const res = await apiClient.get<Course[]>(endpoint);
      const list = res.data || [];
      if (userId) {
        void offlineStore.saveCourses(userId, `catalog:${role}`, list);
      }
      return list;
    },
  });
}

export function useCourseModulesQuery(
  userId?: number | null,
  courseId?: number | null
) {
  const [cached, setCached] = useState<CourseModule[] | undefined>(undefined);

  useEffect(() => {
    let active = true;
    if (!userId || !courseId) return;
    offlineStore.getCourseModules(userId, courseId).then((list) => {
      if (active && list) setCached(list);
    });
    return () => {
      active = false;
    };
  }, [userId, courseId]);

  return useQuery({
    queryKey: queryKeys.courseModules(userId || 0, courseId || 0),
    enabled: Boolean(userId && courseId),
    staleTime: 5 * 60_000,
    placeholderData: cached,
    queryFn: async () => {
      const res = await apiClient.get<CourseModule[]>(
        `/courses/${courseId}/modules`
      );
      const list = res.data || [];
      if (userId && courseId) {
        void offlineStore.saveCourseModules(userId, courseId, list);
      }
      return list;
    },
  });
}

export function useQuestionBankQuery(
  userId?: number | null,
  courseId?: number | null,
  filters: QuestionBankQueryFilters = {}
) {
  const normalizedHash = JSON.stringify({
    moduleId: filters.moduleId ? String(filters.moduleId) : '',
    filter: filters.filter || 'all',
    topic: filters.topic || '',
    search: (filters.search || '').trim(),
    page: filters.page || 1,
    limit: filters.limit || 8,
  });

  const [cached, setCached] =
    useState<QuestionBankCachePayload | undefined>(undefined);

  useEffect(() => {
    let active = true;
    if (!userId || !courseId) return;
    offlineStore
      .getQuestionBankPage(userId, courseId, normalizedHash)
      .then((pageData) => {
        if (active && pageData) setCached(pageData);
      });
    return () => {
      active = false;
    };
  }, [userId, courseId, normalizedHash]);

  return useQuery({
    queryKey: queryKeys.questionBank(userId || 0, courseId || 0, filters),
    enabled: Boolean(userId && courseId),
    staleTime: 60_000,
    placeholderData: (prev) => prev ?? cached ?? keepPreviousData(prev),
    queryFn: async () => {
      const params = new URLSearchParams({
        filter: filters.filter || 'all',
        page: String(filters.page || 1),
        limit: String(filters.limit || 8),
      });
      if (filters.moduleId) params.set('moduleId', String(filters.moduleId));
      if (filters.topic) params.set('topic', filters.topic);
      if (filters.search?.trim()) params.set('search', filters.search.trim());

      const res = await apiClient.get<QuestionBankCachePayload>(
        `/question-bank/${courseId}?${params.toString()}`
      );
      if (userId && courseId && res.data) {
        void offlineStore.saveQuestionBankPage(
          userId,
          courseId,
          normalizedHash,
          res.data
        );
      }
      return res.data!;
    },
  });
}

export function useMaterialsQuery(userId?: number | null) {
  const [cached, setCached] = useState<StudyMaterial[] | undefined>(undefined);

  useEffect(() => {
    let active = true;
    if (!userId) return;
    offlineStore.getMaterials(userId, 'all').then((list) => {
      if (active && list) setCached(list);
    });
    return () => {
      active = false;
    };
  }, [userId]);

  return useQuery({
    queryKey: queryKeys.materials(userId || 0),
    enabled: Boolean(userId),
    staleTime: 2 * 60_000,
    placeholderData: cached,
    queryFn: async () => {
      const res = await apiClient.get<StudyMaterial[]>('/materials');
      const list = res.data || [];
      if (userId) {
        void offlineStore.saveMaterials(userId, 'all', list);
      }
      return list;
    },
  });
}

export function useQuizzesQuery(userId?: number | null) {
  return useQuery({
    queryKey: queryKeys.quizzes(userId || 0),
    enabled: Boolean(userId),
    staleTime: 60_000,
    queryFn: async () => {
      const res = await apiClient.get<Quiz[]>('/quizzes');
      return res.data || [];
    },
  });
}

export function useNotificationsQuery(userId?: number | null) {
  return useQuery({
    queryKey: queryKeys.notifications(userId || 0),
    enabled: Boolean(userId),
    staleTime: 30_000,
    refetchInterval: 90_000,
    refetchIntervalInBackground: false,
    queryFn: async () => {
      const res = await apiClient.get<NotificationsPayload>('/notifications');
      return (
        res.data || {
          notifications: [],
          unread_count: 0,
        }
      );
    },
  });
}

export function useMarkNotificationReadMutation(userId?: number | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (notificationId: number) => {
      await apiClient.patch(`/notifications/${notificationId}/read`);
      return notificationId;
    },
    onMutate: async (notificationId) => {
      if (!userId) return;
      const key = queryKeys.notifications(userId);
      await queryClient.cancelQueries({ queryKey: key });
      const prev = queryClient.getQueryData<NotificationsPayload>(key);
      if (prev) {
        queryClient.setQueryData<NotificationsPayload>(key, {
          notifications: prev.notifications.map((n) =>
            n.id === notificationId ? { ...n, is_read: 1 } : n
          ),
          unread_count: Math.max(0, prev.unread_count - 1),
        });
      }
      return { prev };
    },
    onError: (_err, _id, ctx) => {
      if (userId && ctx?.prev) {
        queryClient.setQueryData(queryKeys.notifications(userId), ctx.prev);
      }
    },
  });
}

export function useMarkAllNotificationsReadMutation(userId?: number | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      await apiClient.patch('/notifications/read-all');
    },
    onMutate: async () => {
      if (!userId) return;
      const key = queryKeys.notifications(userId);
      await queryClient.cancelQueries({ queryKey: key });
      const prev = queryClient.getQueryData<NotificationsPayload>(key);
      if (prev) {
        queryClient.setQueryData<NotificationsPayload>(key, {
          notifications: prev.notifications.map((n) => ({ ...n, is_read: 1 })),
          unread_count: 0,
        });
      }
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (userId && ctx?.prev) {
        queryClient.setQueryData(queryKeys.notifications(userId), ctx.prev);
      }
    },
  });
}
