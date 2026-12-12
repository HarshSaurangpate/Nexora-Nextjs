import { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '@/lib/db/pool';
import { ensureCourseStandardsSchema } from '@/features/courses/course.schema';
import { ensureAssignmentSchema } from './assignment.schema';
import {
  Assignment,
  AssignmentAttachment,
  AssignmentStatus,
  AssignmentSubmission,
  EvaluationStatus,
  SubjectAssignmentSummary,
  SubmissionEvaluationRecord,
  SubmissionStatus,
  SubmissionVersion,
} from '@/types';

function parseAllowedFileTypes(raw: unknown): string[] | null {
  if (!raw) return null;
  if (Array.isArray(raw)) {
    return raw.map((v) => String(v).trim().toLowerCase()).filter(Boolean);
  }
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((v) => String(v).trim().toLowerCase()).filter(Boolean);
      }
    } catch {
      const list = raw
        .split(',')
        .map((v) => v.trim().toLowerCase())
        .filter(Boolean);
      return list.length > 0 ? list : null;
    }
  }
  return null;
}

function mapAssignmentRow(
  row: RowDataPacket,
  attachmentsMap?: Map<number, AssignmentAttachment[]>
): Assignment {
  const id = Number(row.id);
  const attachments = attachmentsMap?.get(id) ?? [];
  return {
    ...(row as Assignment),
    id,
    course_id: Number(row.course_id),
    module_id: row.module_id != null ? Number(row.module_id) : null,
    module_number:
      row.module_number != null ? Number(row.module_number) : undefined,
    module_title: row.module_title ? String(row.module_title) : null,
    subject_name: row.subject_name
      ? String(row.subject_name)
      : row.module_title
        ? String(row.module_title)
        : null,
    created_by: row.created_by != null ? Number(row.created_by) : null,
    max_marks: Number(row.max_marks ?? 100),
    allowed_file_types: parseAllowedFileTypes(row.allowed_file_types),
    max_file_size_mb:
      row.max_file_size_mb != null ? Number(row.max_file_size_mb) : 10,
    allow_late_submission: Boolean(row.allow_late_submission),
    allow_resubmission:
      row.allow_resubmission !== undefined
        ? Boolean(row.allow_resubmission)
        : true,
    status: (row.status as AssignmentStatus) || 'published',
    attachments,
    submission_count:
      row.submission_count !== undefined
        ? Number(row.submission_count)
        : undefined,
    pending_count:
      row.pending_count !== undefined ? Number(row.pending_count) : undefined,
    evaluated_count:
      row.evaluated_count !== undefined
        ? Number(row.evaluated_count)
        : undefined,
    incomplete_count:
      row.incomplete_count !== undefined
        ? Number(row.incomplete_count)
        : undefined,
    total_students:
      row.total_students !== undefined ? Number(row.total_students) : undefined,
  };
}

