import { RowDataPacket } from 'mysql2/promise';
import { pool } from '@/lib/db/pool';

export const dashboardRepository = {
  async getTeacherDashboardData(teacherId: number) {
    const [[courseCount]] = await pool.query<RowDataPacket[]>(
      'SELECT COUNT(*) as count FROM courses WHERE teacher_id = ?',
      [teacherId]
    );
    const [[studentCount]] = await pool.query<RowDataPacket[]>(
      'SELECT COUNT(DISTINCT ce.student_id) as count FROM course_enrollments ce JOIN courses c ON ce.course_id = c.id WHERE c.teacher_id = ?',
      [teacherId]
    );
    const [[assignmentCount]] = await pool.query<RowDataPacket[]>(
      'SELECT COUNT(*) as count FROM assignments a JOIN courses c ON a.course_id = c.id WHERE c.teacher_id = ?',
      [teacherId]
    );
    const [[pendingSubmissions]] = await pool.query<RowDataPacket[]>(
      `SELECT COUNT(*) as count FROM assignment_submissions s
      JOIN assignments a ON s.assignment_id = a.id
      JOIN courses c ON a.course_id = c.id
      WHERE c.teacher_id = ? AND s.status = 'submitted'`,
      [teacherId]
    );
    const [[upcomingQuizzes]] = await pool.query<RowDataPacket[]>(
      `SELECT COUNT(*) as count FROM quizzes q JOIN courses c ON q.course_id = c.id
      WHERE c.teacher_id = ? AND (q.end_time IS NULL OR q.end_time > NOW())`,
      [teacherId]
    );

    const [enrollmentStats] = await pool.query<RowDataPacket[]>(
      `SELECT c.title, c.course_code, COUNT(ce.id) as students
      FROM courses c LEFT JOIN course_enrollments ce ON ce.course_id = c.id
      WHERE c.teacher_id = ?
      GROUP BY c.id, c.title, c.course_code ORDER BY students DESC LIMIT 10`,
      [teacherId]
    );

    const [submissionStats] = await pool.query<RowDataPacket[]>(
      `SELECT c.title,
        COALESCE(SUM(CASE WHEN s.status = 'submitted' THEN 1 ELSE 0 END), 0) as pending,
        COALESCE(SUM(CASE WHEN s.status = 'evaluated' THEN 1 ELSE 0 END), 0) as evaluated
      FROM courses c
      LEFT JOIN assignments a ON a.course_id = c.id
      LEFT JOIN assignment_submissions s ON s.assignment_id = a.id
      WHERE c.teacher_id = ?
      GROUP BY c.id, c.title`,
      [teacherId]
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
      WHERE c.teacher_id = ?
      LIMIT 10`,
      [teacherId]
    );

    const [recentActivities] = await pool.query<RowDataPacket[]>(
      `(SELECT 'submission' as type, CONCAT(u.full_name, ' submitted ', a.title) as description, s.submitted_at as time
        FROM assignment_submissions s
        JOIN users u ON s.student_id = u.id
        JOIN assignments a ON s.assignment_id = a.id
        JOIN courses c ON a.course_id = c.id
        WHERE c.teacher_id = ?
        ORDER BY s.submitted_at DESC LIMIT 5)
      UNION ALL
      (SELECT 'enrollment' as type, CONCAT(u.full_name, ' enrolled in ', c.title) as description, ce.enrolled_at as time
        FROM course_enrollments ce
        JOIN users u ON ce.student_id = u.id
        JOIN courses c ON ce.course_id = c.id
        WHERE c.teacher_id = ?
        ORDER BY ce.enrolled_at DESC LIMIT 5)
      ORDER BY time DESC LIMIT 10`,
      [teacherId, teacherId]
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
