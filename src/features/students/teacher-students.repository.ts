import { queryOne, queryRows } from '@/lib/db/pool';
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

const OFFICIAL_CODES = [...OFFICIAL_COURSE_CODES];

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
    const rows = await queryRows<{ id: number }>(
      `SELECT c.id
       FROM courses c
       WHERE c.course_code = ANY($1::text[])
         AND (c.teacher_id = $2 OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = $2))`,
      [OFFICIAL_CODES, teacherId]
    );
    return rows.map((r) => Number(r.id));
  },

  async findSafeStudentById(
    studentId: number
  ): Promise<SafeStudentUserRecord | null> {
    const r = await queryOne<Record<string, unknown>>(
      `SELECT id, full_name, email, avatar_url, is_email_verified, created_at, updated_at
       FROM users
       WHERE id = $1 AND role = 'student'
       LIMIT 1`,
      [studentId]
    );
    if (!r) return null;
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
      WHERE ce.student_id = $1
        AND c.course_code = ANY($2::text[])
        AND (c.teacher_id = $3 OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = $3))
    `;
    const params: unknown[] = [studentId, OFFICIAL_CODES, teacherId];

    if (courseId) {
      params.push(courseId);
      sql += ` AND c.id = $${params.length}`;
    }

    sql += ' LIMIT 1';
    const row = await queryOne(sql, params);
    return row !== null;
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

    const baseScopeParams: unknown[] = [OFFICIAL_CODES, teacherId];
    let courseFilterSql = '';
    if (query.course_id) {
      baseScopeParams.push(query.course_id);
      courseFilterSql = `AND c.id = $${baseScopeParams.length}`;
    }

    const baseScopeSql = `
      FROM course_enrollments ce
      JOIN users u ON ce.student_id = u.id AND u.role = 'student'
      JOIN courses c ON ce.course_id = c.id
      WHERE c.course_code = ANY($1::text[])
        AND (c.teacher_id = $2 OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = $2))
        ${courseFilterSql}
    `;

    const aggStats = await queryOne<{
      total_students: number;
      active_students: number;
      total_enrollments: number;
    }>(
      `SELECT
        COUNT(DISTINCT u.id)::int AS total_students,
        COUNT(DISTINCT CASE WHEN u.is_email_verified = TRUE THEN u.id END)::int AS active_students,
        COUNT(DISTINCT ce.id)::int AS total_enrollments
       ${baseScopeSql}`,
      baseScopeParams
    );

    const assignedCourseRow = await queryOne<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt
       FROM courses c
       WHERE c.course_code = ANY($1::text[])
         AND (c.teacher_id = $2 OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = $2))`,
      [OFFICIAL_CODES, teacherId]
    );

    const stats: TeacherStudentDashboardStats = {
      total_students: Number(aggStats?.total_students ?? 0),
      active_students: Number(aggStats?.active_students ?? 0),
      total_assigned_courses: Number(assignedCourseRow?.cnt ?? 0),
      total_enrollments: Number(aggStats?.total_enrollments ?? 0),
    };

    const filterClauses: string[] = [];
    const fullParams: unknown[] = [...baseScopeParams];

    if (query.search) {
      fullParams.push(`%${query.search}%`);
      const likeParam = `$${fullParams.length}`;
      const numericId = Number(query.search);
      if (Number.isInteger(numericId) && numericId > 0) {
        fullParams.push(numericId);
        const idParam = `$${fullParams.length}`;
        filterClauses.push(
          `(u.full_name ILIKE ${likeParam} OR u.email ILIKE ${likeParam} OR u.id = ${idParam})`
        );
      } else {
        filterClauses.push(
          `(u.full_name ILIKE ${likeParam} OR u.email ILIKE ${likeParam})`
        );
      }
    }

    if (query.account_status === 'verified') {
      filterClauses.push('u.is_email_verified = TRUE');
    } else if (query.account_status === 'unverified') {
      filterClauses.push('u.is_email_verified = FALSE');
    }

    const extraWhere =
      filterClauses.length > 0 ? ` AND ${filterClauses.join(' AND ')}` : '';

    const countRow = await queryOne<{ total: number }>(
      `SELECT COUNT(DISTINCT u.id)::int AS total ${baseScopeSql} ${extraWhere}`,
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

    const limitIdx = fullParams.length + 1;
    const offsetIdx = fullParams.length + 2;
    const studentRows = await queryRows<Record<string, unknown>>(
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
       LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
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
    const batchBaseParams: unknown[] = [studentIds, OFFICIAL_CODES, teacherId];
    let batchCourseScope = '';
    if (query.course_id) {
      batchBaseParams.push(query.course_id);
      batchCourseScope = `AND c.id = $${batchBaseParams.length}`;
    }

    const [badgeRows, assignStatsRows, quizStatsRows, attStatsRows] =
      await Promise.all([
        queryRows<Record<string, unknown>>(
          `SELECT ce.student_id, c.id AS course_id, c.course_code, c.title, c.category, ce.enrolled_at
           FROM course_enrollments ce
           JOIN courses c ON ce.course_id = c.id
           WHERE ce.student_id = ANY($1::int[])
             AND c.course_code = ANY($2::text[])
             AND (c.teacher_id = $3 OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = $3))
             ${batchCourseScope}
           ORDER BY ce.enrolled_at DESC`,
          batchBaseParams
        ),
        queryRows<Record<string, unknown>>(
          `SELECT ce.student_id,
            COUNT(DISTINCT CASE WHEN a.status IN ('published', 'closed') THEN a.id END)::int AS total_assignments,
            COUNT(DISTINCT CASE WHEN a.status IN ('published', 'closed') AND s.id IS NOT NULL THEN a.id END)::int AS submitted_assignments
           FROM course_enrollments ce
           JOIN courses c ON ce.course_id = c.id
           LEFT JOIN assignments a ON a.course_id = c.id
           LEFT JOIN assignment_submissions s ON s.assignment_id = a.id AND s.student_id = ce.student_id
           WHERE ce.student_id = ANY($1::int[])
             AND c.course_code = ANY($2::text[])
             AND (c.teacher_id = $3 OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = $3))
             ${batchCourseScope}
           GROUP BY ce.student_id`,
          batchBaseParams
        ),
        queryRows<Record<string, unknown>>(
          `SELECT qa.student_id, COUNT(DISTINCT qa.id)::int AS completed_quizzes
           FROM quiz_attempts qa
           JOIN quizzes q ON qa.quiz_id = q.id
           JOIN courses c ON q.course_id = c.id
           WHERE qa.student_id = ANY($1::int[])
             AND qa.is_completed = TRUE
             AND c.course_code = ANY($2::text[])
             AND (c.teacher_id = $3 OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = $3))
             ${batchCourseScope}
           GROUP BY qa.student_id`,
          batchBaseParams
        ),
        queryRows<Record<string, unknown>>(
          `SELECT att.student_id,
            COUNT(*)::int AS total,
            COALESCE(SUM(CASE WHEN att.status IN ('present', 'late') THEN 1 ELSE 0 END), 0)::int AS attended
           FROM attendance att
           JOIN courses c ON att.course_id = c.id
           WHERE att.student_id = ANY($1::int[])
             AND c.course_code = ANY($2::text[])
             AND (c.teacher_id = $3 OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = $3))
             ${batchCourseScope}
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

    const params: unknown[] = [studentId, OFFICIAL_CODES, teacherId];
    let courseFilterSql = '';
    if (courseId) {
      params.push(courseId);
      courseFilterSql = ` AND c.id = $${params.length}`;
    }

    const sql = `
      SELECT c.id AS course_id, c.course_code, c.title, c.category, ce.enrolled_at,
        (SELECT COUNT(*)::int FROM course_modules cm WHERE cm.course_id = c.id) AS total_modules,
        (SELECT COUNT(*)::int FROM assignments a WHERE a.course_id = c.id AND a.status IN ('published', 'closed')) AS total_assignments,
        (SELECT COUNT(*)::int FROM assignment_submissions s JOIN assignments a ON s.assignment_id = a.id WHERE a.course_id = c.id AND a.status IN ('published', 'closed') AND s.student_id = ce.student_id) AS submitted_assignments,
        (SELECT COUNT(*)::int FROM assignment_submissions s JOIN assignments a ON s.assignment_id = a.id WHERE a.course_id = c.id AND a.status IN ('published', 'closed') AND s.student_id = ce.student_id AND s.status = 'evaluated') AS evaluated_assignments,
        (SELECT COUNT(*)::int FROM quizzes q WHERE q.course_id = c.id AND q.is_published = TRUE) AS total_quizzes,
        (SELECT COUNT(*)::int FROM quiz_attempts qa JOIN quizzes q ON qa.quiz_id = q.id WHERE q.course_id = c.id AND qa.student_id = ce.student_id AND qa.is_completed = TRUE) AS completed_quizzes,
        (SELECT ROUND(AVG((qa.total_marks::numeric / NULLIF(q.max_marks, 0)) * 100)::numeric, 1) FROM quiz_attempts qa JOIN quizzes q ON qa.quiz_id = q.id WHERE q.course_id = c.id AND qa.student_id = ce.student_id AND qa.is_completed = TRUE) AS avg_quiz_percentage,
        (SELECT COUNT(*)::int FROM attendance att WHERE att.course_id = c.id AND att.student_id = ce.student_id) AS attendance_total,
        (SELECT COALESCE(SUM(CASE WHEN att.status = 'present' THEN 1 ELSE 0 END), 0)::int FROM attendance att WHERE att.course_id = c.id AND att.student_id = ce.student_id) AS attendance_present,
        (SELECT COALESCE(SUM(CASE WHEN att.status = 'late' THEN 1 ELSE 0 END), 0)::int FROM attendance att WHERE att.course_id = c.id AND att.student_id = ce.student_id) AS attendance_late,
        (SELECT COALESCE(SUM(CASE WHEN att.status = 'absent' THEN 1 ELSE 0 END), 0)::int FROM attendance att WHERE att.course_id = c.id AND att.student_id = ce.student_id) AS attendance_absent
      FROM course_enrollments ce
      JOIN courses c ON ce.course_id = c.id
      WHERE ce.student_id = $1
        AND c.course_code = ANY($2::text[])
        AND (c.teacher_id = $3 OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = $3))
        ${courseFilterSql}
      ORDER BY ce.enrolled_at DESC
    `;

    const rows = await queryRows<Record<string, unknown>>(sql, params);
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

    const scopeParams: unknown[] = [studentId, OFFICIAL_CODES, teacherId];
    let courseFilter = '';
    if (courseId) {
      scopeParams.push(courseId);
      courseFilter = `AND c.id = $${scopeParams.length}`;
    }

    const scopeWhere = `
      WHERE ce.student_id = $1
        AND c.course_code = ANY($2::text[])
        AND (c.teacher_id = $3 OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = $3))
        ${courseFilter}
    `;

    const [assignRow, quizRow, qbRow, attRow, modRow] = await Promise.all([
      queryOne<Record<string, unknown>>(
        `SELECT
          COUNT(DISTINCT CASE WHEN a.status IN ('published', 'closed') THEN a.id END)::int AS total_assignments,
          COUNT(DISTINCT CASE WHEN a.status IN ('published', 'closed') AND s.id IS NOT NULL THEN a.id END)::int AS submitted_assignments,
          COUNT(DISTINCT CASE WHEN a.status IN ('published', 'closed') AND s.status = 'evaluated' THEN a.id END)::int AS evaluated_assignments,
          COUNT(DISTINCT CASE WHEN a.status IN ('published', 'closed') AND s.status IN ('incomplete', 'needs_resubmission') THEN a.id END)::int AS incomplete_assignments,
          ROUND(AVG(CASE WHEN s.status = 'evaluated' AND s.marks IS NOT NULL THEN (s.marks::numeric / NULLIF(a.max_marks, 0)) * 100 END)::numeric, 1) AS avg_assignment_percentage
         FROM course_enrollments ce
         JOIN courses c ON ce.course_id = c.id
         LEFT JOIN assignments a ON a.course_id = c.id
         LEFT JOIN assignment_submissions s ON s.assignment_id = a.id AND s.student_id = ce.student_id
         ${scopeWhere}`,
        scopeParams
      ),
      queryOne<Record<string, unknown>>(
        `SELECT
          COUNT(DISTINCT CASE WHEN q.is_published = TRUE THEN q.id END)::int AS total_quizzes,
          COUNT(DISTINCT CASE WHEN qa.is_completed = TRUE THEN qa.id END)::int AS completed_quizzes,
          ROUND(AVG(CASE WHEN qa.is_completed = TRUE THEN (qa.total_marks::numeric / NULLIF(q.max_marks, 0)) * 100 END)::numeric, 1) AS avg_quiz_percentage
         FROM course_enrollments ce
         JOIN courses c ON ce.course_id = c.id
         LEFT JOIN quizzes q ON q.course_id = c.id
         LEFT JOIN quiz_attempts qa ON qa.quiz_id = q.id AND qa.student_id = ce.student_id
         ${scopeWhere}`,
        scopeParams
      ),
      queryOne<Record<string, unknown>>(
        `SELECT
          COUNT(DISTINCT CASE WHEN qba.status = 'completed' THEN qba.id END)::int AS qb_completed_quizzes,
          ROUND(AVG(CASE WHEN qba.status = 'completed' THEN qba.percentage END)::numeric, 1) AS qb_avg_percentage
         FROM course_enrollments ce
         JOIN courses c ON ce.course_id = c.id
         LEFT JOIN qb_quiz_attempts qba ON qba.course_id = c.id AND qba.student_id = ce.student_id
         ${scopeWhere}`,
        scopeParams
      ),
      queryOne<Record<string, unknown>>(
        `SELECT
          COUNT(att.id)::int AS total,
          COALESCE(SUM(CASE WHEN att.status = 'present' THEN 1 ELSE 0 END), 0)::int AS present,
          COALESCE(SUM(CASE WHEN att.status = 'late' THEN 1 ELSE 0 END), 0)::int AS late,
          COALESCE(SUM(CASE WHEN att.status = 'absent' THEN 1 ELSE 0 END), 0)::int AS absent
         FROM course_enrollments ce
         JOIN courses c ON ce.course_id = c.id
         LEFT JOIN attendance att ON att.course_id = c.id AND att.student_id = ce.student_id
         ${scopeWhere}`,
        scopeParams
      ),
      queryOne<Record<string, unknown>>(
        `SELECT COUNT(DISTINCT cm.id)::int AS total_modules
         FROM course_enrollments ce
         JOIN courses c ON ce.course_id = c.id
         LEFT JOIN course_modules cm ON cm.course_id = c.id
         ${scopeWhere}`,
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

    const params: unknown[] = [studentId, OFFICIAL_CODES, teacherId];
    let courseFilterSql = '';
    if (courseId) {
      params.push(courseId);
      courseFilterSql = ` AND c.id = $${params.length}`;
    }

    const sql = `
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
      WHERE ce.student_id = $1
        AND c.course_code = ANY($2::text[])
        AND (c.teacher_id = $3 OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = $3))
        ${courseFilterSql}
      ORDER BY COALESCE(s.submitted_at, a.due_date, a.created_at) DESC
    `;

    const rows = await queryRows<Record<string, unknown>>(sql, params);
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

    const params: unknown[] = [studentId, OFFICIAL_CODES, teacherId];
    let courseFilter = '';
    if (courseId) {
      params.push(courseId);
      courseFilter = `AND c.id = $${params.length}`;
    }

    const [quizRows, qbRows] = await Promise.all([
      queryRows<Record<string, unknown>>(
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
         WHERE qa.student_id = $1
           AND c.course_code = ANY($2::text[])
           AND (c.teacher_id = $3 OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = $3))
           ${courseFilter}
         ORDER BY qa.started_at DESC`,
        params
      ),
      queryRows<Record<string, unknown>>(
        `SELECT
          qba.id AS attempt_id,
          qba.course_id,
          c.course_code,
          c.title AS course_title,
          cm.title AS subject_name,
          CONCAT(UPPER(LEFT(qba.quiz_mode, 1)), SUBSTR(qba.quiz_mode, 2), ' Question Bank Quiz') AS title,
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
         WHERE qba.student_id = $1
           AND c.course_code = ANY($2::text[])
           AND (c.teacher_id = $3 OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = $3))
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

    const params: unknown[] = [studentId, OFFICIAL_CODES, teacherId];
    let courseFilter = '';
    if (courseId) {
      params.push(courseId);
      courseFilter = `AND c.id = $${params.length}`;
    }

    const [courseRows, detailRows] = await Promise.all([
      queryRows<Record<string, unknown>>(
        `SELECT
          c.id AS course_id,
          c.course_code,
          c.title AS course_title,
          COUNT(att.id)::int AS total_classes,
          COALESCE(SUM(CASE WHEN att.status = 'present' THEN 1 ELSE 0 END), 0)::int AS present,
          COALESCE(SUM(CASE WHEN att.status = 'absent' THEN 1 ELSE 0 END), 0)::int AS absent,
          COALESCE(SUM(CASE WHEN att.status = 'late' THEN 1 ELSE 0 END), 0)::int AS late
         FROM course_enrollments ce
         JOIN courses c ON ce.course_id = c.id
         LEFT JOIN attendance att ON att.course_id = c.id AND att.student_id = ce.student_id
         WHERE ce.student_id = $1
           AND c.course_code = ANY($2::text[])
           AND (c.teacher_id = $3 OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = $3))
           ${courseFilter}
         GROUP BY c.id, c.course_code, c.title
         ORDER BY c.course_code ASC`,
        params
      ),
      queryRows<Record<string, unknown>>(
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
         WHERE att.student_id = $1
           AND c.course_code = ANY($2::text[])
           AND (c.teacher_id = $3 OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = $3))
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
