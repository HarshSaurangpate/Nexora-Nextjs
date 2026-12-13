import { AppError } from '@/lib/api/error-handler';
import { courseRepository } from '@/features/courses/course.repository';
import { isOfficialCourseCode } from '@/lib/courses/official-courses';
import { StudentCompleteProfile } from '@/types';
import { TeacherStudentsQuery } from '@/lib/validations/student';
import { teacherStudentsRepository } from './teacher-students.repository';

async function validateCourseFilterForTeacher(
  teacherId: number,
  courseId?: number
) {
  if (!courseId) return;
  const course = await courseRepository.findById(courseId);
  if (!course || !isOfficialCourseCode(course.course_code)) {
    throw new AppError('Course not found', 404);
  }
  const assigned = await courseRepository.isTeacherAssigned(courseId, teacherId);
  if (!assigned) {
    throw new AppError(
      'You are not authorized to view students for this course',
      403
    );
  }
}

async function authorizeStudentAccess(
  teacherId: number,
  studentId: number,
  courseId?: number
) {
  await validateCourseFilterForTeacher(teacherId, courseId);

  const student = await teacherStudentsRepository.findSafeStudentById(studentId);
  if (!student) {
    throw new AppError('Student not found', 404);
  }

  const allowed = await teacherStudentsRepository.isStudentInTeacherCourses(
    teacherId,
    studentId,
    courseId
  );
  if (!allowed) {
    throw new AppError(
      courseId
        ? 'This student is not enrolled in the selected course'
        : 'Access denied. You can only view students enrolled in your assigned courses.',
      403
    );
  }

  return student;
}

export const teacherStudentsService = {
  async getStudentDirectory(teacherId: number, query: TeacherStudentsQuery) {
    await validateCourseFilterForTeacher(teacherId, query.course_id);

    const [assignedCourses, directory] = await Promise.all([
      courseRepository.findAll(teacherId),
      teacherStudentsRepository.getDirectory(teacherId, query),
    ]);

    return {
      assigned_courses: assignedCourses.map((c) => ({
        id: c.id,
        course_code: c.course_code,
        title: c.title,
        category: c.category,
        student_count: c.student_count ?? 0,
      })),
      ...directory,
    };
  },

  async getStudentProfile(
    teacherId: number,
    studentId: number,
    courseId?: number
  ): Promise<StudentCompleteProfile> {
    const student = await authorizeStudentAccess(teacherId, studentId, courseId);
    const [courses, academicSummary] = await Promise.all([
      teacherStudentsRepository.getStudentAuthorizedCourses(
        teacherId,
        studentId,
        courseId
      ),
      teacherStudentsRepository.getStudentAcademicSummary(
        teacherId,
        studentId,
        courseId
      ),
    ]);

    return {
      personal: {
        id: student.id,
        full_name: student.full_name,
        email: student.email,
        avatar_url: student.avatar_url,
        role: 'student',
      },
      registration: {
        registered_at: student.created_at,
        updated_at: student.updated_at,
        is_email_verified: student.is_email_verified,
        account_status: student.is_email_verified
          ? 'Active'
          : 'Pending Verification',
        registration_method: 'Email + OTP Verification',
      },
      courses,
      academic_summary: academicSummary,
    };
  },

  async getStudentCourses(
    teacherId: number,
    studentId: number,
    courseId?: number
  ) {
    await authorizeStudentAccess(teacherId, studentId, courseId);
    return teacherStudentsRepository.getStudentAuthorizedCourses(
      teacherId,
      studentId,
      courseId
    );
  },

  async getStudentAcademicSummary(
    teacherId: number,
    studentId: number,
    courseId?: number
  ) {
    await authorizeStudentAccess(teacherId, studentId, courseId);
    return teacherStudentsRepository.getStudentAcademicSummary(
      teacherId,
      studentId,
      courseId
    );
  },

  async getStudentAssignments(
    teacherId: number,
    studentId: number,
    courseId?: number
  ) {
    await authorizeStudentAccess(teacherId, studentId, courseId);
    return teacherStudentsRepository.getStudentAssignmentPerformance(
      teacherId,
      studentId,
      courseId
    );
  },

  async getStudentQuizzes(
    teacherId: number,
    studentId: number,
    courseId?: number
  ) {
    await authorizeStudentAccess(teacherId, studentId, courseId);
    return teacherStudentsRepository.getStudentQuizPerformance(
      teacherId,
      studentId,
      courseId
    );
  },

  async getStudentAttendance(
    teacherId: number,
    studentId: number,
    courseId?: number
  ) {
    await authorizeStudentAccess(teacherId, studentId, courseId);
    return teacherStudentsRepository.getStudentAttendance(
      teacherId,
      studentId,
      courseId
    );
  },
};
