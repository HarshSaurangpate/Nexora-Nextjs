import { execute, queryOne, queryRows } from '@/lib/db/pool';
import { withTransaction } from '@/lib/db/transaction';
import {
  AttendanceRecord,
  AttendanceStatus,
  CourseAttendanceReportRow,
  StudentAttendanceStat,
} from '@/types';

export const attendanceRepository = {
  async findByCourseAndDate(
    courseId: number,
    date: string
  ): Promise<AttendanceRecord[]> {
    return queryRows<AttendanceRecord>(
      `SELECT a.*, u.full_name AS student_name, u.email AS student_email
       FROM attendance a
       JOIN users u ON a.student_id = u.id
       WHERE a.course_id = $1 AND a.date = $2
       ORDER BY u.full_name`,
      [courseId, date]
    );
  },

  async findByStudent(
    studentId: number,
    courseId: number | null = null
  ): Promise<AttendanceRecord[]> {
    let query = `
      SELECT a.*, c.title AS course_title, c.course_code
      FROM attendance a
      JOIN courses c ON a.course_id = c.id
      WHERE a.student_id = $1
    `;
    const params: unknown[] = [studentId];
    if (courseId) {
      params.push(courseId);
      query += ` AND a.course_id = $${params.length}`;
    }
    query += ' ORDER BY a.date DESC';
    return queryRows<AttendanceRecord>(query, params);
  },

  async getStudentOverallStats(
    studentId: number
  ): Promise<StudentAttendanceStat[]> {
    const rows = await queryRows<{
      course_id: number;
      course_title: string;
      course_code: string;
      total: number;
      present: number;
      absent: number;
      late: number;
    }>(
      `SELECT
        c.id AS course_id, c.title AS course_title, c.course_code,
        COUNT(a.id)::int AS total,
        COALESCE(SUM(CASE WHEN a.status = 'present' THEN 1 ELSE 0 END), 0)::int AS present,
        COALESCE(SUM(CASE WHEN a.status = 'absent' THEN 1 ELSE 0 END), 0)::int AS absent,
        COALESCE(SUM(CASE WHEN a.status = 'late' THEN 1 ELSE 0 END), 0)::int AS late
       FROM course_enrollments ce
       JOIN courses c ON ce.course_id = c.id
       LEFT JOIN attendance a ON a.course_id = c.id AND a.student_id = ce.student_id
       WHERE ce.student_id = $1
       GROUP BY c.id, c.title, c.course_code`,
      [studentId]
    );

    return rows.map((r) => {
      const total = Number(r.total);
      const present = Number(r.present);
      const absent = Number(r.absent);
      const late = Number(r.late);
      return {
        course_id: Number(r.course_id),
        course_title: String(r.course_title),
        course_code: String(r.course_code),
        total,
        present,
        absent,
        late,
        percentage:
          total > 0 ? Math.round(((present + late) / total) * 100) : 100,
      };
    });
  },

  async markAttendance(
    records: Array<{
      course_id: number;
      student_id: number;
      date: string;
      status: AttendanceStatus;
      marked_by: number;
    }>
  ): Promise<void> {
    if (records.length === 0) return;
    await withTransaction(async (client) => {
      const courseIds = records.map((r) => r.course_id);
      const studentIds = records.map((r) => r.student_id);
      const dates = records.map((r) => r.date);
      const statuses = records.map((r) => r.status);
      const markedByIds = records.map((r) => r.marked_by);

      await client.query(
        `INSERT INTO attendance (course_id, student_id, date, status, marked_by)
         SELECT * FROM UNNEST($1::int[], $2::int[], $3::date[], $4::text[], $5::int[])
         ON CONFLICT (course_id, student_id, date)
         DO UPDATE SET status = EXCLUDED.status, marked_by = EXCLUDED.marked_by, updated_at = NOW()`,
        [courseIds, studentIds, dates, statuses, markedByIds]
      );
    });
  },

  async update(
    id: number,
    status: AttendanceStatus
  ): Promise<AttendanceRecord | null> {
    await execute(
      'UPDATE attendance SET status = $1, updated_at = NOW() WHERE id = $2',
      [status, id]
    );
    return queryOne<AttendanceRecord>(
      `SELECT a.*, u.full_name AS student_name
       FROM attendance a JOIN users u ON a.student_id = u.id
       WHERE a.id = $1`,
      [id]
    );
  },

  async findById(id: number): Promise<AttendanceRecord | null> {
    return queryOne<AttendanceRecord>(
      'SELECT a.*, c.teacher_id FROM attendance a JOIN courses c ON a.course_id = c.id WHERE a.id = $1',
      [id]
    );
  },

  async getCourseAttendanceReport(
    courseId: number
  ): Promise<CourseAttendanceReportRow[]> {
    const rows = await queryRows<{
      student_id: number;
      full_name: string;
      email: string;
      total: number;
      present: number;
      absent: number;
      late: number;
    }>(
      `SELECT u.id AS student_id, u.full_name, u.email,
        COUNT(a.id)::int AS total,
        COALESCE(SUM(CASE WHEN a.status = 'present' THEN 1 ELSE 0 END), 0)::int AS present,
        COALESCE(SUM(CASE WHEN a.status = 'absent' THEN 1 ELSE 0 END), 0)::int AS absent,
        COALESCE(SUM(CASE WHEN a.status = 'late' THEN 1 ELSE 0 END), 0)::int AS late
       FROM course_enrollments ce
       JOIN users u ON ce.student_id = u.id
       LEFT JOIN attendance a ON a.student_id = u.id AND a.course_id = ce.course_id
       WHERE ce.course_id = $1
       GROUP BY u.id, u.full_name, u.email
       ORDER BY u.full_name`,
      [courseId]
    );

    return rows.map((r) => {
      const total = Number(r.total);
      const present = Number(r.present);
      const absent = Number(r.absent);
      const late = Number(r.late);
      return {
        student_id: Number(r.student_id),
        full_name: String(r.full_name),
        email: String(r.email),
        total,
        present,
        absent,
        late,
        percentage:
          total > 0 ? Math.round(((present + late) / total) * 100) : 0,
      };
    });
  },
};
