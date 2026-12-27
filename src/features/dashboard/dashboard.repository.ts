import { queryOne } from '@/lib/db/pool';

const TEACHER_ASSIGNED_PREDICATE =
  '(c.teacher_id = $1 OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = $1))';

export const dashboardRepository = {
  async getTeacherDashboardData(teacherId: number) {
    const [summary, lists] = await Promise.all([
      queryOne<{
        total_courses: number;
        total_students: number;
        total_assignments: number;
        pending_submissions: number;
        upcoming_quizzes: number;
      }>(
        `WITH assigned_courses AS (
           SELECT c.id FROM courses c WHERE ${TEACHER_ASSIGNED_PREDICATE}
         )
         SELECT
           (SELECT COUNT(*)::int FROM assigned_courses) AS total_courses,
           (SELECT COUNT(DISTINCT ce.student_id)::int
            FROM course_enrollments ce
            JOIN assigned_courses ac ON ce.course_id = ac.id) AS total_students,
           (SELECT COUNT(*)::int
            FROM assignments a
            JOIN assigned_courses ac ON a.course_id = ac.id) AS total_assignments,
           (SELECT COUNT(*)::int
            FROM assignment_submissions s
            JOIN assignments a ON s.assignment_id = a.id
            JOIN assigned_courses ac ON a.course_id = ac.id
            WHERE s.status = 'submitted') AS pending_submissions,
           (SELECT COUNT(*)::int
            FROM quizzes q
            JOIN assigned_courses ac ON q.course_id = ac.id
            WHERE (q.end_time IS NULL OR q.end_time > NOW())) AS upcoming_quizzes`,
        [teacherId]
      ),
      queryOne<{
        enrollment_stats: Array<{
          title: string;
          course_code: string;
          students: number;
        }>;
        submission_stats: Array<{
          title: string;
          pending: number;
          evaluated: number;
        }>;
        course_performance: Array<{
          title: string;
          avg_quiz_score: number;
          avg_assignment_score: number;
        }>;
        recent_activities: Array<{
          type: string;
          description: string;
          time: unknown;
        }>;
      }>(
        `WITH assigned_courses AS (
           SELECT c.id, c.title, c.course_code
           FROM courses c
           WHERE ${TEACHER_ASSIGNED_PREDICATE}
         ),
         enroll_rows AS (
           SELECT ac.title, ac.course_code, COUNT(ce.id)::int AS students
           FROM assigned_courses ac
           LEFT JOIN course_enrollments ce ON ce.course_id = ac.id
           GROUP BY ac.id, ac.title, ac.course_code
           ORDER BY students DESC
           LIMIT 10
         ),
         sub_rows AS (
           SELECT ac.title,
             COALESCE(SUM(CASE WHEN s.status = 'submitted' THEN 1 ELSE 0 END), 0)::int AS pending,
             COALESCE(SUM(CASE WHEN s.status = 'evaluated' THEN 1 ELSE 0 END), 0)::int AS evaluated
           FROM assigned_courses ac
           LEFT JOIN assignments a ON a.course_id = ac.id
           LEFT JOIN assignment_submissions s ON s.assignment_id = a.id
           GROUP BY ac.id, ac.title
         ),
         perf_rows AS (
           SELECT ac.title,
             ROUND(COALESCE((
               SELECT AVG((qa.total_marks::numeric / NULLIF(q.max_marks, 0)) * 100)
               FROM quiz_attempts qa
               JOIN quizzes q ON qa.quiz_id = q.id
               WHERE q.course_id = ac.id AND qa.is_completed = TRUE
             ), 0)::numeric, 1) AS avg_quiz_score,
             ROUND(COALESCE((
               SELECT AVG((s.marks::numeric / NULLIF(a.max_marks, 0)) * 100)
               FROM assignment_submissions s
               JOIN assignments a ON s.assignment_id = a.id
               WHERE a.course_id = ac.id AND s.status = 'evaluated'
             ), 0)::numeric, 1) AS avg_assignment_score
           FROM assigned_courses ac
           LIMIT 10
         ),
         activity_rows AS (
           (SELECT 'submission' AS type, CONCAT(u.full_name, ' submitted ', a.title) AS description, s.submitted_at AS time
            FROM assignment_submissions s
            JOIN users u ON s.student_id = u.id
            JOIN assignments a ON s.assignment_id = a.id
            JOIN assigned_courses ac ON a.course_id = ac.id
            ORDER BY s.submitted_at DESC LIMIT 5)
           UNION ALL
           (SELECT 'enrollment' AS type, CONCAT(u.full_name, ' enrolled in ', ac.title) AS description, ce.enrolled_at AS time
            FROM course_enrollments ce
            JOIN users u ON ce.student_id = u.id
            JOIN assigned_courses ac ON ce.course_id = ac.id
            ORDER BY ce.enrolled_at DESC LIMIT 5)
           ORDER BY time DESC LIMIT 10
         )
         SELECT
           COALESCE((SELECT json_agg(row_to_json(enroll_rows)) FROM enroll_rows), '[]'::json) AS enrollment_stats,
           COALESCE((SELECT json_agg(row_to_json(sub_rows)) FROM sub_rows), '[]'::json) AS submission_stats,
           COALESCE((SELECT json_agg(row_to_json(perf_rows)) FROM perf_rows), '[]'::json) AS course_performance,
           COALESCE((SELECT json_agg(row_to_json(activity_rows)) FROM activity_rows), '[]'::json) AS recent_activities`,
        [teacherId]
      ),
    ]);

    return {
      stats: {
        total_courses: Number(summary?.total_courses ?? 0),
        total_students: Number(summary?.total_students ?? 0),
        total_assignments: Number(summary?.total_assignments ?? 0),
        pending_submissions: Number(summary?.pending_submissions ?? 0),
        upcoming_quizzes: Number(summary?.upcoming_quizzes ?? 0),
      },
      enrollment_stats: (lists?.enrollment_stats ?? []).map((r) => ({
        title: String(r.title),
        course_code: String(r.course_code),
        students: Number(r.students),
      })),
      submission_stats: (lists?.submission_stats ?? []).map((r) => ({
        title: String(r.title),
        pending: Number(r.pending),
        evaluated: Number(r.evaluated),
      })),
      course_performance: (lists?.course_performance ?? []).map((r) => ({
        title: String(r.title),
        avg_quiz_score: Number(r.avg_quiz_score),
        avg_assignment_score: Number(r.avg_assignment_score),
      })),
      recent_activities: (lists?.recent_activities ?? []).map((r) => ({
        type: String(r.type),
        description: String(r.description),
        time: r.time,
      })),
    };
  },

  async getTeacherCourseDashboardData(courseId: number) {
    const [summary, lists] = await Promise.all([
      queryOne<{
        total_students: number;
        total_assignments: number;
        pending_submissions: number;
        evaluated_submissions: number;
        total_quizzes: number;
        upcoming_quizzes: number;
        total_modules: number;
        total_materials: number;
        att_total: number;
        att_present: number;
        att_late: number;
        att_absent: number;
      }>(
        `SELECT
           (SELECT COUNT(*)::int FROM course_enrollments WHERE course_id = $1) AS total_students,
           (SELECT COUNT(*)::int FROM assignments WHERE course_id = $1) AS total_assignments,
           (SELECT COUNT(*)::int
            FROM assignment_submissions s
            JOIN assignments a ON s.assignment_id = a.id
            WHERE a.course_id = $1 AND s.status = 'submitted') AS pending_submissions,
           (SELECT COUNT(*)::int
            FROM assignment_submissions s
            JOIN assignments a ON s.assignment_id = a.id
            WHERE a.course_id = $1 AND s.status = 'evaluated') AS evaluated_submissions,
           (SELECT COUNT(*)::int FROM quizzes WHERE course_id = $1) AS total_quizzes,
           (SELECT COUNT(*)::int FROM quizzes
            WHERE course_id = $1 AND (end_time IS NULL OR end_time > NOW())) AS upcoming_quizzes,
           (SELECT COUNT(*)::int FROM course_modules WHERE course_id = $1) AS total_modules,
           (SELECT COUNT(*)::int FROM study_materials WHERE course_id = $1) AS total_materials,
           att.att_total,
           att.att_present,
           att.att_late,
           att.att_absent
         FROM (
           SELECT
             COUNT(*)::int AS att_total,
             COALESCE(SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END), 0)::int AS att_present,
             COALESCE(SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END), 0)::int AS att_late,
             COALESCE(SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END), 0)::int AS att_absent
           FROM attendance
           WHERE course_id = $1
         ) att`,
        [courseId]
      ),
      queryOne<{
        submission_stats: Array<{
          id: number;
          title: string;
          pending: number;
          evaluated: number;
        }>;
        assignment_perf: Array<{ title: string; avg_score: number }>;
        quiz_perf: Array<{ title: string; avg_score: number }>;
        recent_students: Array<{
          id: number;
          full_name: string;
          email: string;
          enrolled_at: unknown;
        }>;
        recent_activities: Array<{
          type: string;
          description: string;
          time: unknown;
        }>;
        upcoming_events: Array<{
          kind: string;
          id: number;
          title: string;
          event_time: unknown;
          meta: string;
        }>;
      }>(
        `WITH sub_rows AS (
           SELECT a.id, a.title,
             COALESCE(SUM(CASE WHEN s.status = 'submitted' THEN 1 ELSE 0 END), 0)::int AS pending,
             COALESCE(SUM(CASE WHEN s.status = 'evaluated' THEN 1 ELSE 0 END), 0)::int AS evaluated,
             ROUND(COALESCE(AVG(CASE WHEN s.status = 'evaluated' THEN (s.marks::numeric / NULLIF(a.max_marks, 0)) * 100 END), 0)::numeric, 1) AS avg_score,
             a.created_at
           FROM assignments a
           LEFT JOIN assignment_submissions s ON s.assignment_id = a.id
           WHERE a.course_id = $1
           GROUP BY a.id, a.title, a.created_at
           ORDER BY a.created_at DESC
           LIMIT 10
         ),
         quiz_perf_rows AS (
           SELECT q.title,
             ROUND(COALESCE(AVG((qa.total_marks::numeric / NULLIF(q.max_marks, 0)) * 100), 0)::numeric, 1) AS avg_score
           FROM quizzes q
           LEFT JOIN quiz_attempts qa
             ON qa.quiz_id = q.id AND qa.is_completed = TRUE
           WHERE q.course_id = $1
           GROUP BY q.id, q.title, q.created_at
           ORDER BY q.created_at DESC
           LIMIT 8
         ),
         recent_stu_rows AS (
           SELECT u.id, u.full_name, u.email, ce.enrolled_at
           FROM course_enrollments ce
           JOIN users u ON ce.student_id = u.id
           WHERE ce.course_id = $1
           ORDER BY ce.enrolled_at DESC
           LIMIT 6
         ),
         activity_rows AS (
           (SELECT 'submission' AS type,
              CONCAT(u.full_name, ' submitted ', a.title) AS description,
              s.submitted_at AS time
            FROM assignment_submissions s
            JOIN users u ON s.student_id = u.id
            JOIN assignments a ON s.assignment_id = a.id
            WHERE a.course_id = $1
            ORDER BY s.submitted_at DESC LIMIT 5)
           UNION ALL
           (SELECT 'enrollment' AS type,
              CONCAT(u.full_name, ' joined this course') AS description,
              ce.enrolled_at AS time
            FROM course_enrollments ce
            JOIN users u ON ce.student_id = u.id
            WHERE ce.course_id = $1
            ORDER BY ce.enrolled_at DESC LIMIT 5)
           UNION ALL
           (SELECT 'quiz' AS type,
              CONCAT(u.full_name, ' completed ', q.title) AS description,
              qa.completed_at AS time
            FROM quiz_attempts qa
            JOIN users u ON qa.student_id = u.id
            JOIN quizzes q ON qa.quiz_id = q.id
            WHERE q.course_id = $1 AND qa.is_completed = TRUE
            ORDER BY qa.completed_at DESC LIMIT 5)
           ORDER BY time DESC
           LIMIT 10
         ),
         event_rows AS (
           (SELECT 'assignment' AS kind, a.id, a.title, a.due_date AS event_time,
              CONCAT('Max marks: ', a.max_marks) AS meta
            FROM assignments a
            WHERE a.course_id = $1 AND a.due_date IS NOT NULL AND a.due_date >= NOW()
            ORDER BY a.due_date ASC LIMIT 5)
           UNION ALL
           (SELECT 'quiz' AS kind, q.id, q.title, COALESCE(q.start_time, q.end_time) AS event_time,
              CONCAT(q.duration_minutes, ' mins • ', q.max_marks, ' marks') AS meta
            FROM quizzes q
            WHERE q.course_id = $1 AND (q.end_time IS NULL OR q.end_time >= NOW())
            ORDER BY COALESCE(q.start_time, q.end_time) ASC LIMIT 5)
           ORDER BY event_time ASC
           LIMIT 8
         )
         SELECT
           COALESCE((SELECT json_agg(json_build_object('id', id, 'title', title, 'pending', pending, 'evaluated', evaluated)) FROM sub_rows), '[]'::json) AS submission_stats,
           COALESCE((SELECT json_agg(json_build_object('title', title, 'avg_score', avg_score)) FROM (SELECT title, avg_score FROM sub_rows LIMIT 8) ap), '[]'::json) AS assignment_perf,
           COALESCE((SELECT json_agg(row_to_json(quiz_perf_rows)) FROM quiz_perf_rows), '[]'::json) AS quiz_perf,
           COALESCE((SELECT json_agg(row_to_json(recent_stu_rows)) FROM recent_stu_rows), '[]'::json) AS recent_students,
           COALESCE((SELECT json_agg(row_to_json(activity_rows)) FROM activity_rows), '[]'::json) AS recent_activities,
           COALESCE((SELECT json_agg(row_to_json(event_rows)) FROM event_rows), '[]'::json) AS upcoming_events`,
        [courseId]
      ),
    ]);

    const totalStudents = Number(summary?.total_students ?? 0);
    const totalAssignments = Number(summary?.total_assignments ?? 0);
    const pendingCount = Number(summary?.pending_submissions ?? 0);
    const evaluatedCount = Number(summary?.evaluated_submissions ?? 0);
    const totalModules = Number(summary?.total_modules ?? 0);
    const attTotal = Number(summary?.att_total ?? 0);
    const attPresent = Number(summary?.att_present ?? 0);
    const attLate = Number(summary?.att_late ?? 0);
    const attAbsent = Number(summary?.att_absent ?? 0);
    const attendanceRate =
      attTotal > 0 ? Math.round(((attPresent + attLate) / attTotal) * 100) : 0;

    const totalExpectedSubmissions = totalStudents * totalAssignments;
    const totalSubmitted = pendingCount + evaluatedCount;
    const completionPercentage =
      totalExpectedSubmissions > 0
        ? Math.min(
            100,
            Math.round((totalSubmitted / totalExpectedSubmissions) * 100)
          )
        : totalModules > 0
          ? 100
          : 0;

    const coursePerformance = [
      ...(lists?.assignment_perf ?? []).map((r) => ({
        title: String(r.title),
        kind: 'Assignment',
        avg_assignment_score: Number(r.avg_score),
        avg_quiz_score: 0,
      })),
      ...(lists?.quiz_perf ?? []).map((r) => ({
        title: String(r.title),
        kind: 'Quiz',
        avg_assignment_score: 0,
        avg_quiz_score: Number(r.avg_score),
      })),
    ];

    return {
      stats: {
        total_courses: 1,
        total_students: totalStudents,
        total_assignments: totalAssignments,
        pending_submissions: pendingCount,
        evaluated_submissions: evaluatedCount,
        upcoming_quizzes: Number(summary?.upcoming_quizzes ?? 0),
        total_quizzes: Number(summary?.total_quizzes ?? 0),
        total_modules: totalModules,
        total_materials: Number(summary?.total_materials ?? 0),
        attendance_rate: attendanceRate,
        attendance_records: attTotal,
        course_progress: completionPercentage,
      },
      attendance_stats: {
        total: attTotal,
        present: attPresent,
        late: attLate,
        absent: attAbsent,
        rate: attendanceRate,
      },
      attendance_chart: [
        { name: 'Present', value: attPresent },
        { name: 'Late', value: attLate },
        { name: 'Absent', value: attAbsent },
      ],
      course_progress: {
        total_modules: totalModules,
        total_assignments: totalAssignments,
        evaluated_submissions: evaluatedCount,
        total_submitted: totalSubmitted,
        total_expected_submissions: totalExpectedSubmissions,
        completion_percentage: completionPercentage,
      },
      enrollment_stats: (lists?.recent_students ?? []).map((s) => ({
        id: Number(s.id),
        full_name: String(s.full_name),
        email: String(s.email),
        enrolled_at: s.enrolled_at,
      })),
      submission_stats: (lists?.submission_stats ?? []).map((r) => ({
        title: String(r.title),
        pending: Number(r.pending),
        evaluated: Number(r.evaluated),
      })),
      course_performance: coursePerformance,
      recent_activities: (lists?.recent_activities ?? []).map((r) => ({
        type: String(r.type),
        description: String(r.description),
        time: r.time,
      })),
      upcoming_events: (lists?.upcoming_events ?? []).map((e) => ({
        kind: String(e.kind),
        id: Number(e.id),
        title: String(e.title),
        event_time: e.event_time,
        meta: String(e.meta),
      })),
    };
  },

  async getStudentDashboardData(studentId: number, courseId?: number) {
    const [summary, lists] = await Promise.all([
      queryOne<{
        enrolled_courses: number;
        pending_assignments: number;
        completed_assignments: number;
        upcoming_quizzes: number;
        att_total: number;
        att_present: number;
        att_absent: number;
        att_late: number;
        qb_total_questions: number | null;
        qb_total_contributors: number | null;
        qb_my_questions: number | null;
        qb_sets_count: number | null;
      }>(
        `WITH enrolled_flag AS (
           SELECT CASE
             WHEN $2::int IS NOT NULL AND EXISTS (
               SELECT 1 FROM course_enrollments WHERE course_id = $2 AND student_id = $1
             ) THEN TRUE
             ELSE FALSE
           END AS is_enrolled
         )
         SELECT
           (SELECT COUNT(*)::int FROM course_enrollments WHERE student_id = $1) AS enrolled_courses,
           (SELECT COUNT(*)::int FROM assignments a
            JOIN course_enrollments ce ON ce.course_id = a.course_id AND ce.student_id = $1
            LEFT JOIN assignment_submissions s ON s.assignment_id = a.id AND s.student_id = $1
            WHERE s.id IS NULL AND (a.due_date IS NULL OR a.due_date > NOW())) AS pending_assignments,
           (SELECT COUNT(*)::int FROM assignment_submissions WHERE student_id = $1) AS completed_assignments,
           (SELECT COUNT(*)::int FROM quizzes q
            JOIN course_enrollments ce ON ce.course_id = q.course_id AND ce.student_id = $1
            LEFT JOIN quiz_attempts qa ON qa.quiz_id = q.id AND qa.student_id = $1
            WHERE q.is_published = TRUE AND qa.id IS NULL AND (q.end_time IS NULL OR q.end_time > NOW())) AS upcoming_quizzes,
           att.att_total,
           att.att_present,
           att.att_absent,
           att.att_late,
           CASE WHEN ef.is_enrolled THEN qb.total_questions ELSE NULL END AS qb_total_questions,
           CASE WHEN ef.is_enrolled THEN qb.total_contributors ELSE NULL END AS qb_total_contributors,
           CASE WHEN ef.is_enrolled THEN qb.my_questions ELSE NULL END AS qb_my_questions,
           CASE WHEN ef.is_enrolled THEN qs_cnt.sets_count ELSE NULL END AS qb_sets_count
         FROM enrolled_flag ef
         CROSS JOIN (
           SELECT
             COUNT(*)::int AS att_total,
             COALESCE(SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END), 0)::int AS att_present,
             COALESCE(SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END), 0)::int AS att_absent,
             COALESCE(SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END), 0)::int AS att_late
           FROM attendance
           WHERE student_id = $1
         ) att
         CROSS JOIN (
           SELECT
             COUNT(*)::int AS total_questions,
             COUNT(DISTINCT created_by)::int AS total_contributors,
             COALESCE(SUM(CASE WHEN created_by = $1 THEN 1 ELSE 0 END), 0)::int AS my_questions
           FROM question_bank_questions
           WHERE course_id = COALESCE($2, -1) AND status = 'approved'
         ) qb
         CROSS JOIN (
           SELECT COUNT(*)::int AS sets_count
           FROM question_sets
           WHERE course_id = COALESCE($2, -1) AND status = 'approved'
         ) qs_cnt`,
        [studentId, courseId ?? null]
      ),
      queryOne<{
        quiz_performance: Array<{
          title: string;
          obtained: number;
          max_marks: number;
          percentage: number;
        }>;
        course_progress: Array<{
          id: number;
          title: string;
          total_assignments: number;
          completed_assignments: number;
        }>;
        recent_activities: Array<{
          type: string;
          description: string;
          time: unknown;
        }>;
      }>(
        `WITH quiz_perf_rows AS (
           SELECT q.title, qa.total_marks AS obtained, q.max_marks,
             ROUND(((qa.total_marks::numeric / NULLIF(q.max_marks, 0)) * 100)::numeric, 1) AS percentage
           FROM quiz_attempts qa
           JOIN quizzes q ON qa.quiz_id = q.id
           WHERE qa.student_id = $1 AND qa.is_completed = TRUE
           ORDER BY qa.completed_at DESC LIMIT 10
         ),
         progress_rows AS (
           SELECT c.id, c.title,
             COUNT(DISTINCT a.id)::int AS total_assignments,
             COUNT(DISTINCT s.id)::int AS completed_assignments
           FROM course_enrollments ce
           JOIN courses c ON ce.course_id = c.id
           LEFT JOIN assignments a ON a.course_id = c.id
           LEFT JOIN assignment_submissions s ON s.assignment_id = a.id AND s.student_id = $1
           WHERE ce.student_id = $1
           GROUP BY c.id, c.title
         ),
         activity_rows AS (
           (SELECT 'submission' AS type, CONCAT('Submitted: ', a.title) AS description, s.submitted_at AS time
            FROM assignment_submissions s
            JOIN assignments a ON s.assignment_id = a.id
            WHERE s.student_id = $1
            ORDER BY s.submitted_at DESC LIMIT 5)
           UNION ALL
           (SELECT 'quiz' AS type, CONCAT('Completed: ', q.title) AS description, qa.completed_at AS time
            FROM quiz_attempts qa
            JOIN quizzes q ON qa.quiz_id = q.id
            WHERE qa.student_id = $1 AND qa.is_completed = TRUE
            ORDER BY qa.completed_at DESC LIMIT 5)
           ORDER BY time DESC LIMIT 10
         )
         SELECT
           COALESCE((SELECT json_agg(row_to_json(quiz_perf_rows)) FROM quiz_perf_rows), '[]'::json) AS quiz_performance,
           COALESCE((SELECT json_agg(row_to_json(progress_rows)) FROM progress_rows), '[]'::json) AS course_progress,
           COALESCE((SELECT json_agg(row_to_json(activity_rows)) FROM activity_rows), '[]'::json) AS recent_activities`,
        [studentId]
      ),
    ]);

    const attTotal = Number(summary?.att_total ?? 0);
    const attPresent = Number(summary?.att_present ?? 0);
    const attAbsent = Number(summary?.att_absent ?? 0);
    const attLate = Number(summary?.att_late ?? 0);
    const attendancePercentage =
      attTotal > 0 ? Math.round(((attPresent + attLate) / attTotal) * 100) : 100;

    const qbTotal =
      summary?.qb_total_questions !== null &&
      summary?.qb_total_questions !== undefined
        ? Number(summary.qb_total_questions)
        : null;
    const qbSets =
      summary?.qb_sets_count !== null && summary?.qb_sets_count !== undefined
        ? Number(summary.qb_sets_count)
        : 0;

    return {
      stats: {
        enrolled_courses: Number(summary?.enrolled_courses ?? 0),
        pending_assignments: Number(summary?.pending_assignments ?? 0),
        completed_assignments: Number(summary?.completed_assignments ?? 0),
        upcoming_quizzes: Number(summary?.upcoming_quizzes ?? 0),
        attendance_percentage: attendancePercentage,
      },
      qb_stats:
        qbTotal !== null
          ? {
              total_questions: qbTotal,
              total_contributors: Number(summary?.qb_total_contributors ?? 0),
              total_quizzes_available: qbSets + (qbTotal > 0 ? 2 : 0),
              my_questions: Number(summary?.qb_my_questions ?? 0),
            }
          : null,
      attendance_breakdown: [
        { name: 'Present', value: attPresent },
        { name: 'Late', value: attLate },
        { name: 'Absent', value: attAbsent },
      ],
      quiz_performance: (lists?.quiz_performance ?? []).map((r) => ({
        title: String(r.title),
        obtained: Number(r.obtained),
        max_marks: Number(r.max_marks),
        percentage: Number(r.percentage),
      })),
      course_progress: (lists?.course_progress ?? []).map((r) => {
        const total = Number(r.total_assignments);
        const completed = Number(r.completed_assignments);
        return {
          id: Number(r.id),
          title: String(r.title),
          total_assignments: total,
          completed_assignments: completed,
          progress_percentage:
            total > 0 ? Math.round((completed / total) * 100) : 100,
        };
      }),
      recent_activities: (lists?.recent_activities ?? []).map((r) => ({
        type: String(r.type),
        description: String(r.description),
        time: r.time,
      })),
    };
  },
};
