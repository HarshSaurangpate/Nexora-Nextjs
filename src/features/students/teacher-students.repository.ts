import { RowDataPacket } from 'mysql2/promise';
import { pool } from '@/lib/db/pool';
import { ensureCourseStandardsSchema } from '@/features/courses/course.schema';
import { ensureAssignmentSchema } from '@/features/assignments/assignment.schema';
import { OFFICIAL_COURSE_CODES } from '@/lib/courses/official-courses';
import {
  AttendanceStatus,
  StudentAcademicSummary,
  StudentAssignmentPerformanceItem,
  StudentAttendanceDetailRecord,
  StudentAttendanceSummaryByCourse,
  StudentCourseProgressItem,
  StudentQuizPerformanceItem,
  SubmissionStatus,
  TeacherStudentCourseBadge,
  TeacherStudentDashboardStats,
  TeacherStudentDirectoryItem,
} from '@/types';
import { ensureStudentManagementSchema } from './student-management.schema';
import { TeacherStudentsQuery } from '@/lib/validations/student';

const OFFICIAL_CODES_PH = OFFICIAL_COURSE_CODES.map(() => '?').join(', ');
const TEACHER_COURSE_PREDICATE =
  '(c.teacher_id = ? OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = ?))';

export interface SafeStudentUserRecord {
  id: number;
  full_name: string;
  email: string;
  avatar_url: string | null;
  is_email_verified: boolean;
  created_at: string;
  updated_at: string | null;
}

