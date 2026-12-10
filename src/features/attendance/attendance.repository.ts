import { RowDataPacket } from 'mysql2/promise';
import { pool } from '@/lib/db/pool';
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
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT a.*, u.full_name as student_name, u.email as student_email
      FROM attendance a
      JOIN users u ON a.student_id = u.id
      WHERE a.course_id = ? AND a.date = ?
      ORDER BY u.full_name`,
      [courseId, date]
    );
    return rows as AttendanceRecord[];
  },

  async findByStudent(
    studentId: number,
    courseId: number | null = null
  ): Promise<AttendanceRecord[]> {
    let query = `
      SELECT a.*, c.title as course_title, c.course_code
      FROM attendance a
      JOIN courses c ON a.course_id = c.id
      WHERE a.student_id = ?
    `;
    const params: unknown[] = [studentId];
    if (courseId) {
      query += ' AND a.course_id = ?';
      params.push(courseId);
    }
    query += ' ORDER BY a.date DESC';
    const [rows] = await pool.query<RowDataPacket[]>(query, params);
    return rows as AttendanceRecord[];
  },

  async getStudentOverallStats(
    studentId: number
  ): Promise<StudentAttendanceStat[]> {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT 
        c.id as course_id, c.title as course_title, c.course_code,
        COUNT(a.id) as total,
        COALESCE(SUM(CASE WHEN a.status = 'present' THEN 1 ELSE 0 END), 0) as present,
        COALESCE(SUM(CASE WHEN a.status = 'absent' THEN 1 ELSE 0 END), 0) as absent,
        COALESCE(SUM(CASE WHEN a.status = 'late' THEN 1 ELSE 0 END), 0) as late
      FROM course_enrollments ce
      JOIN courses c ON ce.course_id = c.id
      LEFT JOIN attendance a ON a.course_id = c.id AND a.student_id = ce.student_id
      WHERE ce.student_id = ?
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
    await withTransaction(async (connection) => {
      for (const record of records) {
        await connection.query(
          `INSERT INTO attendance (course_id, student_id, date, status, marked_by)
          VALUES (?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE status = ?, marked_by = ?, updated_at = NOW()`,
          [
            record.course_id,
            record.student_id,
            record.date,
            record.status,
            record.marked_by,
            record.status,
            record.marked_by,
          ]
        );
      }
    });
  },

  async update(
    id: number,
    status: AttendanceStatus
  ): Promise<AttendanceRecord | null> {
    await pool.query(
      'UPDATE attendance SET status = ?, updated_at = NOW() WHERE id = ?',
      [status, id]
    );
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT a.*, u.full_name as student_name
      FROM attendance a JOIN users u ON a.student_id = u.id
      WHERE a.id = ?`,
      [id]
    );
    return (rows[0] as AttendanceRecord | undefined) ?? null;
  },

  async findById(id: number): Promise<AttendanceRecord | null> {
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT a.*, c.teacher_id FROM attendance a JOIN courses c ON a.course_id = c.id WHERE a.id = ?',
      [id]
    );
    return (rows[0] as AttendanceRecord | undefined) ?? null;
  },

  async getCourseAttendanceReport(
    courseId: number
  ): Promise<CourseAttendanceReportRow[]> {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT u.id as student_id, u.full_name, u.email,
        COUNT(a.id) as total,
        COALESCE(SUM(CASE WHEN a.status = 'present' THEN 1 ELSE 0 END), 0) as present,
        COALESCE(SUM(CASE WHEN a.status = 'absent' THEN 1 ELSE 0 END), 0) as absent,
        COALESCE(SUM(CASE WHEN a.status = 'late' THEN 1 ELSE 0 END), 0) as late
      FROM course_enrollments ce
      JOIN users u ON ce.student_id = u.id
      LEFT JOIN attendance a ON a.student_id = u.id AND a.course_id = ce.course_id
      WHERE ce.course_id = ?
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
