import { AppError } from '@/lib/api/error-handler';
import { courseRepository } from '@/features/courses/course.repository';
import { dashboardRepository } from './dashboard.repository';

export const dashboardService = {
  async getTeacherDashboard(teacherId: number, courseId?: number) {
    if (courseId) {
      return this.getTeacherCourseDashboard(teacherId, courseId);
    }
    return dashboardRepository.getTeacherDashboardData(teacherId);
  },

  async getTeacherCourseDashboard(teacherId: number, courseId: number) {
    const course = await courseRepository.findById(courseId);
    if (!course) {
      throw new AppError('Course not found', 404);
    }
    const assigned = await courseRepository.isTeacherAssigned(
      courseId,
      teacherId
    );
    if (!assigned) {
      throw new AppError(
        'Access denied. You can only view dashboards for courses assigned to you.',
        403
      );
    }
    const courseData = await dashboardRepository.getTeacherCourseDashboardData(
      courseId
    );
    return {
      course: {
        id: course.id,
        title: course.title,
        course_code: course.course_code,
        category: course.category,
        description: course.description,
        thumbnail_url: course.thumbnail_url,
        teacher_id: course.teacher_id,
      },
      ...courseData,
    };
  },

  async getStudentDashboard(studentId: number, courseId?: number) {
    return dashboardRepository.getStudentDashboardData(studentId, courseId);
  },
};