async function fetchAttachmentsByAssignmentIds(
  assignmentIds: number[]
): Promise<Map<number, AssignmentAttachment[]>> {
  const map = new Map<number, AssignmentAttachment[]>();
  if (assignmentIds.length === 0) return map;

  const placeholders = assignmentIds.map(() => '?').join(',');
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT * FROM assignment_attachments
     WHERE assignment_id IN (${placeholders})
     ORDER BY id ASC`,
    assignmentIds
  );

  for (const row of rows) {
    const aid = Number(row.assignment_id);
    const list = map.get(aid) ?? [];
    list.push({
      id: Number(row.id),
      assignment_id: aid,
      file_url: String(row.file_url),
      original_filename: String(row.original_filename),
      mime_type: row.mime_type ? String(row.mime_type) : null,
      file_size: row.file_size != null ? Number(row.file_size) : null,
      uploaded_by: row.uploaded_by != null ? Number(row.uploaded_by) : null,
      created_at: row.created_at ? String(row.created_at) : undefined,
    });
    map.set(aid, list);
  }
  return map;
}

export const assignmentRepository = {
  async getSubjectsWithStats(
    courseId: number,
    user: { id: number; role: 'student' | 'teacher' }
  ): Promise<SubjectAssignmentSummary[]> {
    await ensureCourseStandardsSchema();
    await ensureAssignmentSchema();

    const [enrolledRows] = await pool.query<RowDataPacket[]>(
      'SELECT COUNT(*) AS cnt FROM course_enrollments WHERE course_id = ?',
      [courseId]
    );
    const totalStudents = Number(enrolledRows[0]?.cnt ?? 0);

    if (user.role === 'teacher') {
      const [rows] = await pool.query<RowDataPacket[]>(
        `SELECT cm.id, cm.course_id, c.title AS course_title, c.course_code,
          cm.module_number, cm.title, cm.duration_hours, cm.syllabus_content,
          COUNT(DISTINCT CASE WHEN a.status <> 'archived' THEN a.id END) AS total_assignments,
          COUNT(DISTINCT CASE WHEN a.status = 'published' THEN a.id END) AS published_assignments,
          COUNT(DISTINCT CASE WHEN a.status = 'closed' THEN a.id END) AS closed_assignments,
          COUNT(DISTINCT CASE WHEN a.status = 'draft' THEN a.id END) AS draft_assignments,
          COUNT(DISTINCT CASE WHEN a.status <> 'archived' THEN s.id END) AS total_submissions,
          COUNT(DISTINCT CASE WHEN a.status <> 'archived' AND s.status IN ('submitted', 'under_evaluation') THEN s.id END) AS pending_evaluations,
          COUNT(DISTINCT CASE WHEN a.status <> 'archived' AND s.status = 'evaluated' THEN s.id END) AS evaluated_count
         FROM course_modules cm
         JOIN courses c ON cm.course_id = c.id
         LEFT JOIN assignments a ON a.module_id = cm.id AND a.course_id = cm.course_id
         LEFT JOIN assignment_submissions s ON s.assignment_id = a.id
         WHERE cm.course_id = ?
         GROUP BY cm.id, cm.course_id, c.title, c.course_code, cm.module_number, cm.title, cm.duration_hours, cm.syllabus_content
         ORDER BY cm.module_number ASC, cm.id ASC`,
        [courseId]
      );
      return rows.map((r) => ({
        id: Number(r.id),
        course_id: Number(r.course_id),
        course_title: String(r.course_title),
        course_code: r.course_code ? String(r.course_code) : null,
        module_number: Number(r.module_number),
        title: String(r.title),
        duration_hours: r.duration_hours ? String(r.duration_hours) : null,
        syllabus_content: String(r.syllabus_content ?? ''),
        total_assignments: Number(r.total_assignments ?? 0),
        published_assignments: Number(r.published_assignments ?? 0),
        closed_assignments: Number(r.closed_assignments ?? 0),
        draft_assignments: Number(r.draft_assignments ?? 0),
        total_submissions: Number(r.total_submissions ?? 0),
        pending_evaluations: Number(r.pending_evaluations ?? 0),
        evaluated_count: Number(r.evaluated_count ?? 0),
        total_students: totalStudents,
      }));
    }

    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT cm.id, cm.course_id, c.title AS course_title, c.course_code,
        cm.module_number, cm.title, cm.duration_hours, cm.syllabus_content,
        COUNT(DISTINCT CASE WHEN a.status IN ('published', 'closed') THEN a.id END) AS total_assignments,
        COUNT(DISTINCT CASE WHEN a.status = 'published' THEN a.id END) AS published_assignments,
        COUNT(DISTINCT CASE WHEN a.status = 'closed' THEN a.id END) AS closed_assignments,
        0 AS draft_assignments,
        COUNT(DISTINCT CASE WHEN a.status IN ('published', 'closed') AND s.id IS NOT NULL THEN a.id END) AS total_submissions,
        COUNT(DISTINCT CASE WHEN a.status = 'published' AND (s.id IS NULL OR s.status IN ('incomplete', 'needs_resubmission')) THEN a.id END) AS pending_evaluations,
        COUNT(DISTINCT CASE WHEN a.status IN ('published', 'closed') AND s.status = 'evaluated' THEN a.id END) AS evaluated_count
       FROM course_modules cm
       JOIN courses c ON cm.course_id = c.id
       LEFT JOIN assignments a ON a.module_id = cm.id AND a.course_id = cm.course_id
       LEFT JOIN assignment_submissions s ON s.assignment_id = a.id AND s.student_id = ?
       WHERE cm.course_id = ?
       GROUP BY cm.id, cm.course_id, c.title, c.course_code, cm.module_number, cm.title, cm.duration_hours, cm.syllabus_content
       ORDER BY cm.module_number ASC, cm.id ASC`,
      [user.id, courseId]
    );

    return rows.map((r) => ({
      id: Number(r.id),
      course_id: Number(r.course_id),
      course_title: String(r.course_title),
      course_code: r.course_code ? String(r.course_code) : null,
      module_number: Number(r.module_number),
      title: String(r.title),
      duration_hours: r.duration_hours ? String(r.duration_hours) : null,
      syllabus_content: String(r.syllabus_content ?? ''),
      total_assignments: Number(r.total_assignments ?? 0),
      published_assignments: Number(r.published_assignments ?? 0),
      closed_assignments: Number(r.closed_assignments ?? 0),
      draft_assignments: 0,
      total_submissions: Number(r.total_submissions ?? 0),
      pending_evaluations: Number(r.pending_evaluations ?? 0),
      evaluated_count: Number(r.evaluated_count ?? 0),
      total_students: totalStudents,
    }));
  },

  async findSubjectById(subjectId: number): Promise<{
    id: number;
    course_id: number;
    module_number: number;
    title: string;
    duration_hours: string | null;
    course_title: string;
    course_code: string | null;
    teacher_id: number | null;
  } | null> {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT cm.id, cm.course_id, cm.module_number, cm.title, cm.duration_hours,
        c.title AS course_title, c.course_code, c.teacher_id
       FROM course_modules cm
       JOIN courses c ON cm.course_id = c.id
       WHERE cm.id = ?`,
      [subjectId]
    );
    if (!rows[0]) return null;
    const r = rows[0];
    return {
      id: Number(r.id),
      course_id: Number(r.course_id),
      module_number: Number(r.module_number),
      title: String(r.title),
      duration_hours: r.duration_hours ? String(r.duration_hours) : null,
      course_title: String(r.course_title),
      course_code: r.course_code ? String(r.course_code) : null,
      teacher_id: r.teacher_id != null ? Number(r.teacher_id) : null,
    };
  },

  async getCourseTeacherIds(courseId: number): Promise<number[]> {
    await ensureCourseStandardsSchema();
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT teacher_id FROM courses WHERE id = ? AND teacher_id IS NOT NULL
       UNION
       SELECT teacher_id FROM course_teachers WHERE course_id = ?`,
      [courseId, courseId]
    );
    return Array.from(
      new Set(rows.map((r) => Number(r.teacher_id)).filter((id) => id > 0))
    );
  },

  async findByCourse(courseId: number): Promise<Assignment[]> {
    await ensureAssignmentSchema();
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT a.*, c.title AS course_title, c.course_code,
        cm.module_number, cm.title AS module_title, cm.title AS subject_name,
        (SELECT COUNT(*) FROM assignment_submissions WHERE assignment_id = a.id) AS submission_count
      FROM assignments a
      JOIN courses c ON a.course_id = c.id
      LEFT JOIN course_modules cm ON a.module_id = cm.id
      WHERE a.course_id = ? AND a.status <> 'archived'
      ORDER BY a.created_at DESC`,
      [courseId]
    );
    const attachmentsMap = await fetchAttachmentsByAssignmentIds(
      rows.map((r) => Number(r.id))
    );
    return rows.map((r) => mapAssignmentRow(r, attachmentsMap));
  },

  async findBySubjectForTeacher(
    subjectId: number,
    includeArchived = false
  ): Promise<Assignment[]> {
    await ensureCourseStandardsSchema();
    await ensureAssignmentSchema();

    const statusFilter = includeArchived ? '' : "AND a.status <> 'archived'";
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT a.*, c.title AS course_title, c.course_code, c.teacher_id,
        cm.module_number, cm.title AS module_title, cm.title AS subject_name,
        u.full_name AS teacher_name,
        (SELECT COUNT(*) FROM course_enrollments WHERE course_id = a.course_id) AS total_students,
        (SELECT COUNT(*) FROM assignment_submissions WHERE assignment_id = a.id) AS submission_count,
        (SELECT COUNT(*) FROM assignment_submissions WHERE assignment_id = a.id AND status IN ('submitted', 'under_evaluation')) AS pending_count,
        (SELECT COUNT(*) FROM assignment_submissions WHERE assignment_id = a.id AND status = 'evaluated') AS evaluated_count,
        (SELECT COUNT(*) FROM assignment_submissions WHERE assignment_id = a.id AND status IN ('incomplete', 'needs_resubmission')) AS incomplete_count
       FROM assignments a
       JOIN courses c ON a.course_id = c.id
       LEFT JOIN course_modules cm ON a.module_id = cm.id
       LEFT JOIN users u ON COALESCE(a.created_by, c.teacher_id) = u.id
       WHERE a.module_id = ? ${statusFilter}
       ORDER BY FIELD(a.status, 'published', 'draft', 'closed', 'archived'), a.created_at DESC`,
      [subjectId]
    );
    const attachmentsMap = await fetchAttachmentsByAssignmentIds(
      rows.map((r) => Number(r.id))
    );
    return rows.map((r) => mapAssignmentRow(r, attachmentsMap));
  },

  async findBySubjectForStudent(
    subjectId: number,
    studentId: number
  ): Promise<Assignment[]> {
    await ensureAssignmentSchema();
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT a.*, c.title AS course_title, c.course_code, c.teacher_id,
        cm.module_number, cm.title AS module_title, cm.title AS subject_name,
        u.full_name AS teacher_name,
        s.id AS submission_id, s.status AS submission_status, s.marks, s.feedback,
        s.incomplete_reason, s.is_late, s.allow_resubmit, s.current_version, s.submitted_at
       FROM assignments a
       JOIN courses c ON a.course_id = c.id
       LEFT JOIN course_modules cm ON a.module_id = cm.id
       LEFT JOIN users u ON COALESCE(a.created_by, c.teacher_id) = u.id
       LEFT JOIN assignment_submissions s ON s.assignment_id = a.id AND s.student_id = ?
       WHERE a.module_id = ? AND a.status IN ('published', 'closed')
       ORDER BY COALESCE(a.due_date, a.created_at) ASC`,
      [studentId, subjectId]
    );
    const attachmentsMap = await fetchAttachmentsByAssignmentIds(
      rows.map((r) => Number(r.id))
    );
    return rows.map((r) => mapAssignmentRow(r, attachmentsMap));
  },

  async findByTeacher(teacherId: number): Promise<Assignment[]> {
    await ensureCourseStandardsSchema();
    await ensureAssignmentSchema();
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT a.*, c.title AS course_title, c.course_code,
        cm.module_number, cm.title AS module_title, cm.title AS subject_name,
        (SELECT COUNT(*) FROM course_enrollments WHERE course_id = a.course_id) AS total_students,
        (SELECT COUNT(*) FROM assignment_submissions WHERE assignment_id = a.id) AS submission_count,
        (SELECT COUNT(*) FROM assignment_submissions WHERE assignment_id = a.id AND status IN ('submitted', 'under_evaluation')) AS pending_count,
        (SELECT COUNT(*) FROM assignment_submissions WHERE assignment_id = a.id AND status = 'evaluated') AS evaluated_count,
        (SELECT COUNT(*) FROM assignment_submissions WHERE assignment_id = a.id AND status IN ('incomplete', 'needs_resubmission')) AS incomplete_count
      FROM assignments a
      JOIN courses c ON a.course_id = c.id
      LEFT JOIN course_modules cm ON a.module_id = cm.id
      WHERE (c.teacher_id = ? OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = ?))
        AND a.status <> 'archived'
      ORDER BY a.created_at DESC`,
      [teacherId, teacherId]
    );
    const attachmentsMap = await fetchAttachmentsByAssignmentIds(
      rows.map((r) => Number(r.id))
    );
    return rows.map((r) => mapAssignmentRow(r, attachmentsMap));
  },

  async findByStudent(studentId: number): Promise<Assignment[]> {
    await ensureAssignmentSchema();
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT a.*, c.title AS course_title, c.course_code,
        cm.module_number, cm.title AS module_title, cm.title AS subject_name,
        u.full_name AS teacher_name,
        s.id AS submission_id, s.status AS submission_status, s.marks, s.feedback,
        s.incomplete_reason, s.is_late, s.allow_resubmit, s.current_version, s.submitted_at
      FROM assignments a
      JOIN courses c ON a.course_id = c.id
      LEFT JOIN course_modules cm ON a.module_id = cm.id
      LEFT JOIN users u ON COALESCE(a.created_by, c.teacher_id) = u.id
      JOIN course_enrollments ce ON ce.course_id = c.id AND ce.student_id = ?
      LEFT JOIN assignment_submissions s ON s.assignment_id = a.id AND s.student_id = ?
      WHERE a.status IN ('published', 'closed')
      ORDER BY COALESCE(a.due_date, a.created_at) ASC`,
      [studentId, studentId]
    );
    const attachmentsMap = await fetchAttachmentsByAssignmentIds(
      rows.map((r) => Number(r.id))
    );
    return rows.map((r) => mapAssignmentRow(r, attachmentsMap));
  },

  async findById(id: number): Promise<Assignment | null> {
    await ensureAssignmentSchema();
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT a.*, c.title AS course_title, c.course_code, c.teacher_id,
        cm.module_number, cm.title AS module_title, cm.title AS subject_name,
        u.full_name AS teacher_name,
        (SELECT COUNT(*) FROM course_enrollments WHERE course_id = a.course_id) AS total_students,
        (SELECT COUNT(*) FROM assignment_submissions WHERE assignment_id = a.id) AS submission_count,
        (SELECT COUNT(*) FROM assignment_submissions WHERE assignment_id = a.id AND status IN ('submitted', 'under_evaluation')) AS pending_count,
        (SELECT COUNT(*) FROM assignment_submissions WHERE assignment_id = a.id AND status = 'evaluated') AS evaluated_count
      FROM assignments a
      JOIN courses c ON a.course_id = c.id
      LEFT JOIN course_modules cm ON a.module_id = cm.id
      LEFT JOIN users u ON COALESCE(a.created_by, c.teacher_id) = u.id
      WHERE a.id = ?`,
      [id]
    );
    if (!rows[0]) return null;
    const attachmentsMap = await fetchAttachmentsByAssignmentIds([id]);
    return mapAssignmentRow(rows[0], attachmentsMap);
  },

  async hasSubmissions(assignmentId: number): Promise<boolean> {
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT COUNT(*) AS cnt FROM assignment_submissions WHERE assignment_id = ?',
      [assignmentId]
    );
    return Number(rows[0]?.cnt ?? 0) > 0;
  },

  async create(data: {
    course_id: number;
    module_id?: number | null;
    title: string;
    description?: string | null;
    instructions?: string | null;
    attachment_url?: string | null;
    created_by?: number | null;
    due_date?: string | null;
    max_marks?: number;
    allowed_file_types?: string[] | null;
    max_file_size_mb?: number;
    allow_late_submission?: boolean;
    allow_resubmission?: boolean;
    status?: 'draft' | 'published' | 'closed' | 'archived';
    attachments?: Array<{
      file_url: string;
      original_filename: string;
      mime_type?: string | null;
      file_size?: number | null;
      uploaded_by?: number | null;
    }>;
  }): Promise<Assignment> {
    await ensureAssignmentSchema();
    const dueDateValue = data.due_date ? new Date(data.due_date) : null;
    const status = data.status ?? 'published';
    const publishedAt = status === 'published' ? new Date() : null;
    const firstAttachmentUrl =
      data.attachment_url || data.attachments?.[0]?.file_url || null;

    const conn: PoolConnection = await pool.getConnection();
    let newId = 0;
    try {
      await conn.beginTransaction();
      const [result] = await conn.query<ResultSetHeader>(
        `INSERT INTO assignments (
          course_id, module_id, title, description, instructions, attachment_url,
          created_by, due_date, max_marks, allowed_file_types, max_file_size_mb,
          allow_late_submission, allow_resubmission, status, published_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          data.course_id,
          data.module_id ?? null,
          data.title,
          data.description || null,
          data.instructions || null,
          firstAttachmentUrl,
          data.created_by ?? null,
          dueDateValue,
          data.max_marks || 100,
          data.allowed_file_types
            ? JSON.stringify(data.allowed_file_types)
            : null,
          data.max_file_size_mb ?? 10,
          data.allow_late_submission ? 1 : 0,
          data.allow_resubmission !== undefined
            ? data.allow_resubmission
              ? 1
              : 0
            : 1,
          status,
          publishedAt,
        ]
      );
      newId = result.insertId;

      if (data.attachments && data.attachments.length > 0) {
        for (const att of data.attachments) {
          await conn.query(
            `INSERT INTO assignment_attachments
             (assignment_id, file_url, original_filename, mime_type, file_size, uploaded_by)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [
              newId,
              att.file_url,
              att.original_filename,
              att.mime_type ?? null,
              att.file_size ?? null,
              att.uploaded_by ?? data.created_by ?? null,
            ]
          );
        }
      }

      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }

    return (await this.findById(newId))!;
  },

  async update(
    id: number,
    data: Partial<{
      module_id: number | null;
      title: string;
      description: string | null;
      instructions: string | null;
      attachment_url: string | null;
      due_date: string | null;
      max_marks: number;
      allowed_file_types: string[] | null;
      max_file_size_mb: number;
      allow_late_submission: boolean;
      allow_resubmission: boolean;
      status: AssignmentStatus;
      published_at: Date | null;
    }>,
    extraAttachments?: Array<{
      file_url: string;
      original_filename: string;
      mime_type?: string | null;
      file_size?: number | null;
      uploaded_by?: number | null;
    }>,
    removeAttachmentIds?: number[]
  ): Promise<Assignment | null> {
    await ensureAssignmentSchema();
    const fields: string[] = [];
    const values: unknown[] = [];
    const allowedFields = [
      'module_id',
      'title',
      'description',
      'instructions',
      'attachment_url',
      'due_date',
      'max_marks',
      'allowed_file_types',
      'max_file_size_mb',
      'allow_late_submission',
      'allow_resubmission',
      'status',
      'published_at',
    ] as const;

    for (const field of allowedFields) {
      if (data[field] !== undefined) {
        fields.push(`${field} = ?`);
        if (
          field === 'allow_late_submission' ||
          field === 'allow_resubmission'
        ) {
          values.push(data[field] ? 1 : 0);
        } else if (field === 'due_date') {
          values.push(data[field] ? new Date(data[field] as string) : null);
        } else if (field === 'allowed_file_types') {
          values.push(
            data[field] ? JSON.stringify(data[field]) : null
          );
        } else {
          values.push(data[field] === '' ? null : data[field]);
        }
      }
    }

    const conn: PoolConnection = await pool.getConnection();
    try {
      await conn.beginTransaction();

      if (fields.length > 0) {
        fields.push('updated_at = NOW()');
        values.push(id);
        await conn.query(
          `UPDATE assignments SET ${fields.join(', ')} WHERE id = ?`,
          values
        );
      }

      if (removeAttachmentIds && removeAttachmentIds.length > 0) {
        const ph = removeAttachmentIds.map(() => '?').join(',');
        await conn.query(
          `DELETE FROM assignment_attachments WHERE assignment_id = ? AND id IN (${ph})`,
          [id, ...removeAttachmentIds]
        );
      }

      if (extraAttachments && extraAttachments.length > 0) {
        for (const att of extraAttachments) {
          await conn.query(
            `INSERT INTO assignment_attachments
             (assignment_id, file_url, original_filename, mime_type, file_size, uploaded_by)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [
              id,
              att.file_url,
              att.original_filename,
              att.mime_type ?? null,
              att.file_size ?? null,
              att.uploaded_by ?? null,
            ]
          );
        }
      }

      // Keep legacy attachment_url synchronized with first attachment if attachments were modified
      if (
        (extraAttachments && extraAttachments.length > 0) ||
        (removeAttachmentIds && removeAttachmentIds.length > 0)
      ) {
        const [firstAttRows] = await conn.query<RowDataPacket[]>(
          'SELECT file_url FROM assignment_attachments WHERE assignment_id = ? ORDER BY id ASC LIMIT 1',
          [id]
        );
        if (firstAttRows[0]) {
          await conn.query(
            'UPDATE assignments SET attachment_url = ? WHERE id = ?',
            [String(firstAttRows[0].file_url), id]
          );
        } else if (removeAttachmentIds && removeAttachmentIds.length > 0) {
          await conn.query(
            'UPDATE assignments SET attachment_url = NULL WHERE id = ?',
            [id]
          );
        }
      }

      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }

    return this.findById(id);
  },

  async setStatus(
    id: number,
    status: AssignmentStatus
  ): Promise<Assignment | null> {
    await ensureAssignmentSchema();
    if (status === 'published') {
      await pool.query(
        `UPDATE assignments
         SET status = 'published',
             published_at = COALESCE(published_at, NOW()),
             updated_at = NOW()
         WHERE id = ?`,
        [id]
      );
    } else {
      await pool.query(
        'UPDATE assignments SET status = ?, updated_at = NOW() WHERE id = ?',
        [status, id]
      );
    }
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
    await ensureAssignmentSchema();
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT s.*, u.full_name AS student_name, u.email AS student_email,
        ev.full_name AS evaluator_name
      FROM assignment_submissions s
      JOIN users u ON s.student_id = u.id
      LEFT JOIN users ev ON s.evaluated_by = ev.id
      WHERE s.assignment_id = ?
      ORDER BY s.submitted_at DESC`,
      [assignmentId]
    );
    return rows as AssignmentSubmission[];
  },

  /**
   * Returns ALL enrolled students for the assignment's course alongside any submission record,
   * so teachers see both Submitted AND Not Submitted students in one roster.
   */
  async getAssignmentRosterWithSubmissions(
    assignmentId: number,
    courseId: number
  ): Promise<
    Array<{
      student_id: number;
      student_name: string;
      student_email: string;
      enrolled_at: string;
      submission: AssignmentSubmission | null;
    }>
  > {
    await ensureAssignmentSchema();
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT u.id AS student_id, u.full_name AS student_name, u.email AS student_email,
        ce.enrolled_at,
        s.id AS submission_id, s.assignment_id, s.file_url, s.original_filename, s.mime_type, s.file_size,
        s.submission_text, s.submitted_at, s.marks, s.feedback, s.incomplete_reason,
        s.evaluated_at, s.evaluated_by, ev.full_name AS evaluator_name,
        s.status, s.current_version, s.is_late, s.allow_resubmit,
        a.title AS assignment_title, a.max_marks, a.due_date, a.course_id, a.module_id,
        c.title AS course_title, c.course_code, cm.title AS subject_name
       FROM course_enrollments ce
       JOIN users u ON ce.student_id = u.id
       JOIN assignments a ON a.id = ?
       JOIN courses c ON a.course_id = c.id
       LEFT JOIN course_modules cm ON a.module_id = cm.id
       LEFT JOIN assignment_submissions s ON s.assignment_id = a.id AND s.student_id = u.id
       LEFT JOIN users ev ON s.evaluated_by = ev.id
       WHERE ce.course_id = ? AND u.role = 'student'
       ORDER BY u.full_name ASC`,
      [assignmentId, courseId]
    );

    return rows.map((r) => ({
      student_id: Number(r.student_id),
      student_name: String(r.student_name),
      student_email: String(r.student_email),
      enrolled_at: String(r.enrolled_at),
      submission: r.submission_id
        ? ({
            id: Number(r.submission_id),
            assignment_id: Number(r.assignment_id),
            student_id: Number(r.student_id),
            file_url: r.file_url ? String(r.file_url) : null,
            original_filename: r.original_filename
              ? String(r.original_filename)
              : null,
            mime_type: r.mime_type ? String(r.mime_type) : null,
            file_size: r.file_size != null ? Number(r.file_size) : null,
            submission_text: r.submission_text
              ? String(r.submission_text)
              : null,
            submitted_at: String(r.submitted_at),
            marks: r.marks != null ? Number(r.marks) : null,
            feedback: r.feedback ? String(r.feedback) : null,
            incomplete_reason: r.incomplete_reason
              ? String(r.incomplete_reason)
              : null,
            evaluated_at: r.evaluated_at ? String(r.evaluated_at) : null,
            evaluated_by:
              r.evaluated_by != null ? Number(r.evaluated_by) : null,
            evaluator_name: r.evaluator_name ? String(r.evaluator_name) : null,
            status: (r.status as SubmissionStatus) || 'submitted',
            current_version: Number(r.current_version ?? 1),
            is_late: Boolean(r.is_late),
            allow_resubmit: Boolean(r.allow_resubmit),
            student_name: String(r.student_name),
            student_email: String(r.student_email),
            assignment_title: String(r.assignment_title),
            max_marks: Number(r.max_marks ?? 100),
            due_date: r.due_date ? String(r.due_date) : null,
            course_id: Number(r.course_id),
            course_title: String(r.course_title),
            course_code: r.course_code ? String(r.course_code) : null,
            module_id: r.module_id != null ? Number(r.module_id) : null,
            subject_name: r.subject_name ? String(r.subject_name) : null,
          } as AssignmentSubmission)
        : null,
    }));
  },

  async getSubmissionById(
    submissionId: number
  ): Promise<AssignmentSubmission | null> {
    await ensureAssignmentSchema();
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT s.*, u.full_name AS student_name, u.email AS student_email,
        ev.full_name AS evaluator_name,
        a.title AS assignment_title, a.max_marks, a.due_date, a.course_id, a.module_id,
        c.title AS course_title, c.course_code, c.teacher_id,
        cm.title AS subject_name
      FROM assignment_submissions s
      JOIN users u ON s.student_id = u.id
      JOIN assignments a ON s.assignment_id = a.id
      JOIN courses c ON a.course_id = c.id
      LEFT JOIN course_modules cm ON a.module_id = cm.id
      LEFT JOIN users ev ON s.evaluated_by = ev.id
      WHERE s.id = ?`,
      [submissionId]
    );
    if (!rows[0]) return null;
    const sub = rows[0] as AssignmentSubmission;
    const [versions, evalHistory] = await Promise.all([
      this.getSubmissionVersions(submissionId),
      this.getEvaluationHistory(submissionId),
    ]);
    sub.versions = versions;
    sub.evaluation_history = evalHistory;
    return sub;
  },

  async getSubmissionVersions(
    submissionId: number
  ): Promise<SubmissionVersion[]> {
    await ensureAssignmentSchema();
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT * FROM assignment_submission_versions
       WHERE submission_id = ?
       ORDER BY version_number DESC`,
      [submissionId]
    );
    return rows as SubmissionVersion[];
  },

  async getEvaluationHistory(
    submissionId: number
  ): Promise<SubmissionEvaluationRecord[]> {
    await ensureAssignmentSchema();
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT eh.*, u.full_name AS evaluator_name
       FROM assignment_evaluation_history eh
       LEFT JOIN users u ON eh.evaluator_id = u.id
       WHERE eh.submission_id = ?
       ORDER BY eh.evaluated_at DESC, eh.id DESC`,
      [submissionId]
    );
    return rows as SubmissionEvaluationRecord[];
  },

  async getStudentSubmission(
    assignmentId: number,
    studentId: number
  ): Promise<AssignmentSubmission | null> {
    await ensureAssignmentSchema();
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT s.*, ev.full_name AS evaluator_name
       FROM assignment_submissions s
       LEFT JOIN users ev ON s.evaluated_by = ev.id
       WHERE s.assignment_id = ? AND s.student_id = ?`,
      [assignmentId, studentId]
    );
    if (!rows[0]) return null;
    const sub = rows[0] as AssignmentSubmission;
    const [versions, evalHistory] = await Promise.all([
      this.getSubmissionVersions(sub.id),
      this.getEvaluationHistory(sub.id),
    ]);
    sub.versions = versions;
    sub.evaluation_history = evalHistory;
    return sub;
  },

  async createSubmission(data: {
    assignment_id: number;
    student_id: number;
    file_url: string | null;
    original_filename?: string | null;
    mime_type?: string | null;
    file_size?: number | null;
    submission_text: string | null;
    is_late?: boolean;
  }): Promise<AssignmentSubmission> {
    await ensureAssignmentSchema();
    const conn = await pool.getConnection();
    let subId = 0;
    try {
      await conn.beginTransaction();
      const [result] = await conn.query<ResultSetHeader>(
        `INSERT INTO assignment_submissions (
          assignment_id, student_id, file_url, original_filename, mime_type, file_size,
          submission_text, status, current_version, is_late, allow_resubmit
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'submitted', 1, ?, FALSE)`,
        [
          data.assignment_id,
          data.student_id,
          data.file_url || null,
          data.original_filename || null,
          data.mime_type || null,
          data.file_size ?? null,
          data.submission_text || null,
          data.is_late ? 1 : 0,
        ]
      );
      subId = result.insertId;

      await conn.query(
        `INSERT INTO assignment_submission_versions (
          submission_id, version_number, file_url, original_filename, mime_type, file_size,
          submission_text, is_late
        ) VALUES (?, 1, ?, ?, ?, ?, ?, ?)`,
        [
          subId,
          data.file_url || null,
          data.original_filename || null,
          data.mime_type || null,
          data.file_size ?? null,
          data.submission_text || null,
          data.is_late ? 1 : 0,
        ]
      );

      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }

    return (await this.getSubmissionById(subId))!;
  },

  async resubmitSubmission(
    submissionId: number,
    data: {
      file_url: string | null;
      original_filename?: string | null;
      mime_type?: string | null;
      file_size?: number | null;
      submission_text: string | null;
      is_late: boolean;
    }
  ): Promise<AssignmentSubmission> {
    await ensureAssignmentSchema();
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      // Ensure v1 exists in version history if record predates migration
      const [verRows] = await conn.query<RowDataPacket[]>(
        'SELECT COALESCE(MAX(version_number), 0) AS max_ver FROM assignment_submission_versions WHERE submission_id = ?',
        [submissionId]
      );
      const maxVer = Number(verRows[0]?.max_ver ?? 0);
      if (maxVer === 0) {
        const [curRows] = await conn.query<RowDataPacket[]>(
          'SELECT file_url, original_filename, mime_type, file_size, submission_text, is_late, submitted_at FROM assignment_submissions WHERE id = ?',
          [submissionId]
        );
        if (curRows[0]) {
          await conn.query(
            `INSERT INTO assignment_submission_versions (
              submission_id, version_number, file_url, original_filename, mime_type, file_size,
              submission_text, is_late, submitted_at
            ) VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?)`,
            [
              submissionId,
              curRows[0].file_url ?? null,
              curRows[0].original_filename ?? null,
              curRows[0].mime_type ?? null,
              curRows[0].file_size ?? null,
              curRows[0].submission_text ?? null,
              curRows[0].is_late ? 1 : 0,
              curRows[0].submitted_at,
            ]
          );
        }
      }

      const nextVersion = Math.max(1, maxVer) + 1;

      await conn.query(
        `INSERT INTO assignment_submission_versions (
          submission_id, version_number, file_url, original_filename, mime_type, file_size,
          submission_text, is_late
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          submissionId,
          nextVersion,
          data.file_url || null,
          data.original_filename || null,
          data.mime_type || null,
          data.file_size ?? null,
          data.submission_text || null,
          data.is_late ? 1 : 0,
        ]
      );

      await conn.query(
        `UPDATE assignment_submissions
         SET file_url = ?, original_filename = ?, mime_type = ?, file_size = ?,
             submission_text = ?, submitted_at = NOW(), status = 'submitted',
             current_version = ?, is_late = ?, allow_resubmit = FALSE
         WHERE id = ?`,
        [
          data.file_url || null,
          data.original_filename || null,
          data.mime_type || null,
          data.file_size ?? null,
          data.submission_text || null,
          nextVersion,
          data.is_late ? 1 : 0,
          submissionId,
        ]
      );

      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }

    return (await this.getSubmissionById(submissionId))!;
  },

  async evaluateSubmission(
    submissionId: number,
    marks: number | null,
    feedback?: string | null,
    options?: {
      evaluation_status?: EvaluationStatus;
      incomplete_reason?: string | null;
      allow_resubmit?: boolean;
      evaluator_id?: number | null;
      max_marks?: number;
      current_version?: number;
    }
  ): Promise<AssignmentSubmission | null> {
    await ensureAssignmentSchema();
    const evalStatus: EvaluationStatus =
      options?.evaluation_status ?? 'evaluated';
    const allowResubmit =
      options?.allow_resubmit !== undefined
        ? options.allow_resubmit
        : evalStatus === 'incomplete' || evalStatus === 'needs_resubmission';

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      await conn.query(
        `UPDATE assignment_submissions
         SET marks = ?, feedback = ?, incomplete_reason = ?, status = ?,
             evaluated_at = NOW(), evaluated_by = ?, allow_resubmit = ?
         WHERE id = ?`,
        [
          evalStatus === 'evaluated' ? (marks ?? 0) : (marks ?? null),
          feedback || null,
          options?.incomplete_reason || null,
          evalStatus,
          options?.evaluator_id ?? null,
          allowResubmit ? 1 : 0,
          submissionId,
        ]
      );

      await conn.query(
        `INSERT INTO assignment_evaluation_history (
          submission_id, version_number, evaluator_id, marks, max_marks,
          status, feedback, incomplete_reason
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          submissionId,
          options?.current_version ?? 1,
          options?.evaluator_id ?? null,
          evalStatus === 'evaluated' ? (marks ?? 0) : (marks ?? null),
          options?.max_marks ?? 100,
          evalStatus,
          feedback || null,
          options?.incomplete_reason || null,
        ]
      );

      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }

    return this.getSubmissionById(submissionId);
  },

  async reopenSubmissionForResubmit(
    submissionId: number,
    teacherId: number,
    reason: string,
    maxMarks: number,
    currentVersion: number
  ): Promise<AssignmentSubmission | null> {
    return this.evaluateSubmission(submissionId, null, reason, {
      evaluation_status: 'needs_resubmission',
      incomplete_reason: reason,
      allow_resubmit: true,
      evaluator_id: teacherId,
      max_marks: maxMarks,
      current_version: currentVersion,
    });
  },

  async getStudentSubmissions(
    studentId: number,
    filters?: { course_id?: string; module_id?: string; status?: string }
  ): Promise<AssignmentSubmission[]> {
    await ensureAssignmentSchema();
    let query = `
      SELECT s.*, a.title AS assignment_title, a.max_marks, a.due_date,
        a.course_id, a.module_id, a.allow_resubmission,
        c.title AS course_title, c.course_code,
        cm.title AS subject_name,
        ev.full_name AS evaluator_name
      FROM assignment_submissions s
      JOIN assignments a ON s.assignment_id = a.id
      JOIN courses c ON a.course_id = c.id
      LEFT JOIN course_modules cm ON a.module_id = cm.id
      LEFT JOIN users ev ON s.evaluated_by = ev.id
      WHERE s.student_id = ?
    `;
    const params: unknown[] = [studentId];

    if (filters?.course_id) {
      query += ' AND a.course_id = ?';
      params.push(parseInt(filters.course_id, 10));
    }
    if (filters?.module_id) {
      query += ' AND a.module_id = ?';
      params.push(parseInt(filters.module_id, 10));
    }
    if (filters?.status) {
      query += ' AND s.status = ?';
      params.push(filters.status);
    }

    query += ' ORDER BY s.submitted_at DESC';
    const [rows] = await pool.query<RowDataPacket[]>(query, params);
    return rows as AssignmentSubmission[];
  },

  async getTeacherPendingSubmissions(
    teacherId: number
  ): Promise<AssignmentSubmission[]> {
    await ensureCourseStandardsSchema();
    await ensureAssignmentSchema();
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT s.*, u.full_name AS student_name, u.email AS student_email,
        a.title AS assignment_title, a.course_id, a.module_id,
        c.title AS course_title, c.course_code, a.max_marks,
        cm.title AS subject_name
      FROM assignment_submissions s
      JOIN users u ON s.student_id = u.id
      JOIN assignments a ON s.assignment_id = a.id
      JOIN courses c ON a.course_id = c.id
      LEFT JOIN course_modules cm ON a.module_id = cm.id
      WHERE (c.teacher_id = ? OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = ?))
        AND s.status IN ('submitted', 'under_evaluation')
      ORDER BY s.submitted_at ASC`,
      [teacherId, teacherId]
    );
    return rows as AssignmentSubmission[];
  },

  async getAllTeacherSubmissions(
    teacherId: number,
    filters: {
      course_id?: string;
      module_id?: string;
      assignment_id?: string;
      status?: string;
    } = {}
  ): Promise<AssignmentSubmission[]> {
    await ensureCourseStandardsSchema();
    await ensureAssignmentSchema();
    let query = `
      SELECT s.*, u.full_name AS student_name, u.email AS student_email,
        a.title AS assignment_title, a.course_id, a.module_id, a.max_marks,
        a.due_date, c.title AS course_title, c.course_code,
        cm.title AS subject_name, ev.full_name AS evaluator_name
      FROM assignment_submissions s
      JOIN users u ON s.student_id = u.id
      JOIN assignments a ON s.assignment_id = a.id
      JOIN courses c ON a.course_id = c.id
      LEFT JOIN course_modules cm ON a.module_id = cm.id
      LEFT JOIN users ev ON s.evaluated_by = ev.id
      WHERE (c.teacher_id = ? OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = ?))
    `;
    const params: unknown[] = [teacherId, teacherId];

    if (filters.course_id) {
      query += ' AND a.course_id = ?';
      params.push(parseInt(filters.course_id, 10));
    }
    if (filters.module_id) {
      query += ' AND a.module_id = ?';
      params.push(parseInt(filters.module_id, 10));
    }
    if (filters.assignment_id) {
      query += ' AND s.assignment_id = ?';
      params.push(parseInt(filters.assignment_id, 10));
    }
    if (
      filters.status &&
      [
        'submitted',
        'under_evaluation',
        'evaluated',
        'incomplete',
        'needs_resubmission',
      ].includes(filters.status)
    ) {
      query += ' AND s.status = ?';
      params.push(filters.status);
    }

    query += ' ORDER BY s.submitted_at DESC';
    const [rows] = await pool.query<RowDataPacket[]>(query, params);
    return rows as AssignmentSubmission[];
  },
};
