import { queryOne, queryRows } from '@/lib/db/pool';
import { ensureCourseStandardsSchema } from '@/features/courses/course.schema';

const TEACHER_ASSIGNED_PREDICATE =
  '(c.teacher_id = $1 OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = $1))';

export const dashboardRepository = {
  async getTeacherDashboardData(teacherId: number) {
    await ensureCourseStandardsSchema();
    const courseCount = await queryOne<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM courses c WHERE ${TEACHER_ASSIGNED_PREDICATE}`,
      [teacherId]
    );
    const studentCount = await queryOne<{ count: number }>(
      `SELECT COUNT(DISTINCT ce.student_id)::int AS count FROM course_enrollments ce JOIN courses c ON ce.course_id = c.id WHERE ${TEACHER_ASSIGNED_PREDICATE}`,
      [teacherId]
    );
    const assignmentCount = await queryOne<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM assignments a JOIN courses c ON a.course_id = c.id WHERE ${TEACHER_ASSIGNED_PREDICATE}`,
      [teacherId]
    );
    const pendingSubmissions = await queryOne<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM assignment_submissions s
       JOIN assignments a ON s.assignment_id = a.id
       JOIN courses c ON a.course_id = c.id
       WHERE ${TEACHER_ASSIGNED_PREDICATE} AND s.status = 'submitted'`,
      [teacherId]
    );
    const upcomingQuizzes = await queryOne<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM quizzes q JOIN courses c ON q.course_id = c.id
       WHERE ${TEACHER_ASSIGNED_PREDICATE} AND (q.end_time IS NULL OR q.end_time > NOW())`,
      [teacherId]
    );

    const enrollmentStats = await queryRows<{
      title: string;
      course_code: string;
      students: number;
    }>(
      `SELECT c.title, c.course_code, COUNT(ce.id)::int AS students
       FROM courses c LEFT JOIN course_enrollments ce ON ce.course_id = c.id
       WHERE ${TEACHER_ASSIGNED_PREDICATE}
       GROUP BY c.id, c.title, c.course_code ORDER BY students DESC LIMIT 10`,
      [teacherId]
    );

    const submissionStats = await queryRows<{
      title: string;
      pending: number;
      evaluated: number;
    }>(
      `SELECT c.title,
        COALESCE(SUM(CASE WHEN s.status = 'submitted' THEN 1 ELSE 0 END), 0)::int AS pending,
        COALESCE(SUM(CASE WHEN s.status = 'evaluated' THEN 1 ELSE 0 END), 0)::int AS evaluated
       FROM courses c
       LEFT JOIN assignments a ON a.course_id = c.id
       LEFT JOIN assignment_submissions s ON s.assignment_id = a.id
       WHERE ${TEACHER_ASSIGNED_PREDICATE}
       GROUP BY c.id, c.title`,
      [teacherId]
    );

    const coursePerformance = await queryRows<{
      title: string;
      avg_quiz_score: number;
      avg_assignment_score: number;
    }>(
      `SELECT c.title,
        ROUND(COALESCE((
          SELECT AVG((qa.total_marks::numeric / NULLIF(q.max_marks, 0)) * 100)
          FROM quiz_attempts qa
          JOIN quizzes q ON qa.quiz_id = q.id
          WHERE q.course_id = c.id AND qa.is_completed = TRUE
        ), 0)::numeric, 1) AS avg_quiz_score,
        ROUND(COALESCE((
          SELECT AVG((s.marks::numeric / NULLIF(a.max_marks, 0)) * 100)
          FROM assignment_submissions s
          JOIN assignments a ON s.assignment_id = a.id
          WHERE a.course_id = c.id AND s.status = 'evaluated'
        ), 0)::numeric, 1) AS avg_assignment_score
       FROM courses c
       WHERE ${TEACHER_ASSIGNED_PREDICATE}
       LIMIT 10`,
      [teacherId]
    );

    const recentActivities = await queryRows<{
      type: string;
      description: string;
      time: unknown;
    }>(
      `(SELECT 'submission' AS type, CONCAT(u.full_name, ' submitted ', a.title) AS description, s.submitted_at AS time
        FROM assignment_submissions s
        JOIN users u ON s.student_id = u.id
        JOIN assignments a ON s.assignment_id = a.id
        JOIN courses c ON a.course_id = c.id
        WHERE ${TEACHER_ASSIGNED_PREDICATE}
        ORDER BY s.submitted_at DESC LIMIT 5)
       UNION ALL
       (SELECT 'enrollment' AS type, CONCAT(u.full_name, ' enrolled in ', c.title) AS description, ce.enrolled_at AS time
        FROM course_enrollments ce
        JOIN users u ON ce.student_id = u.id
        JOIN courses c ON ce.course_id = c.id
        WHERE ${TEACHER_ASSIGNED_PREDICATE}
        ORDER BY ce.enrolled_at DESC LIMIT 5)
       ORDER BY time DESC LIMIT 10`,
      [teacherId]
    );

    return {
      stats: {
        total_courses: Number(courseCount?.count ?? 0),
        total_students: Number(studentCount?.count ?? 0),
        total_assignments: Number(assignmentCount?.count ?? 0),
        pending_submissions: Number(pendingSubmissions?.count ?? 0),
        upcoming_quizzes: Number(upcomingQuizzes?.count ?? 0),
      },
      enrollment_stats: enrollmentStats.map((r) => ({
        title: String(r.title),
        course_code: String(r.course_code),
        students: Number(r.students),
      })),
      submission_stats: submissionStats.map((r) => ({
        title: String(r.title),
        pending: Number(r.pending),
        evaluated: Number(r.evaluated),
      })),
      course_performance: coursePerformance.map((r) => ({
        title: String(r.title),
        avg_quiz_score: Number(r.avg_quiz_score),
        avg_assignment_score: Number(r.avg_assignment_score),
      })),
      recent_activities: recentActivities.map((r) => ({
        type: String(r.type),
        description: String(r.description),
        time: r.time,
      })),
    };
  },

  async getTeacherCourseDashboardData(courseId: number) {
    const studentCount = await queryOne<{ count: number }>(
      'SELECT COUNT(*)::int AS count FROM course_enrollments WHERE course_id = $1',
      [courseId]
    );
    const assignmentCount = await queryOne<{ count: number }>(
      'SELECT COUNT(*)::int AS count FROM assignments WHERE course_id = $1',
      [courseId]
    );
    const pendingSubmissions = await queryOne<{ count: number }>(
      `SELECT COUNT(*)::int AS count
       FROM assignment_submissions s
       JOIN assignments a ON s.assignment_id = a.id
       WHERE a.course_id = $1 AND s.status = 'submitted'`,
      [courseId]
    );
    const evaluatedSubmissions = await queryOne<{ count: number }>(
      `SELECT COUNT(*)::int AS count
       FROM assignment_submissions s
       JOIN assignments a ON s.assignment_id = a.id
       WHERE a.course_id = $1 AND s.status = 'evaluated'`,
      [courseId]
    );
    const quizCount = await queryOne<{ count: number }>(
      'SELECT COUNT(*)::int AS count FROM quizzes WHERE course_id = $1',
      [courseId]
    );
    const upcomingQuizzes = await queryOne<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM quizzes
       WHERE course_id = $1 AND (end_time IS NULL OR end_time > NOW())`,
      [courseId]
    );
    const moduleCount = await queryOne<{ count: number }>(
      'SELECT COUNT(*)::int AS count FROM course_modules WHERE course_id = $1',
      [courseId]
    );
    const materialsCount = await queryOne<{ count: number }>(
      'SELECT COUNT(*)::int AS count FROM study_materials WHERE course_id = $1',
      [courseId]
    );
    const attStats = await queryOne<{
      total: number;
      present: number;
      late: number;
      absent: number;
    }>(
      `SELECT
        COUNT(*)::int AS total,
        COALESCE(SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END), 0)::int AS present,
        COALESCE(SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END), 0)::int AS late,
        COALESCE(SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END), 0)::int AS absent
       FROM attendance
       WHERE course_id = $1`,
      [courseId]
    );

    const totalStudents = Number(studentCount?.count ?? 0);
    const totalAssignments = Number(assignmentCount?.count ?? 0);
    const pendingCount = Number(pendingSubmissions?.count ?? 0);
    const evaluatedCount = Number(evaluatedSubmissions?.count ?? 0);
    const totalModules = Number(moduleCount?.count ?? 0);
    const attTotal = Number(attStats?.total ?? 0);
    const attPresent = Number(attStats?.present ?? 0);
    const attLate = Number(attStats?.late ?? 0);
    const attAbsent = Number(attStats?.absent ?? 0);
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

    const submissionStats = await queryRows<{
      id: number;
      title: string;
      pending: number;
      evaluated: number;
    }>(
      `SELECT a.id, a.title,
        COALESCE(SUM(CASE WHEN s.status = 'submitted' THEN 1 ELSE 0 END), 0)::int AS pending,
        COALESCE(SUM(CASE WHEN s.status = 'evaluated' THEN 1 ELSE 0 END), 0)::int AS evaluated
       FROM assignments a
       LEFT JOIN assignment_submissions s ON s.assignment_id = a.id
       WHERE a.course_id = $1
       GROUP BY a.id, a.title
       ORDER BY a.created_at DESC
       LIMIT 10`,
      [courseId]
    );

    const assignmentPerfRows = await queryRows<{
      title: string;
      avg_score: number;
    }>(
      `SELECT a.title,
        ROUND(COALESCE(AVG((s.marks::numeric / NULLIF(a.max_marks, 0)) * 100), 0)::numeric, 1) AS avg_score
       FROM assignments a
       LEFT JOIN assignment_submissions s
         ON s.assignment_id = a.id AND s.status = 'evaluated'
       WHERE a.course_id = $1
       GROUP BY a.id, a.title
       ORDER BY a.created_at DESC
       LIMIT 8`,
      [courseId]
    );

    const quizPerfRows = await queryRows<{
      title: string;
      avg_score: number;
    }>(
      `SELECT q.title,
        ROUND(COALESCE(AVG((qa.total_marks::numeric / NULLIF(q.max_marks, 0)) * 100), 0)::numeric, 1) AS avg_score
       FROM quizzes q
       LEFT JOIN quiz_attempts qa
         ON qa.quiz_id = q.id AND qa.is_completed = TRUE
       WHERE q.course_id = $1
       GROUP BY q.id, q.title
       ORDER BY q.created_at DESC
       LIMIT 8`,
      [courseId]
    );

    const recentStudents = await queryRows<{
      id: number;
      full_name: string;
      email: string;
      enrolled_at: unknown;
    }>(
      `SELECT u.id, u.full_name, u.email, ce.enrolled_at
       FROM course_enrollments ce
       JOIN users u ON ce.student_id = u.id
       WHERE ce.course_id = $1
       ORDER BY ce.enrolled_at DESC
       LIMIT 6`,
      [courseId]
    );

    const recentActivities = await queryRows<{
      type: string;
      description: string;
      time: unknown;
    }>(
      `(SELECT 'submission' AS type,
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
       LIMIT 10`,
      [courseId]
    );

    const upcomingEvents = await queryRows<{
      kind: string;
      id: number;
      title: string;
      event_time: unknown;
      meta: string;
    }>(
      `(SELECT 'assignment' AS kind, a.id, a.title, a.due_date AS event_time,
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
       LIMIT 8`,
      [courseId]
    );

    const coursePerformance = [
      ...assignmentPerfRows.map((r) => ({
        title: String(r.title),
        kind: 'Assignment',
        avg_assignment_score: Number(r.avg_score),
        avg_quiz_score: 0,
      })),
      ...quizPerfRows.map((r) => ({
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
        upcoming_quizzes: Number(upcomingQuizzes?.count ?? 0),
        total_quizzes: Number(quizCount?.count ?? 0),
        total_modules: totalModules,
        total_materials: Number(materialsCount?.count ?? 0),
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
      enrollment_stats: recentStudents.map((s) => ({
        id: Number(s.id),
        full_name: String(s.full_name),
        email: String(s.email),
        enrolled_at: s.enrolled_at,
      })),
      submission_stats: submissionStats.map((r) => ({
        title: String(r.title),
        pending: Number(r.pending),
        evaluated: Number(r.evaluated),
      })),
      course_performance: coursePerformance,
      recent_activities: recentActivities.map((r) => ({
        type: String(r.type),
        description: String(r.description),
        time: r.time,
      })),
      upcoming_events: upcomingEvents.map((e) => ({
        kind: String(e.kind),
        id: Number(e.id),
        title: String(e.title),
        event_time: e.event_time,
        meta: String(e.meta),
      })),
    };
  },

  async getStudentDashboardData(studentId: number) {
    const enrolledCourses = await queryOne<{ count: number }>(
      'SELECT COUNT(*)::int AS count FROM course_enrollments WHERE student_id = $1',
      [studentId]
    );
    const pendingAssignments = await queryOne<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM assignments a
       JOIN course_enrollments ce ON ce.course_id = a.course_id AND ce.student_id = $1
       LEFT JOIN assignment_submissions s ON s.assignment_id = a.id AND s.student_id = $1
       WHERE s.id IS NULL AND (a.due_date IS NULL OR a.due_date > NOW())`,
      [studentId]
    );
    const completedAssignments = await queryOne<{ count: number }>(
      'SELECT COUNT(*)::int AS count FROM assignment_submissions WHERE student_id = $1',
      [studentId]
    );
    const upcomingQuizzes = await queryOne<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM quizzes q
       JOIN course_enrollments ce ON ce.course_id = q.course_id AND ce.student_id = $1
       LEFT JOIN quiz_attempts qa ON qa.quiz_id = q.id AND qa.student_id = $1
       WHERE q.is_published = TRUE AND qa.id IS NULL AND (q.end_time IS NULL OR q.end_time > NOW())`,
      [studentId]
    );

    const attStats = await queryOne<{
      total: number;
      present: number;
      absent: number;
      late: number;
    }>(
      `SELECT
        COUNT(*)::int AS total,
        COALESCE(SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END), 0)::int AS present,
        COALESCE(SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END), 0)::int AS absent,
        COALESCE(SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END), 0)::int AS late
       FROM attendance WHERE student_id = $1`,
      [studentId]
    );
    const attTotal = Number(attStats?.total ?? 0);
    const attPresent = Number(attStats?.present ?? 0);
    const attAbsent = Number(attStats?.absent ?? 0);
    const attLate = Number(attStats?.late ?? 0);
    const attendancePercentage =
      attTotal > 0 ? Math.round(((attPresent + attLate) / attTotal) * 100) : 100;

    const quizPerformance = await queryRows<{
      title: string;
      obtained: number;
      max_marks: number;
      percentage: number;
    }>(
      `SELECT q.title, qa.total_marks AS obtained, q.max_marks,
        ROUND(((qa.total_marks::numeric / NULLIF(q.max_marks, 0)) * 100)::numeric, 1) AS percentage
       FROM quiz_attempts qa
       JOIN quizzes q ON qa.quiz_id = q.id
       WHERE qa.student_id = $1 AND qa.is_completed = TRUE
       ORDER BY qa.completed_at DESC LIMIT 10`,
      [studentId]
    );

    const courseProgress = await queryRows<{
      id: number;
      title: string;
      total_assignments: number;
      completed_assignments: number;
    }>(
      `SELECT c.id, c.title,
        (SELECT COUNT(*)::int FROM assignments WHERE course_id = c.id) AS total_assignments,
        (SELECT COUNT(*)::int FROM assignment_submissions s JOIN assignments a ON s.assignment_id = a.id WHERE a.course_id = c.id AND s.student_id = $1) AS completed_assignments
       FROM course_enrollments ce
       JOIN courses c ON ce.course_id = c.id
       WHERE ce.student_id = $1`,
      [studentId]
    );

    const recentActivities = await queryRows<{
      type: string;
      description: string;
      time: unknown;
    }>(
      `(SELECT 'submission' AS type, CONCAT('Submitted: ', a.title) AS description, s.submitted_at AS time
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
       ORDER BY time DESC LIMIT 10`,
      [studentId]
    );

    return {
      stats: {
        enrolled_courses: Number(enrolledCourses?.count ?? 0),
        pending_assignments: Number(pendingAssignments?.count ?? 0),
        completed_assignments: Number(completedAssignments?.count ?? 0),
        upcoming_quizzes: Number(upcomingQuizzes?.count ?? 0),
        attendance_percentage: attendancePercentage,
      },
      attendance_breakdown: [
        { name: 'Present', value: attPresent },
        { name: 'Late', value: attLate },
        { name: 'Absent', value: attAbsent },
      ],
      quiz_performance: quizPerformance.map((r) => ({
        title: String(r.title),
        obtained: Number(r.obtained),
        max_marks: Number(r.max_marks),
        percentage: Number(r.percentage),
      })),
      course_progress: courseProgress.map((r) => {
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
      recent_activities: recentActivities.map((r) => ({
        type: String(r.type),
        description: String(r.description),
        time: r.time,
      })),
    };
  },
};
