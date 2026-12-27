export interface QuestionBankQueryFilters {
  moduleId?: string | number | null;
  filter?: 'all' | 'my' | 'others';
  topic?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export const queryKeys = {
  authSession: () => ['auth-session'] as const,
  studentDashboard: (userId: number, courseId?: number | null) =>
    ['student-dashboard', userId, courseId ?? null] as const,
  teacherDashboard: (userId: number, courseId?: number | null) =>
    ['teacher-dashboard', userId, courseId ?? null] as const,
  courses: (userId: number, role: string) =>
    ['courses', userId, role] as const,
  enrolledCourses: (userId: number) => ['enrolled-courses', userId] as const,
  courseDetails: (userId: number, courseId: number) =>
    ['course-details', userId, courseId] as const,
  courseModules: (userId: number, courseId: number) =>
    ['course-modules', userId, courseId] as const,
  courseSubjects: (userId: number, courseId: number) =>
    ['course-subjects', userId, courseId] as const,
  questionBank: (
    userId: number,
    courseId: number,
    filters: QuestionBankQueryFilters = {}
  ) =>
    [
      'question-bank',
      userId,
      courseId,
      {
        moduleId: filters.moduleId ? String(filters.moduleId) : '',
        filter: filters.filter || 'all',
        topic: filters.topic || '',
        search: (filters.search || '').trim(),
        page: filters.page || 1,
        limit: filters.limit || 8,
      },
    ] as const,
  notifications: (userId: number) => ['notifications', userId] as const,
  assignments: (userId: number, courseId?: number | string | null) =>
    ['assignments', userId, courseId ? String(courseId) : 'all'] as const,
  studentSubmissions: (userId: number, scope = 'all') =>
    ['student-submissions', userId, scope] as const,
  quizzes: (userId: number) => ['quizzes', userId] as const,
  materials: (userId: number, courseId?: number | string | null) =>
    ['materials', userId, courseId ? String(courseId) : 'all'] as const,
  attendance: (userId: number, courseId?: number | string | null) =>
    ['attendance', userId, courseId ? String(courseId) : 'all'] as const,
};
