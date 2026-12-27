import crypto from 'node:crypto';
import { AppError } from '@/lib/api/error-handler';
import { hashPassword, validatePasswordStrength } from '@/lib/auth/password';
import { authRepository } from '@/features/auth/auth.repository';
import { invalidateAuthUserCache } from '@/lib/auth/session-cache';
import { courseRepository } from '@/features/courses/course.repository';
import { isOfficialCourseCode } from '@/lib/courses/official-courses';
import { AccountStatus } from '@/types';
import { adminTeachersRepository } from './admin-teachers.repository';

function generateTemporaryPassword(): string {
  const random = crypto.randomBytes(6).toString('base64url');
  return `Edu#${random}9a`;
}

export const adminTeachersService = {
  async listTeachers(statusFilter?: AccountStatus | 'ALL') {
    const [teachers, courses] = await Promise.all([
      adminTeachersRepository.listTeachers(statusFilter),
      courseRepository.findAll(null),
    ]);

    return {
      teachers,
      available_courses: courses.map((c) => ({
        id: c.id,
        course_code: c.course_code,
        title: c.title,
      })),
    };
  },

  async createOrInviteTeacher(
    data: {
      full_name: string;
      email: string;
      password?: string;
      mode?: 'create' | 'invite';
      account_status?: 'ACTIVE' | 'PENDING';
      course_ids?: number[];
    },
    adminId: number
  ) {
    const existing = await authRepository.findByEmail(data.email);
    if (existing) {
      throw new AppError('An account with this email already exists', 409);
    }

    const rawPassword = data.password?.trim() || generateTemporaryPassword();
    if (data.password) {
      const check = validatePasswordStrength(rawPassword);
      if (!check.valid) {
        throw new AppError(check.message || 'Invalid password', 400);
      }
    }

    const uniqueCourseIds = Array.from(new Set(data.course_ids || []));
    for (const cid of uniqueCourseIds) {
      const course = await courseRepository.findById(cid);
      if (!course || !isOfficialCourseCode(course.course_code)) {
        throw new AppError(`Invalid course ID: ${cid}`, 400);
      }
    }

    const hashedPassword = await hashPassword(rawPassword);
    const status =
      data.mode === 'invite' && !data.account_status
        ? 'PENDING'
        : data.account_status || 'ACTIVE';

    const teacher = await adminTeachersRepository.createTeacher({
      full_name: data.full_name,
      email: data.email.toLowerCase().trim(),
      hashedPassword,
      account_status: status,
      adminId,
      course_ids: uniqueCourseIds,
      action: data.mode === 'invite' ? 'INVITED' : 'CREATED',
    });

    return {
      teacher,
      temporary_password: data.password ? undefined : rawPassword,
    };
  },

  async approveTeacher(teacherId: number, adminId: number, reason?: string) {
    const teacher = await adminTeachersRepository.findTeacherById(teacherId);
    if (!teacher) throw new AppError('Teacher account not found', 404);

    const updated = await adminTeachersRepository.updateTeacherStatus({
      teacherId,
      status: 'ACTIVE',
      action: 'APPROVED',
      actorId: adminId,
      reason: reason || 'Approved by administrator',
      invalidateSessions: false,
    });
    invalidateAuthUserCache(teacherId);
    return updated;
  },

  async activateTeacher(teacherId: number, adminId: number, reason?: string) {
    const teacher = await adminTeachersRepository.findTeacherById(teacherId);
    if (!teacher) throw new AppError('Teacher account not found', 404);

    const updated = await adminTeachersRepository.updateTeacherStatus({
      teacherId,
      status: 'ACTIVE',
      action: 'ACTIVATED',
      actorId: adminId,
      reason: reason || 'Reactivated by administrator',
      invalidateSessions: false,
    });
    invalidateAuthUserCache(teacherId);
    return updated;
  },

  async rejectTeacher(teacherId: number, adminId: number, reason?: string) {
    const teacher = await adminTeachersRepository.findTeacherById(teacherId);
    if (!teacher) throw new AppError('Teacher account not found', 404);

    const updated = await adminTeachersRepository.updateTeacherStatus({
      teacherId,
      status: 'REJECTED',
      action: 'REJECTED',
      actorId: adminId,
      reason: reason || 'Application rejected by administrator',
      invalidateSessions: true,
    });
    invalidateAuthUserCache(teacherId);
    return updated;
  },

  async suspendTeacher(teacherId: number, adminId: number, reason?: string) {
    if (teacherId === adminId) {
      throw new AppError('You cannot suspend your own administrator account', 400);
    }
    const teacher = await adminTeachersRepository.findTeacherById(teacherId);
    if (!teacher) throw new AppError('Teacher account not found', 404);

    const updated = await adminTeachersRepository.updateTeacherStatus({
      teacherId,
      status: 'SUSPENDED',
      action: 'SUSPENDED',
      actorId: adminId,
      reason: reason || 'Suspended by administrator',
      invalidateSessions: true,
    });
    invalidateAuthUserCache(teacherId);
    return updated;
  },

  async assignCourses(
    teacherId: number,
    courseIds: number[],
    adminId: number
  ) {
    const teacher = await adminTeachersRepository.findTeacherById(teacherId);
    if (!teacher) throw new AppError('Teacher account not found', 404);

    const uniqueIds = Array.from(new Set(courseIds));
    for (const cid of uniqueIds) {
      const course = await courseRepository.findById(cid);
      if (!course || !isOfficialCourseCode(course.course_code)) {
        throw new AppError(`Invalid course ID: ${cid}`, 400);
      }
    }

    return adminTeachersRepository.replaceTeacherCourses(
      teacherId,
      uniqueIds,
      adminId
    );
  },

  async getTeacherLogs(teacherId: number) {
    const teacher = await adminTeachersRepository.findTeacherById(teacherId);
    if (!teacher) throw new AppError('Teacher account not found', 404);
    return adminTeachersRepository.getTeacherLogs(teacherId);
  },
};
