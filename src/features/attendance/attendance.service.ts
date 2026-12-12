import { AppError } from '@/lib/api/error-handler';
import { courseRepository } from '@/features/courses/course.repository';
import { AttendanceStatus, JwtUserPayload } from '@/types';
import { attendanceRepository } from './attendance.repository';

export const attendanceService = {
  async markAttendance(
    courseId: number,
    date: string,
    records: Array<{ student_id: number; status: AttendanceStatus }>,
    teacherId: number
  ) {
    const course = await courseRepository.findById(courseId);
    if (!course) throw new AppError('Course not found', 404);
    if (!(await courseRepository.isTeacherAssigned(courseId, teacherId))) {
      throw new AppError('Access denied', 403);
    }

    const attendanceRecords = records.map((r) => ({
      course_id: courseId,
      student_id: r.student_id,
      date,
      status: r.status,
      marked_by: teacherId,
    }));

    await attendanceRepository.markAttendance(attendanceRecords);
    return attendanceRepository.findByCourseAndDate(courseId, date);
  },

  async getAttendance(
    query: { course_id?: string | null; date?: string | null },
    user: Pick<JwtUserPayload, 'id' | 'role'>
  ) {
    if (user.role === 'teacher') {
      if (!query.course_id || !query.date) {
        throw new AppError('Course ID and date are required', 400);
      }
      const courseId = parseInt(query.course_id, 10);
      const course = await courseRepository.findById(courseId);
      if (!course) throw new AppError('Course not found', 404);
      if (!(await courseRepository.isTeacherAssigned(courseId, user.id))) {
        throw new AppError('Access denied', 403);
      }
      return attendanceRepository.findByCourseAndDate(courseId, query.date);
    }

    const courseId = query.course_id ? parseInt(query.course_id, 10) : null;
    return attendanceRepository.findByStudent(user.id, courseId);
  },

  async updateAttendance(
    id: number,
    status: AttendanceStatus,
    teacherId: number
  ) {
    const record = await attendanceRepository.findById(id);
    if (!record) throw new AppError('Attendance record not found', 404);
    if (
      record.teacher_id !== teacherId &&
      !(await courseRepository.isTeacherAssigned(record.course_id, teacherId))
    ) {
      throw new AppError('Access denied', 403);
    }
    return attendanceRepository.update(id, status);
  },

  async getStudentStats(studentId: number) {
    return attendanceRepository.getStudentOverallStats(studentId);
  },

  async getCourseReport(courseId: number, teacherId: number) {
    const course = await courseRepository.findById(courseId);
    if (!course) throw new AppError('Course not found', 404);
    if (!(await courseRepository.isTeacherAssigned(courseId, teacherId))) {
      throw new AppError('Access denied', 403);
    }
    return attendanceRepository.getCourseAttendanceReport(courseId);
  },
};
