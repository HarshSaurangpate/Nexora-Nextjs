import { AppError } from '@/lib/api/error-handler';
import { authRepository } from '@/features/auth/auth.repository';
import { notificationRepository } from '@/features/notifications/notification.repository';
import { isOfficialCourseCode } from '@/lib/courses/official-courses';
import { JwtUserPayload } from '@/types';
import { courseRepository } from './course.repository';

export const courseService = {
  async getAllCourses(user: Pick<JwtUserPayload, 'id' | 'role'>) {
    if (user.role === 'teacher') {
      return courseRepository.findAll(user.id);
    }
    return courseRepository.getAvailableCourses(user.id);
  },

  async getCourseById(
    courseId: number,
    user: Pick<JwtUserPayload, 'id' | 'role'>
  ) {
    const course = await courseRepository.findById(courseId);
    if (!course) {
      throw new AppError('Course not found', 404);
    }

    if (user.role === 'teacher') {
      const assigned = await courseRepository.isTeacherAssigned(
        courseId,
        user.id
      );
      if (!assigned) {
        throw new AppError('Access denied', 403);
      }
      const enrolledStudents = await courseRepository.getEnrolledStudents(courseId);
      return { ...course, enrolled_students: enrolledStudents };
    }

    if (!isOfficialCourseCode(course.course_code)) {
      throw new AppError('Course is not active in the official catalog', 404);
    }

    const enrolled = await courseRepository.isEnrolled(courseId, user.id);
    if (!enrolled) {
      throw new AppError(
        'Access denied. Please enroll in this course to view details.',
        403
      );
    }

    return { ...course, is_enrolled: true };
  },

  async createCourse(
    courseData: {
      title: string;
      description?: string | null;
      course_code: string;
      category?: string | null;
      thumbnail_url?: string | null;
    },
    actorId: number,
    actorRole: JwtUserPayload['role'] | 'admin' = 'teacher'
  ) {
    if (actorRole !== 'admin') {
      throw new AppError(
        'Access denied. Course creation is restricted to administrators.',
        403
      );
    }
    const existing = await courseRepository.findByCode(courseData.course_code);
    if (existing) {
      throw new AppError('Course code already exists', 409);
    }
    return courseRepository.create({ ...courseData, teacher_id: actorId });
  },

  async updateCourse(
    courseId: number,
    data: Partial<{
      title: string;
      description: string | null;
      course_code: string;
      category: string | null;
      thumbnail_url: string | null;
    }>,
    actorId: number,
    actorRole: JwtUserPayload['role'] | 'admin' = 'teacher'
  ) {
    if (actorRole !== 'admin') {
      throw new AppError(
        'Access denied. Editing course records is restricted to administrators.',
        403
      );
    }
    const course = await courseRepository.findById(courseId);
    if (!course) throw new AppError('Course not found', 404);
    if (course.teacher_id !== actorId) {
      throw new AppError(
        'Access denied. You can only update your own courses.',
        403
      );
    }

    if (data.course_code && data.course_code !== course.course_code) {
      const existing = await courseRepository.findByCode(data.course_code);
      if (existing) {
        throw new AppError('Course code already exists', 409);
      }
    }

    return courseRepository.update(courseId, data);
  },

  async deleteCourse(
    courseId: number,
    actorId: number,
    actorRole: JwtUserPayload['role'] | 'admin' = 'teacher'
  ) {
    if (actorRole !== 'admin') {
      throw new AppError(
        'Access denied. Deleting courses is restricted to administrators.',
        403
      );
    }
    const course = await courseRepository.findById(courseId);
    if (!course) throw new AppError('Course not found', 404);
    if (course.teacher_id !== actorId) {
      throw new AppError(
        'Access denied. You can only delete your own courses.',
        403
      );
    }
    return courseRepository.delete(courseId);
  },

  async enrollInCourse(courseId: number, studentId: number) {
    const course = await courseRepository.findById(courseId);
    if (!course || !isOfficialCourseCode(course.course_code)) {
      throw new AppError('Course not found', 404);
    }

    const isEnrolled = await courseRepository.isEnrolled(courseId, studentId);
    if (isEnrolled) {
      throw new AppError('Already enrolled in this course', 409);
    }

    await courseRepository.enrollStudent(courseId, studentId);
    return courseRepository.findById(courseId);
  },

  async unenrollFromCourse(courseId: number, studentId: number) {
    const isEnrolled = await courseRepository.isEnrolled(courseId, studentId);
    if (!isEnrolled) {
      throw new AppError('Not enrolled in this course', 400);
    }
    return courseRepository.unenrollStudent(courseId, studentId);
  },

  async getEnrolledStudents(courseId: number, teacherId: number) {
    const course = await courseRepository.findById(courseId);
    if (!course) throw new AppError('Course not found', 404);
    if (!(await courseRepository.isTeacherAssigned(courseId, teacherId))) {
      throw new AppError('Access denied', 403);
    }
    return courseRepository.getEnrolledStudents(courseId);
  },

  async getStudentCourses(studentId: number) {
    return courseRepository.getStudentCourses(studentId);
  },

  async addStudentByEmail(
    courseId: number,
    studentEmail: string,
    teacherId: number
  ) {
    const course = await courseRepository.findById(courseId);
    if (!course) throw new AppError('Course not found', 404);
    if (!(await courseRepository.isTeacherAssigned(courseId, teacherId))) {
      throw new AppError('Access denied', 403);
    }

    const student = await authRepository.findByEmail(studentEmail);
    if (!student || student.role !== 'student') {
      throw new AppError('No student found with that email address', 404);
    }

    const already = await courseRepository.isEnrolled(courseId, student.id);
    if (already) {
      throw new AppError('Student is already enrolled in this course', 409);
    }

    await courseRepository.enrollStudent(courseId, student.id);
    await notificationRepository.create({
      user_id: student.id,
      title: `Enrolled in ${course.title}`,
      message: `You have been added to ${course.title} (${course.course_code}).`,
      type: 'enrollment',
      reference_id: courseId,
      reference_type: 'course',
    });

    return courseRepository.getEnrolledStudents(courseId);
  },

  async removeStudent(courseId: number, studentId: number, teacherId: number) {
    const course = await courseRepository.findById(courseId);
    if (!course) throw new AppError('Course not found', 404);
    if (!(await courseRepository.isTeacherAssigned(courseId, teacherId))) {
      throw new AppError('Access denied', 403);
    }
    return courseRepository.unenrollStudent(courseId, studentId);
  },

  async getCourseModules(
    courseId: number,
    user: Pick<JwtUserPayload, 'id' | 'role'>
  ) {
    const course = await courseRepository.findById(courseId);
    if (!course) throw new AppError('Course not found', 404);

    if (
      user.role === 'teacher' &&
      !(await courseRepository.isTeacherAssigned(courseId, user.id))
    ) {
      throw new AppError('Access denied', 403);
    }
    if (user.role === 'student') {
      const enrolled = await courseRepository.isEnrolled(courseId, user.id);
      if (!enrolled) {
        throw new AppError(
          'Please enroll in this course to view its modules',
          403
        );
      }
    }
    return courseRepository.getModules(courseId);
  },

  async createCourseModule(
    courseId: number,
    data: {
      module_number?: number;
      title: string;
      duration_hours?: string | null;
      syllabus_content: string;
    },
    teacherId: number
  ) {
    const course = await courseRepository.findById(courseId);
    if (!course) throw new AppError('Course not found', 404);
    if (!(await courseRepository.isTeacherAssigned(courseId, teacherId))) {
      throw new AppError('Access denied', 403);
    }
    return courseRepository.createModule({ ...data, course_id: courseId });
  },

  async updateCourseModule(
    courseId: number,
    moduleId: number,
    data: Partial<{
      module_number: number;
      title: string;
      duration_hours: string | null;
      syllabus_content: string;
    }>,
    teacherId: number
  ) {
    const course = await courseRepository.findById(courseId);
    if (!course) throw new AppError('Course not found', 404);
    if (!(await courseRepository.isTeacherAssigned(courseId, teacherId))) {
      throw new AppError('Access denied', 403);
    }
    const existing = await courseRepository.getModuleById(moduleId);
    if (!existing || existing.course_id !== courseId) {
      throw new AppError('Module not found', 404);
    }
    return courseRepository.updateModule(moduleId, data);
  },

  async deleteCourseModule(
    courseId: number,
    moduleId: number,
    teacherId: number
  ) {
    const course = await courseRepository.findById(courseId);
    if (!course) throw new AppError('Course not found', 404);
    if (!(await courseRepository.isTeacherAssigned(courseId, teacherId))) {
      throw new AppError('Access denied', 403);
    }
    const existing = await courseRepository.getModuleById(moduleId);
    if (!existing || existing.course_id !== courseId) {
      throw new AppError('Module not found', 404);
    }
    return courseRepository.deleteModule(moduleId);
  },
};
