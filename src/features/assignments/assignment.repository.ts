import { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '@/lib/db/pool';
import { ensureCourseStandardsSchema } from '@/features/courses/course.schema';
import { Assignment, AssignmentSubmission } from '@/types';

export const assignmentRepository = {
  async findByCourse(courseId: number): Promise<Assignment[]> {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT a.*, c.title as course_title,
        (SELECT COUNT(*) FROM assignment_submissions WHERE assignment_id = a.id) as submission_count
      FROM assignments a
      JOIN courses c ON a.course_id = c.id
      WHERE a.course_id = ?
      ORDER BY a.created_at DESC`,
      [courseId]
    );
    return rows as Assignment[];
  },

  async findByTeacher(teacherId: number): Promise<Assignment[]> {
    await ensureCourseStandardsSchema();
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT a.*, c.title as course_title,
        (SELECT COUNT(*) FROM assignment_submissions WHERE assignment_id = a.id) as submission_count,
        (SELECT COUNT(*) FROM assignment_submissions WHERE assignment_id = a.id AND status = 'submitted') as pending_count
      FROM assignments a
      JOIN courses c ON a.course_id = c.id
      WHERE (c.teacher_id = ? OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = ?))
      ORDER BY a.created_at DESC`,
      [teacherId, teacherId]
    );
    return rows as Assignment[];
  },

  async findByStudent(studentId: number): Promise<Assignment[]> {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT a.*, c.title as course_title,
        s.id as submission_id, s.status as submission_status, s.marks, s.submitted_at
      FROM assignments a
      JOIN courses c ON a.course_id = c.id
      JOIN course_enrollments ce ON ce.course_id = c.id AND ce.student_id = ?
      LEFT JOIN assignment_submissions s ON s.assignment_id = a.id AND s.student_id = ?
      ORDER BY a.due_date ASC`,
      [studentId, studentId]
    );
    return rows as Assignment[];
  },

  async findById(id: number): Promise<Assignment | null> {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT a.*, c.title as course_title, c.teacher_id
      FROM assignments a
      JOIN courses c ON a.course_id = c.id
      WHERE a.id = ?`,
      [id]
    );
    return (rows[0] as Assignment | undefined) ?? null;
  },

  async create(data: {
    course_id: number;
    title: string;
    description?: string | null;
    instructions?: string | null;
    attachment_url?: string | null;
    due_date?: string | null;
    max_marks?: number;
    allow_late_submission?: boolean;
  }): Promise<Assignment> {
    const dueDateValue = data.due_date ? new Date(data.due_date) : null;
    const [result] = await pool.query<ResultSetHeader>(
      `INSERT INTO assignments (course_id, title, description, instructions, attachment_url, due_date, max_marks, allow_late_submission)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.course_id,
        data.title,
        data.description || null,
        data.instructions || null,
        data.attachment_url || null,
        dueDateValue,
        data.max_marks || 100,
        data.allow_late_submission ? 1 : 0,
      ]
    );
    return (await this.findById(result.insertId))!;
  },

  async update(
    id: number,
    data: Partial<{
      title: string;
      description: string | null;
      instructions: string | null;
      attachment_url: string | null;
      due_date: string | null;
      max_marks: number;
      allow_late_submission: boolean;
    }>
  ): Promise<Assignment | null> {
    const fields: string[] = [];
    const values: unknown[] = [];
    const allowedFields = [
      'title',
      'description',
      'instructions',
      'attachment_url',
      'due_date',
      'max_marks',
      'allow_late_submission',
    ] as const;

    for (const field of allowedFields) {
      if (data[field] !== undefined) {
        fields.push(`${field} = ?`);
        if (field === 'allow_late_submission') {
          values.push(data[field] ? 1 : 0);
        } else if (field === 'due_date') {
          values.push(data[field] ? new Date(data[field] as string) : null);
        } else {
          values.push(data[field] === '' ? null : data[field]);
        }
      }
    }

    if (fields.length === 0) return this.findById(id);
    fields.push('updated_at = NOW()');
    values.push(id);

    await pool.query(
      `UPDATE assignments SET ${fields.join(', ')} WHERE id = ?`,
      values
    );
    return this.findById(id);
  },

  async delete(id: number): Promise<boolean> {
    const [result] = await pool.query<ResultSetHeader>(
      'DELETE FROM assignments WHERE id = ?',
      [id]
    );
    return result.affectedRows > 0;
  },

  async getSubmissions(assignmentId: number): Promise<AssignmentSubmission[]> {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT s.*, u.full_name as student_name, u.email as student_email
      FROM assignment_submissions s
      JOIN users u ON s.student_id = u.id
      WHERE s.assignment_id = ?
      ORDER BY s.submitted_at DESC`,
      [assignmentId]
    );
    return rows as AssignmentSubmission[];
  },

  async getSubmissionById(
    submissionId: number
  ): Promise<AssignmentSubmission | null> {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT s.*, u.full_name as student_name, u.email as student_email,
        a.title as assignment_title, a.max_marks, a.course_id,
        c.teacher_id
      FROM assignment_submissions s
      JOIN users u ON s.student_id = u.id
      JOIN assignments a ON s.assignment_id = a.id
      JOIN courses c ON a.course_id = c.id
      WHERE s.id = ?`,
      [submissionId]
    );
    return (rows[0] as AssignmentSubmission | undefined) ?? null;
  },

  async getStudentSubmission(
    assignmentId: number,
    studentId: number
  ): Promise<AssignmentSubmission | null> {
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT * FROM assignment_submissions WHERE assignment_id = ? AND student_id = ?',
      [assignmentId, studentId]
    );
    return (rows[0] as AssignmentSubmission | undefined) ?? null;
  },

  async createSubmission(data: {
    assignment_id: number;
    student_id: number;
    file_url: string | null;
    submission_text: string | null;
  }): Promise<AssignmentSubmission> {
    const [result] = await pool.query<ResultSetHeader>(
      'INSERT INTO assignment_submissions (assignment_id, student_id, file_url, submission_text) VALUES (?, ?, ?, ?)',
      [
        data.assignment_id,
        data.student_id,
        data.file_url || null,
        data.submission_text || null,
      ]
    );
    return (await this.getSubmissionById(result.insertId))!;
  },

  async evaluateSubmission(
    submissionId: number,
    marks: number,
    feedback?: string | null
  ): Promise<AssignmentSubmission | null> {
    await pool.query(
      `UPDATE assignment_submissions SET marks = ?, feedback = ?, status = 'evaluated', evaluated_at = NOW() WHERE id = ?`,
      [marks, feedback || null, submissionId]
    );
    return this.getSubmissionById(submissionId);
  },

  async getStudentSubmissions(
    studentId: number
  ): Promise<AssignmentSubmission[]> {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT s.*, a.title as assignment_title, a.max_marks, c.title as course_title
      FROM assignment_submissions s
      JOIN assignments a ON s.assignment_id = a.id
      JOIN courses c ON a.course_id = c.id
      WHERE s.student_id = ?
      ORDER BY s.submitted_at DESC`,
      [studentId]
    );
    return rows as AssignmentSubmission[];
  },

  async getTeacherPendingSubmissions(
    teacherId: number
  ): Promise<AssignmentSubmission[]> {
    await ensureCourseStandardsSchema();
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT s.*, u.full_name as student_name, u.email as student_email, a.title as assignment_title, a.course_id, c.title as course_title, a.max_marks
      FROM assignment_submissions s
      JOIN users u ON s.student_id = u.id
      JOIN assignments a ON s.assignment_id = a.id
      JOIN courses c ON a.course_id = c.id
      WHERE (c.teacher_id = ? OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = ?))
        AND s.status = 'submitted'
      ORDER BY s.submitted_at ASC`,
      [teacherId, teacherId]
    );
    return rows as AssignmentSubmission[];
  },

  async getAllTeacherSubmissions(
    teacherId: number,
    filters: { course_id?: string; assignment_id?: string; status?: string } = {}
  ): Promise<AssignmentSubmission[]> {
    await ensureCourseStandardsSchema();
    let query = `
      SELECT s.*, u.full_name as student_name, u.email as student_email,
        a.title as assignment_title, a.course_id, a.max_marks, c.title as course_title
      FROM assignment_submissions s
      JOIN users u ON s.student_id = u.id
      JOIN assignments a ON s.assignment_id = a.id
      JOIN courses c ON a.course_id = c.id
      WHERE (c.teacher_id = ? OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = ?))
    `;
    const params: unknown[] = [teacherId, teacherId];

    if (filters.course_id) {
      query += ' AND a.course_id = ?';
      params.push(parseInt(filters.course_id, 10));
    }
    if (filters.assignment_id) {
      query += ' AND s.assignment_id = ?';
      params.push(parseInt(filters.assignment_id, 10));
    }
    if (
      filters.status &&
      ['submitted', 'evaluated'].includes(filters.status)
    ) {
      query += ' AND s.status = ?';
      params.push(filters.status);
    }

    query += ' ORDER BY s.submitted_at DESC';
    const [rows] = await pool.query<RowDataPacket[]>(query, params);
    return rows as AssignmentSubmission[];
  },
};
