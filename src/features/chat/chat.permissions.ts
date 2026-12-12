import { RowDataPacket } from 'mysql2/promise';
import { AppError } from '@/lib/api/error-handler';
import { pool } from '@/lib/db/pool';
import { courseRepository } from '@/features/courses/course.repository';
import { isOfficialCourseCode } from '@/lib/courses/official-courses';
import { Course, JwtUserPayload } from '@/types';
import { ensureChatSchema } from './chat.schema';

export interface ActiveChatBlock {
  id: number;
  reason: string;
  blocked_at: string;
}

export const chatPermissions = {
  async verifyCourseAccess(
    courseId: number,
    user: Pick<JwtUserPayload, 'id' | 'role'>
  ): Promise<Course> {
    const course = await courseRepository.findById(courseId);
    if (!course || !isOfficialCourseCode(course.course_code)) {
      throw new AppError('Course not found', 404);
    }

    if (user.role === 'teacher') {
      const assigned = await courseRepository.isTeacherAssigned(
        courseId,
        user.id
      );
      if (!assigned) {
        throw new AppError(
          'Access denied. You can only access chat rooms for courses you manage.',
          403
        );
      }
      return course;
    }

    const enrolled = await courseRepository.isEnrolled(courseId, user.id);
    if (!enrolled) {
      throw new AppError(
        'Access denied. You must be enrolled in this course to access its chat community.',
        403
      );
    }
    return course;
  },

  async requireCourseTeacher(
    courseId: number,
    user: Pick<JwtUserPayload, 'id' | 'role'>
  ): Promise<Course> {
    if (user.role !== 'teacher') {
      throw new AppError(
        'Access denied. Teacher permissions are required.',
        403
      );
    }
    const course = await courseRepository.findById(courseId);
    if (!course || !isOfficialCourseCode(course.course_code)) {
      throw new AppError('Course not found', 404);
    }
    const assigned = await courseRepository.isTeacherAssigned(
      courseId,
      user.id
    );
    if (!assigned) {
      throw new AppError(
        'Access denied. You can only moderate your own courses.',
        403
      );
    }
    return course;
  },

  async getActiveBlock(
    courseId: number,
    studentId: number
  ): Promise<ActiveChatBlock | null> {
    await ensureChatSchema();
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT id, reason, blocked_at
       FROM chat_blocked_users
       WHERE course_id = ? AND student_id = ? AND is_active = 1
       ORDER BY blocked_at DESC
       LIMIT 1`,
      [courseId, studentId]
    );
    return (rows[0] as ActiveChatBlock | undefined) ?? null;
  },

  async ensureNotBlocked(
    courseId: number,
    user: Pick<JwtUserPayload, 'id' | 'role'>
  ): Promise<void> {
    if (user.role !== 'student') return;
    const activeBlock = await this.getActiveBlock(courseId, user.id);
    if (activeBlock) {
      throw new AppError(
        `You are blocked from participating in this course chat. Reason: ${activeBlock.reason}`,
        403
      );
    }
  },
};