export const teacherStudentsRepository = {
  async findAuthorizedCourseIdsForTeacher(teacherId: number): Promise<number[]> {
    await ensureCourseStandardsSchema();
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT c.id
       FROM courses c
       WHERE c.course_code IN (${OFFICIAL_CODES_PH})
         AND ${TEACHER_COURSE_PREDICATE}`,
      [...OFFICIAL_COURSE_CODES, teacherId, teacherId]
    );
    return rows.map((r) => Number(r.id));
  },

  async findSafeStudentById(
    studentId: number
  ): Promise<SafeStudentUserRecord | null> {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT id, full_name, email, avatar_url, is_email_verified, created_at, updated_at
       FROM users
       WHERE id = ? AND role = 'student'
       LIMIT 1`,
      [studentId]
    );
    if (!rows[0]) return null;
    const r = rows[0];
    return {
      id: Number(r.id),
      full_name: String(r.full_name),
      email: String(r.email),
      avatar_url: r.avatar_url ? String(r.avatar_url) : null,
      is_email_verified: Boolean(r.is_email_verified),
      created_at: String(r.created_at),
      updated_at: r.updated_at ? String(r.updated_at) : null,
    };
  },

  async isStudentInTeacherCourses(
    teacherId: number,
    studentId: number,
    courseId?: number
  ): Promise<boolean> {
    await ensureCourseStandardsSchema();
    let sql = `
      SELECT 1
      FROM course_enrollments ce
      JOIN courses c ON ce.course_id = c.id
      WHERE ce.student_id = ?
        AND c.course_code IN (${OFFICIAL_CODES_PH})
        AND ${TEACHER_COURSE_PREDICATE}
    `;
    const params: unknown[] = [
      studentId,
      ...OFFICIAL_COURSE_CODES,
      teacherId,
      teacherId,
    ];

    if (courseId) {
      sql += ' AND c.id = ?';
      params.push(courseId);
    }

    sql += ' LIMIT 1';
    const [rows] = await pool.query<RowDataPacket[]>(sql, params);
    return rows.length > 0;
  },

  async getDirectory(
    teacherId: number,
    query: TeacherStudentsQuery
  ): Promise<{
    stats: TeacherStudentDashboardStats;
    students: TeacherStudentDirectoryItem[];
    pagination: {
      page: number;
      limit: number;
      total: number;
      total_pages: number;
    };
  }> {
    await ensureCourseStandardsSchema();
    await ensureAssignmentSchema();
    await ensureStudentManagementSchema();

    const baseScopeSql = `
      FROM course_enrollments ce
      JOIN users u ON ce.student_id = u.id AND u.role = 'student'
      JOIN courses c ON ce.course_id = c.id
      WHERE c.course_code IN (${OFFICIAL_CODES_PH})
        AND ${TEACHER_COURSE_PREDICATE}
        ${query.course_id ? 'AND c.id = ?' : ''}
    `;
    const baseScopeParams: unknown[] = [
      ...OFFICIAL_COURSE_CODES,
      teacherId,
      teacherId,
      ...(query.course_id ? [query.course_id] : []),
    ];

    // 1. Dashboard summary stats scoped strictly to teacher's authorized courses (or selected course)
    const [[aggStats]] = await pool.query<RowDataPacket[]>(
      `SELECT
        COUNT(DISTINCT u.id) AS total_students,
        COUNT(DISTINCT CASE WHEN u.is_email_verified = 1 THEN u.id END) AS active_students,
        COUNT(DISTINCT ce.id) AS total_enrollments
       ${baseScopeSql}`,
      baseScopeParams
    );

    const [[assignedCourseRow]] = await pool.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS cnt
       FROM courses c
       WHERE c.course_code IN (${OFFICIAL_CODES_PH})
         AND ${TEACHER_COURSE_PREDICATE}`,
      [...OFFICIAL_COURSE_CODES, teacherId, teacherId]
    );

    const stats: TeacherStudentDashboardStats = {
      total_students: Number(aggStats?.total_students ?? 0),
      active_students: Number(aggStats?.active_students ?? 0),
      total_assigned_courses: Number(assignedCourseRow?.cnt ?? 0),
      total_enrollments: Number(aggStats?.total_enrollments ?? 0),
    };

    // 2. Filtered count + paginated deduplicated student directory
    const filterClauses: string[] = [];
    const filterParams: unknown[] = [];

    if (query.search) {
      const likeTerm = `%${query.search}%`;
      const numericId = Number(query.search);
      if (Number.isInteger(numericId) && numericId > 0) {
        filterClauses.push(
          '(u.full_name LIKE ? OR u.email LIKE ? OR u.id = ?)'
        );
        filterParams.push(likeTerm, likeTerm, numericId);
      } else {
        filterClauses.push('(u.full_name LIKE ? OR u.email LIKE ?)');
        filterParams.push(likeTerm, likeTerm);
      }
    }

    if (query.account_status === 'verified') {
      filterClauses.push('u.is_email_verified = 1');
    } else if (query.account_status === 'unverified') {
      filterClauses.push('u.is_email_verified = 0');
    }

    const extraWhere =
      filterClauses.length > 0 ? ` AND ${filterClauses.join(' AND ')}` : '';
    const fullParams = [...baseScopeParams, ...filterParams];

    const [[countRow]] = await pool.query<RowDataPacket[]>(
      `SELECT COUNT(DISTINCT u.id) AS total ${baseScopeSql} ${extraWhere}`,
      fullParams
    );
    const total = Number(countRow?.total ?? 0);
    const totalPages = Math.max(1, Math.ceil(total / query.limit));
    const safePage = Math.min(query.page, totalPages);
    const offset = (safePage - 1) * query.limit;

    const orderSql =
      query.sort === 'name_asc'
        ? 'u.full_name ASC, u.id ASC'
        : query.sort === 'name_desc'
          ? 'u.full_name DESC, u.id DESC'
          : query.sort === 'id_asc'
            ? 'u.id ASC'
            : 'latest_enrolled_at DESC, u.id DESC';

    const [studentRows] = await pool.query<RowDataPacket[]>(
      `SELECT
        u.id,
        u.full_name,
        u.email,
        u.avatar_url,
        u.is_email_verified,
        u.created_at AS registration_date,
        MIN(ce.enrolled_at) AS first_enrolled_at,
        MAX(ce.enrolled_at) AS latest_enrolled_at
       ${baseScopeSql}
       ${extraWhere}
       GROUP BY u.id, u.full_name, u.email, u.avatar_url, u.is_email_verified, u.created_at
       ORDER BY ${orderSql}
       LIMIT ? OFFSET ?`,
      [...fullParams, query.limit, offset]
    );

    if (studentRows.length === 0) {
      return {
        stats,
        students: [],
        pagination: {
          page: safePage,
          limit: query.limit,
          total,
          total_pages: totalPages,
        },
      };
    }

    const studentIds = studentRows.map((r) => Number(r.id));
    const stuPh = studentIds.map(() => '?').join(', ');
    const courseScopeFilter = query.course_id ? 'AND c.id = ?' : '';
    const batchBaseParams: unknown[] = [
      ...studentIds,
      ...OFFICIAL_COURSE_CODES,
      teacherId,
      teacherId,
      ...(query.course_id ? [query.course_id] : []),
    ];

    // 3. Batch fetch authorized course badges, assignment stats, quiz completions, and attendance in parallel (NO N+1 queries)
    const [
      [badgeRows],
      [assignStatsRows],
      [quizStatsRows],
      [attStatsRows],
    ] = await Promise.all([
      pool.query<RowDataPacket[]>(
        `SELECT ce.student_id, c.id AS course_id, c.course_code, c.title, c.category, ce.enrolled_at
         FROM course_enrollments ce
         JOIN courses c ON ce.course_id = c.id
         WHERE ce.student_id IN (${stuPh})
           AND c.course_code IN (${OFFICIAL_CODES_PH})
           AND ${TEACHER_COURSE_PREDICATE}
           ${courseScopeFilter}
         ORDER BY ce.enrolled_at DESC`,
        batchBaseParams
      ),
      pool.query<RowDataPacket[]>(
        `SELECT ce.student_id,
          COUNT(DISTINCT CASE WHEN a.status IN ('published', 'closed') THEN a.id END) AS total_assignments,
          COUNT(DISTINCT CASE WHEN a.status IN ('published', 'closed') AND s.id IS NOT NULL THEN a.id END) AS submitted_assignments
         FROM course_enrollments ce
         JOIN courses c ON ce.course_id = c.id
         LEFT JOIN assignments a ON a.course_id = c.id
         LEFT JOIN assignment_submissions s ON s.assignment_id = a.id AND s.student_id = ce.student_id
         WHERE ce.student_id IN (${stuPh})
           AND c.course_code IN (${OFFICIAL_CODES_PH})
           AND ${TEACHER_COURSE_PREDICATE}
           ${courseScopeFilter}
         GROUP BY ce.student_id`,
        batchBaseParams
      ),
      pool.query<RowDataPacket[]>(
        `SELECT qa.student_id, COUNT(DISTINCT qa.id) AS completed_quizzes
         FROM quiz_attempts qa
         JOIN quizzes q ON qa.quiz_id = q.id
         JOIN courses c ON q.course_id = c.id
         WHERE qa.student_id IN (${stuPh})
           AND qa.is_completed = 1
           AND c.course_code IN (${OFFICIAL_CODES_PH})
           AND ${TEACHER_COURSE_PREDICATE}
           ${courseScopeFilter}
         GROUP BY qa.student_id`,
        batchBaseParams
      ),
      pool.query<RowDataPacket[]>(
        `SELECT att.student_id,
          COUNT(*) AS total,
          COALESCE(SUM(CASE WHEN att.status IN ('present', 'late') THEN 1 ELSE 0 END), 0) AS attended
         FROM attendance att
         JOIN courses c ON att.course_id = c.id
         WHERE att.student_id IN (${stuPh})
           AND c.course_code IN (${OFFICIAL_CODES_PH})
           AND ${TEACHER_COURSE_PREDICATE}
           ${courseScopeFilter}
         GROUP BY att.student_id`,
        batchBaseParams
      ),
    ]);

    const badgesByStudent = new Map<number, TeacherStudentCourseBadge[]>();
    for (const r of badgeRows) {
      const sid = Number(r.student_id);
      const list = badgesByStudent.get(sid) ?? [];
      list.push({
        course_id: Number(r.course_id),
        course_code: String(r.course_code),
        title: String(r.title),
        category: r.category ? String(r.category) : null,
        enrolled_at: String(r.enrolled_at),
      });
      badgesByStudent.set(sid, list);
    }

    const assignMap = new Map<
      number,
      { submitted: number; total: number }
    >();
    for (const r of assignStatsRows) {
      assignMap.set(Number(r.student_id), {
        submitted: Number(r.submitted_assignments ?? 0),
        total: Number(r.total_assignments ?? 0),
      });
    }

    const quizMap = new Map<number, number>();
    for (const r of quizStatsRows) {
      quizMap.set(Number(r.student_id), Number(r.completed_quizzes ?? 0));
    }

    const attMap = new Map<number, number | null>();
    for (const r of attStatsRows) {
      const tot = Number(r.total ?? 0);
      const attended = Number(r.attended ?? 0);
      attMap.set(
        Number(r.student_id),
        tot > 0 ? Math.round((attended / tot) * 100) : null
      );
    }

    const students: TeacherStudentDirectoryItem[] = studentRows.map((r) => {
      const id = Number(r.id);
      const coursesList = badgesByStudent.get(id) ?? [];
      const aStat = assignMap.get(id) ?? { submitted: 0, total: 0 };
      return {
        id,
        full_name: String(r.full_name),
        email: String(r.email),
        avatar_url: r.avatar_url ? String(r.avatar_url) : null,
        is_email_verified: Boolean(r.is_email_verified),
        registration_date: String(r.registration_date),
        enrolled_courses: coursesList,
        enrolled_course_count: coursesList.length,
        first_enrolled_at: r.first_enrolled_at
          ? String(r.first_enrolled_at)
          : null,
        latest_enrolled_at: r.latest_enrolled_at
          ? String(r.latest_enrolled_at)
          : null,
        submitted_assignments: aStat.submitted,
        total_assignments: aStat.total,
        completed_quizzes: quizMap.get(id) ?? 0,
        attendance_percentage: attMap.get(id) ?? null,
      };
    });

    return {
      stats,
      students,
      pagination: {
        page: safePage,
        limit: query.limit,
        total,
        total_pages: totalPages,
      },
    };
  },

  async getStudentAuthorizedCourses(
    teacherId: number,
    studentId: number,
    courseId?: number
  ): Promise<StudentCourseProgressItem[]> {
    await ensureCourseStandardsSchema();
    await ensureAssignmentSchema();

    let sql = `
      SELECT c.id AS course_id, c.course_code, c.title, c.category, ce.enrolled_at,
        (SELECT COUNT(*) FROM course_modules cm WHERE cm.course_id = c.id) AS total_modules,
        (SELECT COUNT(*) FROM assignments a WHERE a.course_id = c.id AND a.status IN ('published', 'closed')) AS total_assignments,
        (SELECT COUNT(*) FROM assignment_submissions s JOIN assignments a ON s.assignment_id = a.id WHERE a.course_id = c.id AND a.status IN ('published', 'closed') AND s.student_id = ce.student_id) AS submitted_assignments,
        (SELECT COUNT(*) FROM assignment_submissions s JOIN assignments a ON s.assignment_id = a.id WHERE a.course_id = c.id AND a.status IN ('published', 'closed') AND s.student_id = ce.student_id AND s.status = 'evaluated') AS evaluated_assignments,
        (SELECT COUNT(*) FROM quizzes q WHERE q.course_id = c.id AND q.is_published = 1) AS total_quizzes,
        (SELECT COUNT(*) FROM quiz_attempts qa JOIN quizzes q ON qa.quiz_id = q.id WHERE q.course_id = c.id AND qa.student_id = ce.student_id AND qa.is_completed = 1) AS completed_quizzes,
        (SELECT ROUND(AVG((qa.total_marks / NULLIF(q.max_marks, 0)) * 100), 1) FROM quiz_attempts qa JOIN quizzes q ON qa.quiz_id = q.id WHERE q.course_id = c.id AND qa.student_id = ce.student_id AND qa.is_completed = 1) AS avg_quiz_percentage,
        (SELECT COUNT(*) FROM attendance att WHERE att.course_id = c.id AND att.student_id = ce.student_id) AS attendance_total,
        (SELECT COALESCE(SUM(CASE WHEN att.status = 'present' THEN 1 ELSE 0 END), 0) FROM attendance att WHERE att.course_id = c.id AND att.student_id = ce.student_id) AS attendance_present,
        (SELECT COALESCE(SUM(CASE WHEN att.status = 'late' THEN 1 ELSE 0 END), 0) FROM attendance att WHERE att.course_id = c.id AND att.student_id = ce.student_id) AS attendance_late,
        (SELECT COALESCE(SUM(CASE WHEN att.status = 'absent' THEN 1 ELSE 0 END), 0) FROM attendance att WHERE att.course_id = c.id AND att.student_id = ce.student_id) AS attendance_absent
      FROM course_enrollments ce
      JOIN courses c ON ce.course_id = c.id
      WHERE ce.student_id = ?
        AND c.course_code IN (${OFFICIAL_CODES_PH})
        AND ${TEACHER_COURSE_PREDICATE}
    `;
    const params: unknown[] = [
      studentId,
      ...OFFICIAL_COURSE_CODES,
      teacherId,
      teacherId,
    ];
    if (courseId) {
      sql += ' AND c.id = ?';
      params.push(courseId);
    }
    sql += ' ORDER BY ce.enrolled_at DESC';

    const [rows] = await pool.query<RowDataPacket[]>(sql, params);
    return rows.map((r) => {
      const totalMod = Number(r.total_modules ?? 0);
      const totalA = Number(r.total_assignments ?? 0);
      const subA = Number(r.submitted_assignments ?? 0);
      const evalA = Number(r.evaluated_assignments ?? 0);
      const attTot = Number(r.attendance_total ?? 0);
      const attPres = Number(r.attendance_present ?? 0);
      const attLate = Number(r.attendance_late ?? 0);
      const attAbs = Number(r.attendance_absent ?? 0);

      const completionPct =
        totalA > 0
          ? Math.min(100, Math.round((subA / totalA) * 100))
          : totalMod > 0
            ? 100
            : 0;

      return {
        course_id: Number(r.course_id),
        course_code: String(r.course_code),
        title: String(r.title),
        category: r.category ? String(r.category) : null,
        enrolled_at: String(r.enrolled_at),
        total_modules: totalMod,
        total_assignments: totalA,
        submitted_assignments: subA,
        evaluated_assignments: evalA,
        pending_assignments: Math.max(0, totalA - subA),
        completion_percentage: completionPct,
        total_quizzes: Number(r.total_quizzes ?? 0),
        completed_quizzes: Number(r.completed_quizzes ?? 0),
        avg_quiz_percentage:
          r.avg_quiz_percentage != null
            ? Number(r.avg_quiz_percentage)
            : null,
        attendance_total: attTot,
        attendance_present: attPres,
        attendance_late: attLate,
        attendance_absent: attAbs,
        attendance_percentage:
          attTot > 0 ? Math.round(((attPres + attLate) / attTot) * 100) : null,
      };
    });
  },

  async getStudentAcademicSummary(
    teacherId: number,
    studentId: number,
    courseId?: number
  ): Promise<StudentAcademicSummary> {
    await ensureCourseStandardsSchema();
    await ensureAssignmentSchema();

    const courseFilter = courseId ? 'AND c.id = ?' : '';
    const scopeParams: unknown[] = [
      studentId,
      ...OFFICIAL_COURSE_CODES,
      teacherId,
      teacherId,
      ...(courseId ? [courseId] : []),
    ];

    const [[[assignRow]], [[quizRow]], [[qbRow]], [[attRow]], [[modRow]]] =
      await Promise.all([
        pool.query<RowDataPacket[]>(
          `SELECT
            COUNT(DISTINCT CASE WHEN a.status IN ('published', 'closed') THEN a.id END) AS total_assignments,
            COUNT(DISTINCT CASE WHEN a.status IN ('published', 'closed') AND s.id IS NOT NULL THEN a.id END) AS submitted_assignments,
            COUNT(DISTINCT CASE WHEN a.status IN ('published', 'closed') AND s.status = 'evaluated' THEN a.id END) AS evaluated_assignments,
            COUNT(DISTINCT CASE WHEN a.status IN ('published', 'closed') AND s.status IN ('incomplete', 'needs_resubmission') THEN a.id END) AS incomplete_assignments,
            ROUND(AVG(CASE WHEN s.status = 'evaluated' AND s.marks IS NOT NULL THEN (s.marks / NULLIF(a.max_marks, 0)) * 100 END), 1) AS avg_assignment_percentage
           FROM course_enrollments ce
           JOIN courses c ON ce.course_id = c.id
           LEFT JOIN assignments a ON a.course_id = c.id
           LEFT JOIN assignment_submissions s ON s.assignment_id = a.id AND s.student_id = ce.student_id
           WHERE ce.student_id = ?
             AND c.course_code IN (${OFFICIAL_CODES_PH})
             AND ${TEACHER_COURSE_PREDICATE}
             ${courseFilter}`,
          scopeParams
        ),
        pool.query<RowDataPacket[]>(
          `SELECT
            COUNT(DISTINCT CASE WHEN q.is_published = 1 THEN q.id END) AS total_quizzes,
            COUNT(DISTINCT CASE WHEN qa.is_completed = 1 THEN qa.id END) AS completed_quizzes,
            ROUND(AVG(CASE WHEN qa.is_completed = 1 THEN (qa.total_marks / NULLIF(q.max_marks, 0)) * 100 END), 1) AS avg_quiz_percentage
           FROM course_enrollments ce
           JOIN courses c ON ce.course_id = c.id
           LEFT JOIN quizzes q ON q.course_id = c.id
           LEFT JOIN quiz_attempts qa ON qa.quiz_id = q.id AND qa.student_id = ce.student_id
           WHERE ce.student_id = ?
             AND c.course_code IN (${OFFICIAL_CODES_PH})
             AND ${TEACHER_COURSE_PREDICATE}
             ${courseFilter}`,
          scopeParams
        ),
        pool.query<RowDataPacket[]>(
          `SELECT
            COUNT(DISTINCT CASE WHEN qba.status = 'completed' THEN qba.id END) AS qb_completed_quizzes,
            ROUND(AVG(CASE WHEN qba.status = 'completed' THEN qba.percentage END), 1) AS qb_avg_percentage
           FROM course_enrollments ce
           JOIN courses c ON ce.course_id = c.id
           LEFT JOIN qb_quiz_attempts qba ON qba.course_id = c.id AND qba.student_id = ce.student_id
           WHERE ce.student_id = ?
             AND c.course_code IN (${OFFICIAL_CODES_PH})
             AND ${TEACHER_COURSE_PREDICATE}
             ${courseFilter}`,
          scopeParams
        ),
        pool.query<RowDataPacket[]>(
          `SELECT
            COUNT(att.id) AS total,
            COALESCE(SUM(CASE WHEN att.status = 'present' THEN 1 ELSE 0 END), 0) AS present,
            COALESCE(SUM(CASE WHEN att.status = 'late' THEN 1 ELSE 0 END), 0) AS late,
            COALESCE(SUM(CASE WHEN att.status = 'absent' THEN 1 ELSE 0 END), 0) AS absent
           FROM course_enrollments ce
           JOIN courses c ON ce.course_id = c.id
           LEFT JOIN attendance att ON att.course_id = c.id AND att.student_id = ce.student_id
           WHERE ce.student_id = ?
             AND c.course_code IN (${OFFICIAL_CODES_PH})
             AND ${TEACHER_COURSE_PREDICATE}
             ${courseFilter}`,
          scopeParams
        ),
        pool.query<RowDataPacket[]>(
          `SELECT COUNT(DISTINCT cm.id) AS total_modules
           FROM course_enrollments ce
           JOIN courses c ON ce.course_id = c.id
           LEFT JOIN course_modules cm ON cm.course_id = c.id
           WHERE ce.student_id = ?
             AND c.course_code IN (${OFFICIAL_CODES_PH})
             AND ${TEACHER_COURSE_PREDICATE}
             ${courseFilter}`,
          scopeParams
        ),
      ]);

    const totalA = Number(assignRow?.total_assignments ?? 0);
    const subA = Number(assignRow?.submitted_assignments ?? 0);
    const evalA = Number(assignRow?.evaluated_assignments ?? 0);
    const incA = Number(assignRow?.incomplete_assignments ?? 0);

    const attTot = Number(attRow?.total ?? 0);
    const attPres = Number(attRow?.present ?? 0);
    const attLate = Number(attRow?.late ?? 0);
    const attAbs = Number(attRow?.absent ?? 0);

    const totalModules = Number(modRow?.total_modules ?? 0);

    return {
      total_assignments: totalA,
      submitted_assignments: subA,
      pending_assignments: Math.max(0, totalA - subA),
      evaluated_assignments: evalA,
      incomplete_assignments: incA,
      submission_rate:
        totalA > 0 ? Math.min(100, Math.round((subA / totalA) * 100)) : null,
      avg_assignment_percentage:
        assignRow?.avg_assignment_percentage != null
          ? Number(assignRow.avg_assignment_percentage)
          : null,
      total_quizzes: Number(quizRow?.total_quizzes ?? 0),
      completed_quizzes: Number(quizRow?.completed_quizzes ?? 0),
      avg_quiz_percentage:
        quizRow?.avg_quiz_percentage != null
          ? Number(quizRow.avg_quiz_percentage)
          : null,
      qb_completed_quizzes: Number(qbRow?.qb_completed_quizzes ?? 0),
      qb_avg_percentage:
        qbRow?.qb_avg_percentage != null
          ? Number(qbRow.qb_avg_percentage)
          : null,
      attendance_total: attTot,
      attendance_present: attPres,
      attendance_late: attLate,
      attendance_absent: attAbs,
      attendance_percentage:
        attTot > 0 ? Math.round(((attPres + attLate) / attTot) * 100) : null,
      course_progress_percentage:
        totalA > 0
          ? Math.min(100, Math.round((subA / totalA) * 100))
          : totalModules > 0
            ? 100
            : 0,
    };
  },

  async getStudentAssignmentPerformance(
    teacherId: number,
    studentId: number,
    courseId?: number
  ): Promise<StudentAssignmentPerformanceItem[]> {
    await ensureCourseStandardsSchema();
    await ensureAssignmentSchema();

    let sql = `
      SELECT
        a.id AS assignment_id,
        a.course_id,
        c.course_code,
        c.title AS course_title,
        cm.title AS subject_name,
        a.title,
        a.due_date,
        a.max_marks,
        s.id AS submission_id,
        s.status AS submission_status,
        s.submitted_at,
        s.marks,
        s.feedback,
        s.incomplete_reason,
        s.is_late,
        s.current_version
      FROM course_enrollments ce
      JOIN courses c ON ce.course_id = c.id
      JOIN assignments a ON a.course_id = c.id AND a.status IN ('published', 'closed')
      LEFT JOIN course_modules cm ON a.module_id = cm.id
      LEFT JOIN assignment_submissions s ON s.assignment_id = a.id AND s.student_id = ce.student_id
      WHERE ce.student_id = ?
        AND c.course_code IN (${OFFICIAL_CODES_PH})
        AND ${TEACHER_COURSE_PREDICATE}
    `;
    const params: unknown[] = [
      studentId,
      ...OFFICIAL_COURSE_CODES,
      teacherId,
      teacherId,
    ];
    if (courseId) {
      sql += ' AND c.id = ?';
      params.push(courseId);
    }
    sql += ' ORDER BY COALESCE(s.submitted_at, a.due_date, a.created_at) DESC';

    const [rows] = await pool.query<RowDataPacket[]>(sql, params);
    return rows.map((r) => ({
      assignment_id: Number(r.assignment_id),
      course_id: Number(r.course_id),
      course_code: String(r.course_code),
      course_title: String(r.course_title),
      subject_name: r.subject_name ? String(r.subject_name) : null,
      title: String(r.title),
      due_date: r.due_date ? String(r.due_date) : null,
      max_marks: Number(r.max_marks ?? 100),
      submission_id: r.submission_id != null ? Number(r.submission_id) : null,
      submission_status: (r.submission_status as SubmissionStatus) || 'not_submitted',
      submitted_at: r.submitted_at ? String(r.submitted_at) : null,
      marks: r.marks != null ? Number(r.marks) : null,
      feedback: r.feedback ? String(r.feedback) : null,
      incomplete_reason: r.incomplete_reason ? String(r.incomplete_reason) : null,
      is_late: Boolean(r.is_late),
      current_version:
        r.current_version != null ? Number(r.current_version) : null,
    }));
  },

  async getStudentQuizPerformance(
    teacherId: number,
    studentId: number,
    courseId?: number
  ): Promise<StudentQuizPerformanceItem[]> {
    await ensureCourseStandardsSchema();

    const courseFilter = courseId ? 'AND c.id = ?' : '';
    const params: unknown[] = [
      studentId,
      ...OFFICIAL_COURSE_CODES,
      teacherId,
      teacherId,
      ...(courseId ? [courseId] : []),
    ];

    const [[quizRows], [qbRows]] = await Promise.all([
      pool.query<RowDataPacket[]>(
        `SELECT
          qa.id AS attempt_id,
          q.course_id,
          c.course_code,
          c.title AS course_title,
          q.title,
          qa.started_at AS attempted_at,
          qa.completed_at,
          qa.total_marks AS obtained_score,
          q.max_marks AS max_score,
          qa.is_completed
         FROM quiz_attempts qa
         JOIN quizzes q ON qa.quiz_id = q.id
         JOIN courses c ON q.course_id = c.id
         JOIN course_enrollments ce ON ce.course_id = c.id AND ce.student_id = qa.student_id
         WHERE qa.student_id = ?
           AND c.course_code IN (${OFFICIAL_CODES_PH})
           AND ${TEACHER_COURSE_PREDICATE}
           ${courseFilter}
         ORDER BY qa.started_at DESC`,
        params
      ),
      pool.query<RowDataPacket[]>(
        `SELECT
          qba.id AS attempt_id,
          qba.course_id,
          c.course_code,
          c.title AS course_title,
          cm.title AS subject_name,
          CONCAT(UPPER(LEFT(qba.quiz_mode, 1)), SUBSTRING(qba.quiz_mode, 2), ' Question Bank Quiz') AS title,
          qba.started_at AS attempted_at,
          qba.submitted_at AS completed_at,
          qba.score AS obtained_score,
          qba.total_questions AS max_score,
          qba.percentage,
          qba.status,
          qba.quiz_mode
         FROM qb_quiz_attempts qba
         JOIN courses c ON qba.course_id = c.id
         JOIN course_enrollments ce ON ce.course_id = c.id AND ce.student_id = qba.student_id
         LEFT JOIN course_modules cm ON qba.module_id = cm.id
         WHERE qba.student_id = ?
           AND c.course_code IN (${OFFICIAL_CODES_PH})
           AND ${TEACHER_COURSE_PREDICATE}
           ${courseFilter}
         ORDER BY qba.started_at DESC`,
        params
      ),
    ]);

    const items: StudentQuizPerformanceItem[] = [
      ...quizRows.map((r) => {
        const obtained = Number(r.obtained_score ?? 0);
        const max = Number(r.max_score ?? 0);
        return {
          source: 'quiz' as const,
          attempt_id: Number(r.attempt_id),
          course_id: Number(r.course_id),
          course_code: String(r.course_code),
          course_title: String(r.course_title),
          subject_name: null,
          title: String(r.title),
          attempted_at: String(r.attempted_at),
          completed_at: r.completed_at ? String(r.completed_at) : null,
          obtained_score: obtained,
          max_score: max,
          percentage: max > 0 ? Math.round((obtained / max) * 1000) / 10 : 0,
          is_completed: Boolean(r.is_completed),
          quiz_mode: 'course_quiz',
        };
      }),
      ...qbRows.map((r) => ({
        source: 'question_bank' as const,
        attempt_id: Number(r.attempt_id),
        course_id: Number(r.course_id),
        course_code: String(r.course_code),
        course_title: String(r.course_title),
        subject_name: r.subject_name ? String(r.subject_name) : null,
        title: String(r.title),
        attempted_at: String(r.attempted_at),
        completed_at: r.completed_at ? String(r.completed_at) : null,
        obtained_score: Number(r.obtained_score ?? 0),
        max_score: Number(r.max_score ?? 0),
        percentage: Number(r.percentage ?? 0),
        is_completed: r.status === 'completed',
        quiz_mode: r.quiz_mode ? String(r.quiz_mode) : null,
      })),
    ];

    items.sort(
      (a, b) =>
        new Date(b.attempted_at).getTime() - new Date(a.attempted_at).getTime()
    );
    return items;
  },

  async getStudentAttendance(
    teacherId: number,
    studentId: number,
    courseId?: number
  ): Promise<{
    by_course: StudentAttendanceSummaryByCourse[];
    records: StudentAttendanceDetailRecord[];
  }> {
    await ensureCourseStandardsSchema();

    const courseFilter = courseId ? 'AND c.id = ?' : '';
    const params: unknown[] = [
      studentId,
      ...OFFICIAL_COURSE_CODES,
      teacherId,
      teacherId,
      ...(courseId ? [courseId] : []),
    ];

    const [[courseRows], [detailRows]] = await Promise.all([
      pool.query<RowDataPacket[]>(
        `SELECT
          c.id AS course_id,
          c.course_code,
          c.title AS course_title,
          COUNT(att.id) AS total_classes,
          COALESCE(SUM(CASE WHEN att.status = 'present' THEN 1 ELSE 0 END), 0) AS present,
          COALESCE(SUM(CASE WHEN att.status = 'absent' THEN 1 ELSE 0 END), 0) AS absent,
          COALESCE(SUM(CASE WHEN att.status = 'late' THEN 1 ELSE 0 END), 0) AS late
         FROM course_enrollments ce
         JOIN courses c ON ce.course_id = c.id
         LEFT JOIN attendance att ON att.course_id = c.id AND att.student_id = ce.student_id
         WHERE ce.student_id = ?
           AND c.course_code IN (${OFFICIAL_CODES_PH})
           AND ${TEACHER_COURSE_PREDICATE}
           ${courseFilter}
         GROUP BY c.id, c.course_code, c.title
         ORDER BY c.course_code ASC`,
        params
      ),
      pool.query<RowDataPacket[]>(
        `SELECT
          att.id,
          att.course_id,
          c.course_code,
          c.title AS course_title,
          att.date,
          att.status,
          u.full_name AS marked_by_name
         FROM attendance att
         JOIN courses c ON att.course_id = c.id
         JOIN course_enrollments ce ON ce.course_id = c.id AND ce.student_id = att.student_id
         LEFT JOIN users u ON att.marked_by = u.id
         WHERE att.student_id = ?
           AND c.course_code IN (${OFFICIAL_CODES_PH})
           AND ${TEACHER_COURSE_PREDICATE}
           ${courseFilter}
         ORDER BY att.date DESC, att.id DESC
         LIMIT 100`,
        params
      ),
    ]);

    const by_course: StudentAttendanceSummaryByCourse[] = courseRows.map((r) => {
      const total = Number(r.total_classes ?? 0);
      const present = Number(r.present ?? 0);
      const absent = Number(r.absent ?? 0);
      const late = Number(r.late ?? 0);
      return {
        course_id: Number(r.course_id),
        course_code: String(r.course_code),
        course_title: String(r.course_title),
        total_classes: total,
        present,
        absent,
        late,
        attendance_percentage:
          total > 0 ? Math.round(((present + late) / total) * 100) : null,
      };
    });

    const records: StudentAttendanceDetailRecord[] = detailRows.map((r) => ({
      id: Number(r.id),
      course_id: Number(r.course_id),
      course_code: String(r.course_code),
      course_title: String(r.course_title),
      date: String(r.date),
      status: r.status as AttendanceStatus,
      marked_by_name: r.marked_by_name ? String(r.marked_by_name) : null,
    }));

    return { by_course, records };
  },
};
