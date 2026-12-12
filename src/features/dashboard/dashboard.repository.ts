import { RowDataPacket } from 'mysql2/promise';
import { pool } from '@/lib/db/pool';
import { ensureCourseStandardsSchema } from '@/features/courses/course.schema';

const TEACHER_ASSIGNED_PREDICATE =
  '(c.teacher_id = ? OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = ?))';

export const dashboardRepository = {
  async getTeacherDashboardData(teacherId: number) {
    await ensureCourseStandardsSchema();
    const [[courseCount]] = await pool.query<RowDataPacket[]>(
      `SELECT COUNT(*) as count FROM courses c WHERE ${TEACHER_ASSIGNED_PREDICATE}`,
      [teacherId, teacherId]
    );
    const [[studentCount]] = await pool.query<RowDataPacket[]>(
      `SELECT COUNT(DISTINCT ce.student_id) as count FROM course_enrollments ce JOIN courses c ON ce.course_id = c.id WHERE ${TEACHER_ASSIGNED_PREDICATE}`,
      [teacherId, teacherId]
    );
    const [[assignmentCount]] = await pool.query<RowDataPacket[]>(
      `SELECT COUNT(*) as count FROM assignments a JOIN courses c ON a.course_id = c.id WHERE ${TEACHER_ASSIGNED_PREDICATE}`,
      [teacherId, teacherId]
    );
    const [[pendingSubmissions]] = await pool.query<RowDataPacket[]>(
      `SELECT COUNT(*) as count FROM assignment_submissions s
      JOIN assignments a ON s.assignment_id = a.id
      JOIN courses c ON a.course_id = c.id
      WHERE ${TEACHER_ASSIGNED_PREDICATE} AND s.status = 'submitted'`,
      [teacherId, teacherId]
    );
    const [[upcomingQuizzes]] = await pool.query<RowDataPacket[]>(
      `SELECT COUNT(*) as count FROM quizzes q JOIN courses c ON q.course_id = c.id
      WHERE ${TEACHER_ASSIGNED_PREDICATE} AND (q.end_time IS NULL OR q.end_time > NOW())`,
      [teacherId, teacherId]
    );

    const [enrollmentStats] = await pool.query<RowDataPacket[]>(
      `SELECT c.title, c.course_code, COUNT(ce.id) as students
      FROM courses c LEFT JOIN course_enrollments ce ON ce.course_id = c.id
      WHERE ${TEACHER_ASSIGNED_PREDICATE}
      GROUP BY c.id, c.title, c.course_code ORDER BY students DESC LIMIT 10`,
      [teacherId, teacherId]
    );

    const [submissionStats] = await pool.query<RowDataPacket[]>(
      `SELECT c.title,
        COALESCE(SUM(CASE WHEN s.status = 'submitted' THEN 1 ELSE 0 END), 0) as pending,
        COALESCE(SUM(CASE WHEN s.status = 'evaluated' THEN 1 ELSE 0 END), 0) as evaluated
      FROM courses c
      LEFT JOIN assignments a ON a.course_id = c.id
      LEFT JOIN assignment_submissions s ON s.assignment_id = a.id
      WHERE ${TEACHER_ASSIGNED_PREDICATE}
      GROUP BY c.id, c.title`,
      [teacherId, teacherId]
    );

    const [coursePerformance] = await pool.query<RowDataPacket[]>(
      `SELECT c.title,
        ROUND(COALESCE((
          SELECT AVG((qa.total_marks / NULLIF(q.max_marks, 0)) * 100)
          FROM quiz_attempts qa
          JOIN quizzes q ON qa.quiz_id = q.id
          WHERE q.course_id = c.id AND qa.is_completed = 1
        ), 0), 1) as avg_quiz_score,
        ROUND(COALESCE((
          SELECT AVG((s.marks / NULLIF(a.max_marks, 0)) * 100)
          FROM assignment_submissions s
          JOIN assignments a ON s.assignment_id = a.id
          WHERE a.course_id = c.id AND s.status = 'evaluated'
        ), 0), 1) as avg_assignment_score
      FROM courses c
      WHERE ${TEACHER_ASSIGNED_PREDICATE}
      LIMIT 10`,
      [teacherId, teacherId]
    );

    const [recentActivities] = await pool.query<RowDataPacket[]>(
      `(SELECT 'submission' as type, CONCAT(u.full_name, ' submitted ', a.title) as description, s.submitted_at as time
        FROM assignment_submissions s
        JOIN users u ON s.student_id = u.id
        JOIN assignments a ON s.assignment_id = a.id
        JOIN courses c ON a.course_id = c.id
        WHERE ${TEACHER_ASSIGNED_PREDICATE}
        ORDER BY s.submitted_at DESC LIMIT 5)
      UNION ALL
      (SELECT 'enrollment' as type, CONCAT(u.full_name, ' enrolled in ', c.title) as description, ce.enrolled_at as time
        FROM course_enrollments ce
        JOIN users u ON ce.student_id = u.id
        JOIN courses c ON ce.course_id = c.id
        WHERE ${TEACHER_ASSIGNED_PREDICATE}
        ORDER BY ce.enrolled_at DESC LIMIT 5)
      ORDER BY time DESC LIMIT 10`,
      [teacherId, teacherId, teacherId, teacherId]
    );

    return {
      stats: {
        total_courses: Number(courseCount.count),
        total_students: Number(studentCount.count),
        total_assignments: Number(assignmentCount.count),
        pending_submissions: Number(pendingSubmissions.count),
        upcoming_quizzes: Number(upcomingQuizzes.count),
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
    const [[studentCount]] = await pool.query<RowDataPacket[]>(
      'SELECT COUNT(*) as count FROM course_enrollments WHERE course_id = ?',
      [courseId]
    );
    const [[assignmentCount]] = await pool.query<RowDataPacket[]>(
      'SELECT COUNT(*) as count FROM assignments WHERE course_id = ?',
      [courseId]
    );
    const [[pendingSubmissions]] = await pool.query<RowDataPacket[]>(
      `SELECT COUNT(*) as count
       FROM assignment_submissions s
       JOIN assignments a ON s.assignment_id = a.id
       WHERE a.course_id = ? AND s.status = 'submitted'`,
      [courseId]
    );
    const [[evaluatedSubmissions]] = await pool.query<RowDataPacket[]>(
      `SELECT COUNT(*) as count
       FROM assignment_submissions s
       JOIN assignments a ON s.assignment_id = a.id
       WHERE a.course_id = ? AND s.status = 'evaluated'`,
      [courseId]
    );
    const [[quizCount]] = await pool.query<RowDataPacket[]>(
      'SELECT COUNT(*) as count FROM quizzes WHERE course_id = ?',
      [courseId]
    );
    const [[upcomingQuizzes]] = await pool.query<RowDataPacket[]>(
      `SELECT COUNT(*) as count FROM quizzes
       WHERE course_id = ? AND (end_time IS NULL OR end_time > NOW())`,
      [courseId]
    );
    const [[moduleCount]] = await pool.query<RowDataPacket[]>(
      'SELECT COUNT(*) as count FROM course_modules WHERE course_id = ?',
      [courseId]
    );
    const [[materialsCount]] = await pool.query<RowDataPacket[]>(
      'SELECT COUNT(*) as count FROM study_materials WHERE course_id = ?',
      [courseId]
    );
    const [[attStats]] = await pool.query<RowDataPacket[]>(
      `SELECT
        COUNT(*) as total,
        COALESCE(SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END), 0) as present,
        COALESCE(SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END), 0) as late,
        COALESCE(SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END), 0) as absent
       FROM attendance
       WHERE course_id = ?`,
      [courseId]
    );

    const totalStudents = Number(studentCount.count);
    const totalAssignments = Number(assignmentCount.count);
    const pendingCount = Number(pendingSubmissions.count);
    const evaluatedCount = Number(evaluatedSubmissions.count);
    const totalModules = Number(moduleCount.count);
    const attTotal = Number(attStats.total);
    const attPresent = Number(attStats.present);
    const attLate = Number(attStats.late);
    const attAbsent = Number(attStats.absent);
    const attendanceRate =
      attTotal > 0 ? Math.round(((attPresent + attLate) / attTotal) * 100) : 0;

    const totalExpectedSubmissions = totalStudents * totalAssignments;
    const totalSubmitted = pendingCount + evaluatedCount;
    const completionPercentage =
      totalExpectedSubmissions > 0
        ? Math.min(100, Math.round((totalSubmitted / totalExpectedSubmissions) * 100))
        : totalModules > 0
          ? 100
          : 0;

    const [submissionStats] = await pool.query<RowDataPacket[]>(
      `SELECT a.id, a.title,
        COALESCE(SUM(CASE WHEN s.status = 'submitted' THEN 1 ELSE 0 END), 0) as pending,
        COALESCE(SUM(CASE WHEN s.status = 'evaluated' THEN 1 ELSE 0 END), 0) as evaluated
       FROM assignments a
       LEFT JOIN assignment_submissions s ON s.assignment_id = a.id
       WHERE a.course_id = ?
       GROUP BY a.id, a.title
       ORDER BY a.created_at DESC
       LIMIT 10`,
      [courseId]
    );

    const [assignmentPerfRows] = await pool.query<RowDataPacket[]>(
      `SELECT a.title,
        ROUND(COALESCE(AVG((s.marks / NULLIF(a.max_marks, 0)) * 100), 0), 1) as avg_score
       FROM assignments a
       LEFT JOIN assignment_submissions s
         ON s.assignment_id = a.id AND s.status = 'evaluated'
       WHERE a.course_id = ?
       GROUP BY a.id, a.title
       ORDER BY a.created_at DESC
       LIMIT 8`,
      [courseId]
    );

    const [quizPerfRows] = await pool.query<RowDataPacket[]>(
      `SELECT q.title,
        ROUND(COALESCE(AVG((qa.total_marks / NULLIF(q.max_marks, 0)) * 100), 0), 1) as avg_score
       FROM quizzes q
       LEFT JOIN quiz_attempts qa
         ON qa.quiz_id = q.id AND qa.is_completed = 1
       WHERE q.course_id = ?
       GROUP BY q.id, q.title
       ORDER BY q.created_at DESC
       LIMIT 8`,
      [courseId]
    );

    const [recentStudents] = await pool.query<RowDataPacket[]>(
      `SELECT u.id, u.full_name, u.email, ce.enrolled_at
       FROM course_enrollments ce
       JOIN users u ON ce.student_id = u.id
       WHERE ce.course_id = ?
       ORDER BY ce.enrolled_at DESC
       LIMIT 6`,
      [courseId]
    );

    const [recentActivities] = await pool.query<RowDataPacket[]>(
      `(SELECT 'submission' as type,
          CONCAT(u.full_name, ' submitted ', a.title) as description,
          s.submitted_at as time
        FROM assignment_submissions s
        JOIN users u ON s.student_id = u.id
        JOIN assignments a ON s.assignment_id = a.id
        WHERE a.course_id = ?
        ORDER BY s.submitted_at DESC LIMIT 5)
       UNION ALL
       (SELECT 'enrollment' as type,
          CONCAT(u.full_name, ' joined this course') as description,
          ce.enrolled_at as time
        FROM course_enrollments ce
        JOIN users u ON ce.student_id = u.id
        WHERE ce.course_id = ?
        ORDER BY ce.enrolled_at DESC LIMIT 5)
       UNION ALL
       (SELECT 'quiz' as type,
          CONCAT(u.full_name, ' completed ', q.title) as description,
          qa.completed_at as time
        FROM quiz_attempts qa
        JOIN users u ON qa.student_id = u.id
        JOIN quizzes q ON qa.quiz_id = q.id
        WHERE q.course_id = ? AND qa.is_completed = 1
        ORDER BY qa.completed_at DESC LIMIT 5)
       ORDER BY time DESC
       LIMIT 10`,
      [courseId, courseId, courseId]
    );

    const [upcomingEvents] = await pool.query<RowDataPacket[]>(
      `(SELECT 'assignment' as kind, a.id, a.title, a.due_date as event_time,
          CONCAT('Max marks: ', a.max_marks) as meta
        FROM assignments a
        WHERE a.course_id = ? AND a.due_date IS NOT NULL AND a.due_date >= NOW()
        ORDER BY a.due_date ASC LIMIT 5)
       UNION ALL
       (SELECT 'quiz' as kind, q.id, q.title, COALESCE(q.start_time, q.end_time) as event_time,
          CONCAT(q.duration_minutes, ' mins • ', q.max_marks, ' marks') as meta
        FROM quizzes q
        WHERE q.course_id = ? AND (q.end_time IS NULL OR q.end_time >= NOW())
        ORDER BY COALESCE(q.start_time, q.end_time) ASC LIMIT 5)
       ORDER BY event_time ASC
       LIMIT 8`,
      [courseId, courseId]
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
        upcoming_quizzes: Number(upcomingQuizzes.count),
        total_quizzes: Number(quizCount.count),
        total_modules: totalModules,
        total_materials: Number(materialsCount.count),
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
    const [[enrolledCourses]] = await pool.query<RowDataPacket[]>(
      'SELECT COUNT(*) as count FROM course_enrollments WHERE student_id = ?',
      [studentId]
    );
    const [[pendingAssignments]] = await pool.query<RowDataPacket[]>(
      `SELECT COUNT(*) as count FROM assignments a
      JOIN course_enrollments ce ON ce.course_id = a.course_id AND ce.student_id = ?
      LEFT JOIN assignment_submissions s ON s.assignment_id = a.id AND s.student_id = ?
      WHERE s.id IS NULL AND (a.due_date IS NULL OR a.due_date > NOW())`,
      [studentId, studentId]
    );
    const [[completedAssignments]] = await pool.query<RowDataPacket[]>(
      'SELECT COUNT(*) as count FROM assignment_submissions WHERE student_id = ?',
      [studentId]
    );
    const [[upcomingQuizzes]] = await pool.query<RowDataPacket[]>(
      `SELECT COUNT(*) as count FROM quizzes q
      JOIN course_enrollments ce ON ce.course_id = q.course_id AND ce.student_id = ?
      LEFT JOIN quiz_attempts qa ON qa.quiz_id = q.id AND qa.student_id = ?
      WHERE q.is_published = 1 AND qa.id IS NULL AND (q.end_time IS NULL OR q.end_time > NOW())`,
      [studentId, studentId]
    );

    const [[attStats]] = await pool.query<RowDataPacket[]>(
      `SELECT
        COUNT(*) as total,
        COALESCE(SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END), 0) as present,
        COALESCE(SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END), 0) as absent,
        COALESCE(SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END), 0) as late
      FROM attendance WHERE student_id = ?`,
      [studentId]
    );
    const attTotal = Number(attStats.total);
    const attPresent = Number(attStats.present);
    const attAbsent = Number(attStats.absent);
    const attLate = Number(attStats.late);
    const attendancePercentage =
      attTotal > 0 ? Math.round(((attPresent + attLate) / attTotal) * 100) : 100;

    const [quizPerformance] = await pool.query<RowDataPacket[]>(
      `SELECT q.title, qa.total_marks as obtained, q.max_marks,
        ROUND((qa.total_marks / NULLIF(q.max_marks, 0)) * 100, 1) as percentage
      FROM quiz_attempts qa
      JOIN quizzes q ON qa.quiz_id = q.id
      WHERE qa.student_id = ? AND qa.is_completed = 1
      ORDER BY qa.completed_at DESC LIMIT 10`,
      [studentId]
    );

    const [courseProgress] = await pool.query<RowDataPacket[]>(
      `SELECT c.id, c.title,
        (SELECT COUNT(*) FROM assignments WHERE course_id = c.id) as total_assignments,
        (SELECT COUNT(*) FROM assignment_submissions s JOIN assignments a ON s.assignment_id = a.id WHERE a.course_id = c.id AND s.student_id = ?) as completed_assignments
      FROM course_enrollments ce
      JOIN courses c ON ce.course_id = c.id
      WHERE ce.student_id = ?`,
      [studentId, studentId]
    );

    const [recentActivities] = await pool.query<RowDataPacket[]>(
      `(SELECT 'submission' as type, CONCAT('Submitted: ', a.title) as description, s.submitted_at as time
        FROM assignment_submissions s
        JOIN assignments a ON s.assignment_id = a.id
        WHERE s.student_id = ?
        ORDER BY s.submitted_at DESC LIMIT 5)
      UNION ALL
      (SELECT 'quiz' as type, CONCAT('Completed: ', q.title) as description, qa.completed_at as time
        FROM quiz_attempts qa
        JOIN quizzes q ON qa.quiz_id = q.id
        WHERE qa.student_id = ? AND qa.is_completed = 1
        ORDER BY qa.completed_at DESC LIMIT 5)
      ORDER BY time DESC LIMIT 10`,
      [studentId, studentId]
    );

    return {
      stats: {
        enrolled_courses: Number(enrolledCourses.count),
        pending_assignments: Number(pendingAssignments.count),
        completed_assignments: Number(completedAssignments.count),
        upcoming_quizzes: Number(upcomingQuizzes.count),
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
