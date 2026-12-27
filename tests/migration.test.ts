import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { NextRequest } from 'next/server';

process.env.JWT_SECRET = 'test_jwt_secret_key_for_edusphere_next_tests';
process.env.AI_PROVIDER = 'fallback';

import { generateToken, signShortLivedToken, verifyToken, verifyTokenEdge } from '@/lib/auth/jwt';
import {
  comparePassword,
  hashPassword,
  validatePasswordStrength,
} from '@/lib/auth/password';
import { authenticateRequest, requireRole } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { registerSchema, updateProfileSchema } from '@/lib/validations/auth';
import { pool } from '@/lib/db/pool';
import { courseRepository } from '@/features/courses/course.repository';
import { courseService } from '@/features/courses/course.service';
import { assignmentRepository } from '@/features/assignments/assignment.repository';
import { assignmentService } from '@/features/assignments/assignment.service';
import {
  createAssignmentSchema,
  updateAssignmentSchema,
  evaluateSubmissionSchema,
  requestResubmissionSchema,
} from '@/lib/validations/assignment';
import { quizRepository } from '@/features/quizzes/quiz.repository';
import { quizService } from '@/features/quizzes/quiz.service';
import { authRepository } from '@/features/auth/auth.repository';
import { otpRepository } from '@/features/auth/otp.repository';
import { emailService } from '@/features/auth/email.service';
import { authService } from '@/features/auth/auth.service';
import {
  parseAndValidateQuestionTxt,
  validateAndReadTxtFile,
} from '@/features/question-bank/txt-parser.service';
import { questionBankRepository } from '@/features/question-bank/question-bank.repository';
import { notificationRepository } from '@/features/notifications/notification.repository';
import { GET as getHealth } from '@/app/api/health/route';
import { GET as getCourseSubjectsRoute } from '@/app/api/courses/[id]/subjects/route';
import {
  GET as getTeacherSubjectAssignments,
  POST as postTeacherSubjectAssignment,
} from '@/app/api/teacher/subjects/[subjectId]/assignments/route';
import { DELETE as deleteTeacherAssignment } from '@/app/api/teacher/assignments/[assignmentId]/route';
import { GET as getStudentSubjectAssignments } from '@/app/api/student/subjects/[subjectId]/assignments/route';
import { GET as getTeacherAssignmentRoster } from '@/app/api/teacher/assignments/[assignmentId]/submissions/route';
import { POST as evaluateTeacherSubmission } from '@/app/api/teacher/submissions/[submissionId]/evaluate/route';
import { POST as reopenTeacherSubmission } from '@/app/api/teacher/submissions/[submissionId]/request-resubmission/route';
import { GET as getTeacherStudentsDirectory } from '@/app/api/teacher/students/route';
import { GET as getTeacherStudentProfile } from '@/app/api/teacher/students/[studentId]/route';
import { GET as getTeacherStudentCourses } from '@/app/api/teacher/students/[studentId]/courses/route';
import { GET as getTeacherStudentSummary } from '@/app/api/teacher/students/[studentId]/academic-summary/route';
import { GET as getTeacherStudentAssignments } from '@/app/api/teacher/students/[studentId]/assignments/route';
import { GET as getTeacherStudentQuizzes } from '@/app/api/teacher/students/[studentId]/quizzes/route';
import { GET as getTeacherStudentAttendance } from '@/app/api/teacher/students/[studentId]/attendance/route';
import { teacherStudentsRepository } from '@/features/students/teacher-students.repository';
import { saveUploadedFile, readStoredUploadFile } from '@/lib/security/upload';
import { GET as getCourses, POST as postCourses } from '@/app/api/courses/route';
import {
  PUT as putCourseById,
  DELETE as deleteCourseById,
} from '@/app/api/courses/[id]/route';
import { GET as getTeacherDashboard } from '@/app/api/dashboard/teacher/route';
import { GET as getStudentDashboard } from '@/app/api/dashboard/student/route';
import { POST as uploadQbTxt } from '@/app/api/question-bank/upload/route';
import { GET as getQbCourse } from '@/app/api/question-bank/[courseId]/route';
import { POST as startQbQuiz } from '@/app/api/question-bank/quizzes/start/route';
import { POST as checkPracticeAns } from '@/app/api/question-bank/quizzes/[attemptId]/check-answer/route';
import { POST as submitQbQuiz } from '@/app/api/question-bank/quizzes/[attemptId]/submit/route';
import { GET as getQbResult } from '@/app/api/question-bank/quizzes/[attemptId]/result/route';
import { GET as getTeacherAssignedCourses } from '@/app/api/teacher/courses/route';
import { GET as getTeacherCourseDashboard } from '@/app/api/teacher/courses/[courseId]/dashboard/route';
import { dashboardRepository } from '@/features/dashboard/dashboard.repository';
import { detectProhibitedLanguage } from '@/features/chat/chat.moderation';
import { chatPermissions } from '@/features/chat/chat.permissions';
import { chatRepository } from '@/features/chat/chat.repository';
import { subscribeCourseChatEvents } from '@/features/chat/chat.realtime';
import { isSafeHttpUrl, sendMessageSchema } from '@/lib/validations/chat';
import {
  GET as getChatRoomMessages,
  POST as postChatRoomMessage,
} from '@/app/api/chat/rooms/[courseId]/messages/route';
import {
  PATCH as patchChatMessage,
  DELETE as deleteChatMessage,
} from '@/app/api/chat/messages/[messageId]/route';
import { POST as toggleChatPin } from '@/app/api/chat/messages/[messageId]/pin/route';
import { POST as acceptChatSolution } from '@/app/api/chat/messages/[messageId]/accept-solution/route';
import { POST as verifyChatSolution } from '@/app/api/chat/messages/[messageId]/verify-solution/route';
import { POST as reportChatMessage } from '@/app/api/chat/messages/[messageId]/report/route';
import {
  groupOfficialCoursesByCategory,
  isOfficialCourseCode,
  OFFICIAL_COURSES,
  sortCoursesCanonically,
} from '@/lib/courses/official-courses';
import { reportMessageSchema } from '@/lib/validations/chat';
import { POST as blockChatStudent } from '@/app/api/chat/moderation/block/route';
import { DELETE as unblockChatStudent } from '@/app/api/chat/moderation/block/[blockId]/route';
import { POST as registerRoute } from '@/app/api/auth/register/route';
import { GET as getProfileRoute, PUT as updateProfileRoute } from '@/app/api/auth/me/route';
import {
  GET as getAdminTeachersRoute,
  POST as postAdminTeachersRoute,
} from '@/app/api/admin/teachers/route';
import { POST as suspendAdminTeacherRoute } from '@/app/api/admin/teachers/[teacherId]/suspend/route';
import { POST as approveAdminTeacherRoute } from '@/app/api/admin/teachers/[teacherId]/approve/route';
import { adminTeachersRepository } from '@/features/admin/admin-teachers.repository';
import { middleware } from '@/middleware';
import type { AccountStatus, UserRole } from '@/types';

test('GET /api/health returns 200', async () => {
  const res = await getHealth();
  const body = (await res.json()) as { success: boolean; message: string };
  assert.equal(res.status, 200);
  assert.equal(body.success, true);
});

test('Protected Route Handlers reject missing and malformed tokens with 401', async () => {
  const req1 = new NextRequest('http://localhost:3000/api/courses');
  const res1 = await getCourses(req1);
  assert.equal(res1.status, 401);

  const req2 = new NextRequest('http://localhost:3000/api/courses', {
    headers: { Authorization: 'Bearer invalid.jwt.token' },
  });
  const res2 = await getCourses(req2);
  assert.equal(res2.status, 401);
});

test('Role-based authorization blocks cross-role access with 403', async () => {
  const studentToken = generateToken({
    id: 3,
    email: 'student@edusphere.com',
    role: 'student',
  });
  const teacherToken = generateToken({
    id: 1,
    email: 'teacher@edusphere.com',
    role: 'teacher',
  });

  const r1 = await getTeacherDashboard(
    new NextRequest('http://localhost:3000/api/dashboard/teacher', {
      headers: { Authorization: `Bearer ${studentToken}` },
    })
  );
  assert.equal(r1.status, 403);

  const r2 = await postCourses(
    new NextRequest('http://localhost:3000/api/courses', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${studentToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ title: 'Test', course_code: 'TST101' }),
    })
  );
  assert.equal(r2.status, 403);

  const r3 = await getStudentDashboard(
    new NextRequest('http://localhost:3000/api/dashboard/student', {
      headers: { Authorization: `Bearer ${teacherToken}` },
    })
  );
  assert.equal(r3.status, 403);
});

test('Cookie authentication & CSRF origin guard work as expected', async () => {
  const token = generateToken({
    id: 7,
    email: 'alice@edusphere.com',
    role: 'student',
  });

  const edgeUser = await verifyTokenEdge(token);
  assert.equal(edgeUser?.id, 7);
  assert.equal(edgeUser?.role, 'student');

  const sameOriginReq = new NextRequest('http://localhost:3000/api/courses/1/enroll', {
    method: 'POST',
    headers: {
      host: 'localhost:3000',
      origin: 'http://localhost:3000',
      cookie: `edusphere_token=${token}`,
    },
  });
  assert.doesNotThrow(() => verifyCsrfOrigin(sameOriginReq));
  assert.equal(authenticateRequest(sameOriginReq).user.id, 7);
  assert.equal(requireRole(sameOriginReq, 'student').role, 'student');

  const crossOriginReq = new NextRequest('http://localhost:3000/api/courses/1/enroll', {
    method: 'POST',
    headers: {
      host: 'localhost:3000',
      origin: 'https://evil.example.com',
      cookie: `edusphere_token=${token}`,
    },
  });
  assert.throws(() => verifyCsrfOrigin(crossOriginReq), (err: unknown) => {
    return (err as { statusCode?: number }).statusCode === 403;
  });
});

test('Rate limiter blocks requests exceeding window quota', () => {
  const key = `test-user-${Date.now()}`;
  enforceRateLimit({ namespace: 'test', key, windowMs: 60000, max: 2 });
  enforceRateLimit({ namespace: 'test', key, windowMs: 60000, max: 2 });
  assert.throws(
    () => enforceRateLimit({ namespace: 'test', key, windowMs: 60000, max: 2 }),
    (err: unknown) => (err as { statusCode?: number }).statusCode === 429
  );
});

test('Zod validation rejects malformed registration payload', () => {
  const parsed = registerSchema.safeParse({
    full_name: 'A',
    email: 'not-an-email',
    password: '123',
    confirm_password: '456',
    role: 'admin',
  });
  assert.equal(parsed.success, false);
  if (!parsed.success) {
    assert.ok(parsed.error.issues.length >= 4);
  }
});

test('Password hashing, strength policy, and JWT verification work properly', async () => {
  assert.equal(validatePasswordStrength('password123').valid, false);
  assert.equal(validatePasswordStrength('Password123').valid, false);
  assert.equal(validatePasswordStrength('Password@').valid, false);
  assert.equal(validatePasswordStrength('Pass@1').valid, false);
  assert.equal(validatePasswordStrength('Pass@ 123').valid, false);
  assert.equal(validatePasswordStrength('SecurePass@123').valid, true);

  const hashed = await hashPassword('SecurePass@123');
  assert.notEqual(hashed, 'SecurePass@123');
  assert.equal(await comparePassword('SecurePass@123', hashed), true);
  assert.equal(await comparePassword('WrongPass', hashed), false);

  const token = generateToken({ id: 9, email: 'u@test.com', role: 'teacher' });
  const decoded = verifyToken(token);
  assert.equal(decoded.id, 9);
  assert.equal(decoded.role, 'teacher');
});

test('Course access blocks non-enrolled students and hides student roster from enrolled students', async () => {
  const origFindById = courseRepository.findById;
  const origIsEnrolled = courseRepository.isEnrolled;
  const origGetStudents = courseRepository.getEnrolledStudents;

  try {
    courseRepository.findById = async () => ({
      id: 10,
      title: 'Advanced Computing',
      description: null,
      course_code: 'PGCP-AC',
      category: 'Software Development',
      thumbnail_url: null,
      teacher_id: 1,
    });
    courseRepository.isEnrolled = async () => false;
    courseRepository.getEnrolledStudents = async () => [
      {
        id: 3,
        full_name: 'Alice',
        email: 'a@test.com',
        avatar_url: null,
        enrolled_at: new Date().toISOString(),
      },
    ];

    await assert.rejects(
      () => courseService.getCourseById(10, { id: 99, role: 'student' }),
      (err: unknown) => (err as { statusCode?: number }).statusCode === 403
    );

    courseRepository.isTeacherAssigned = async (courseId, teacherId) =>
      courseId === 7 && teacherId === 1;
    courseRepository.isEnrolled = async () => true;
    const studentView = await courseService.getCourseById(10, {
      id: 3,
      role: 'student',
    });
    assert.equal(studentView.enrolled_students, undefined);
    assert.equal(studentView.is_enrolled, true);
  } finally {
    courseRepository.findById = origFindById;
    courseRepository.isEnrolled = origIsEnrolled;
    courseRepository.getEnrolledStudents = origGetStudents;
  }
});

test('Assignment submission blocks past-deadline submissions when late submission is disabled', async () => {
  const origFind = assignmentRepository.findById;
  const origIsEnrolled = courseRepository.isEnrolled;
  const origGetSub = assignmentRepository.getStudentSubmission;

  try {
    assignmentRepository.findById = async () => ({
      id: 5,
      course_id: 1,
      title: 'A1',
      description: null,
      instructions: null,
      attachment_url: null,
      due_date: '2020-01-01T00:00:00.000Z',
      max_marks: 100,
      allow_late_submission: false,
    });
    courseRepository.isTeacherAssigned = async (courseId, teacherId) =>
      courseId === 7 && teacherId === 1;
    courseRepository.isEnrolled = async () => true;
    assignmentRepository.getStudentSubmission = async () => null;

    await assert.rejects(
      () => assignmentService.submitAssignment(5, 3, null, 'My answer'),
      (err: unknown) => {
        const e = err as { statusCode?: number; message?: string };
        return e.statusCode === 400 && /deadline/i.test(e.message || '');
      }
    );
  } finally {
    assignmentRepository.findById = origFind;
    courseRepository.isEnrolled = origIsEnrolled;
    assignmentRepository.getStudentSubmission = origGetSub;
  }
});

test('Quiz grading calculates marks strictly on backend inside a transaction', async () => {
  const origFindQuiz = quizRepository.findById;
  const origGetAttempt = quizRepository.getAttempt;
  const origGetQuizQuestions = quizRepository.getQuizQuestions;
  const origConnect = pool.connect;

  const queries: Array<{ sql: string; params: unknown }> = [];
  let committed = false;

  try {
    quizRepository.findById = async () => ({
      id: 7,
      course_id: 1,
      title: 'Quiz 1',
      description: null,
      duration_minutes: 20,
      max_marks: 10,
      passing_marks: 5,
      start_time: null,
      end_time: null,
      is_published: true,
      show_results: true,
    });
    quizRepository.getAttempt = async () => ({
      id: 42,
      quiz_id: 7,
      student_id: 3,
      started_at: new Date().toISOString(),
      completed_at: null,
      total_marks: 0,
      is_completed: 0,
    });
    quizRepository.getQuizQuestions = async () => [
      {
        id: 101,
        course_id: 1,
        question_text: 'Q1',
        option_a: 'A',
        option_b: 'B',
        option_c: null,
        option_d: null,
        correct_answer: 'B',
        difficulty: 'easy',
        topic: null,
        marks: 5,
      },
      {
        id: 102,
        course_id: 1,
        question_text: 'Q2',
        option_a: 'A',
        option_b: 'B',
        option_c: null,
        option_d: null,
        correct_answer: 'A',
        difficulty: 'easy',
        topic: null,
        marks: 5,
      },
    ];
    pool.connect = (async () => ({
      query: async (sql: string, params?: unknown) => {
        if (sql === 'BEGIN' || sql === 'ROLLBACK') {
          return { rows: [], rowCount: 0 };
        }
        if (sql === 'COMMIT') {
          committed = true;
          return { rows: [], rowCount: 0 };
        }
        queries.push({ sql, params });
        return { rows: [], rowCount: 1 };
      },
      release: () => {},
    })) as unknown as typeof pool.connect;

    const result = await quizService.submitQuiz(7, 3, [
      { question_id: 101, selected_answer: 'B' },
      { question_id: 102, selected_answer: 'C' },
    ]);

    assert.equal(committed, true);
    assert.equal(result.total_marks, 5);
    assert.equal(result.passed, true);
    // Bulk UNNEST insert + 1 attempt update = 2 queries inside transaction
    assert.equal(queries.length, 2);
    assert.match(queries[0].sql, /UNNEST/);
    assert.deepEqual((queries[0].params as unknown[])[1], [101, 102]);
  } finally {
    quizRepository.findById = origFindQuiz;
    quizRepository.getAttempt = origGetAttempt;
    quizRepository.getQuizQuestions = origGetQuizQuestions;
    pool.connect = origConnect;
  }
});

test('Email OTP flows: registration, update password, and forgot password', async () => {
  const origFindByEmail = authRepository.findByEmail;
  const origFindById = authRepository.findById;
  const origCreateUser = authRepository.create;
  const origUpdatePassword = authRepository.updatePassword;
  const origInvalidate = otpRepository.invalidateUnused;
  const origCreateOtp = otpRepository.create;
  const origFindRecent = otpRepository.findRecentWithinSeconds;
  const origFindLatest = otpRepository.findLatestActive;
  const origIncAttempts = otpRepository.incrementAttempts;
  const origMarkVerified = otpRepository.markVerified;
  const origFindVerified = otpRepository.findVerifiedByToken;
  const origMarkUsed = otpRepository.markUsed;
  const origSendEmail = emailService.sendOtpEmail;

  const otpStore = new Map<
    number,
    {
      id: number;
      email: string;
      purpose: string;
      otp_hash: string;
      expires_at: Date;
      attempts: number;
      verified_at: Date | null;
      used_at: Date | null;
      verification_token: string | null;
    }
  >();
  let nextOtpId = 1;
  let lastSentOtp = '';
  const usersByEmail = new Map<
    string,
    {
      id: number;
      full_name: string;
      email: string;
      password: string;
      role: UserRole;
      account_status: AccountStatus;
      token_version: number;
      avatar_url: string | null;
      is_email_verified: boolean;
    }
  >();

  try {
    authRepository.findByEmail = async (email) =>
      usersByEmail.get(email.toLowerCase()) || null;
    authRepository.findById = async (id) => {
      for (const u of usersByEmail.values()) {
        if (u.id === id) return u;
      }
      return null;
    };
    authRepository.create = async (data) => {
      const user = {
        id: 10,
        full_name: data.full_name,
        email: data.email,
        password: data.password,
        role: (data.role ?? 'student') as UserRole,
        account_status: (data.account_status ?? 'ACTIVE') as AccountStatus,
        token_version: 1,
        avatar_url: null,
        is_email_verified: Boolean(data.is_email_verified),
      };
      usersByEmail.set(data.email.toLowerCase(), user);
      return user;
    };
    authRepository.updatePassword = async (id, hashed) => {
      for (const u of usersByEmail.values()) {
        if (u.id === id) u.password = hashed;
      }
    };

    otpRepository.invalidateUnused = async () => {};
    otpRepository.findRecentWithinSeconds = async () => null;
    otpRepository.create = async ({ email, purpose, otp_hash, expires_at }) => {
      const id = nextOtpId++;
      otpStore.set(id, {
        id,
        email,
        purpose,
        otp_hash,
        expires_at,
        attempts: 0,
        verified_at: null,
        used_at: null,
        verification_token: null,
      });
      return id;
    };
    otpRepository.findLatestActive = async (email, purpose) => {
      const matches = [...otpStore.values()].filter(
        (r) =>
          r.email === email &&
          r.purpose === purpose &&
          !r.used_at &&
          r.expires_at > new Date()
      );
      return (matches[matches.length - 1] as never) || null;
    };
    otpRepository.incrementAttempts = async (id) => {
      const r = otpStore.get(id);
      if (r) r.attempts += 1;
    };
    otpRepository.markVerified = async (id, token) => {
      const r = otpStore.get(id);
      if (r) {
        r.verified_at = new Date();
        r.verification_token = token;
      }
    };
    otpRepository.findVerifiedByToken = async (email, purpose, token) => {
      return (
        ([...otpStore.values()].find(
          (r) =>
            r.email === email &&
            r.purpose === purpose &&
            r.verification_token === token &&
            r.verified_at &&
            !r.used_at &&
            r.expires_at > new Date()
        ) as never) || null
      );
    };
    otpRepository.markUsed = async (id) => {
      const r = otpStore.get(id);
      if (r) r.used_at = new Date();
    };
    emailService.sendOtpEmail = async ({ otp }) => {
      lastSentOtp = otp;
    };

    await authService.sendRegistrationOtp('jane@edusphere.com');
    assert.match(lastSentOtp, /^\d{6}$/);

    await assert.rejects(
      () => authService.verifyRegistrationOtp('jane@edusphere.com', '000000'),
      (err: unknown) => (err as { statusCode?: number }).statusCode === 400
    );

    const regVerify = await authService.verifyRegistrationOtp(
      'jane@edusphere.com',
      lastSentOtp
    );
    assert.equal(regVerify.verified, true);
    assert.ok(regVerify.verification_token);

    const regResult = await authService.register({
      full_name: 'Jane Doe',
      email: 'jane@edusphere.com',
      password: 'Password@123',
      role: 'student',
      verification_token: regVerify.verification_token,
    });
    assert.equal(regResult.user.email, 'jane@edusphere.com');
    assert.equal(regResult.user.is_email_verified, true);
    assert.ok(regResult.token);

    await authService.sendUpdatePasswordOtp(10);
    assert.match(lastSentOtp, /^\d{6}$/);
    await authService.changePassword(
      10,
      'Password@123',
      'NewPass#99',
      lastSentOtp
    );
    const afterChange = usersByEmail.get('jane@edusphere.com')!;
    assert.equal(await comparePassword('NewPass#99', afterChange.password), true);

    await authService.sendForgotPasswordOtp('jane@edusphere.com');
    assert.match(lastSentOtp, /^\d{6}$/);
    const fpVerify = await authService.verifyForgotPasswordOtp(
      'jane@edusphere.com',
      lastSentOtp
    );
    assert.ok(fpVerify.reset_token);
    await authService.resetForgotPassword({
      email: 'jane@edusphere.com',
      reset_token: fpVerify.reset_token,
      new_password: 'Reset!2026',
    });
    assert.equal(
      await comparePassword('Reset!2026', afterChange.password),
      true
    );
  } finally {
    authRepository.findByEmail = origFindByEmail;
    authRepository.findById = origFindById;
    authRepository.create = origCreateUser;
    authRepository.updatePassword = origUpdatePassword;
    otpRepository.invalidateUnused = origInvalidate;
    otpRepository.create = origCreateOtp;
    otpRepository.findRecentWithinSeconds = origFindRecent;
    otpRepository.findLatestActive = origFindLatest;
    otpRepository.incrementAttempts = origIncAttempts;
    otpRepository.markVerified = origMarkVerified;
    otpRepository.findVerifiedByToken = origFindVerified;
    otpRepository.markUsed = origMarkUsed;
    emailService.sendOtpEmail = origSendEmail;
  }
});

test('Course modules enforce enrollment/ownership checks and CRUD', async () => {
  const origFindCourse = courseRepository.findById;
  const origIsAssigned = courseRepository.isTeacherAssigned;
  const origIsEnrolled = courseRepository.isEnrolled;
  const origGetModules = courseRepository.getModules;
  const origCreateModule = courseRepository.createModule;

  try {
    courseRepository.findById = async () => ({
      id: 7,
      title: 'Mobile Computing',
      description: null,
      course_code: 'PGCP-MC',
      category: null,
      thumbnail_url: null,
      teacher_id: 1,
    });
    courseRepository.isTeacherAssigned = async (courseId, teacherId) =>
      courseId === 7 && teacherId === 1;
    courseRepository.isEnrolled = async () => false;
    courseRepository.getModules = async () => [
      {
        id: 1,
        course_id: 7,
        module_number: 1,
        title: 'Java Fundamentals',
        duration_hours: '60 Hours',
        syllabus_content: 'OOP, Collections',
      },
    ];
    courseRepository.createModule = async (data) => ({
      id: 2,
      course_id: data.course_id,
      module_number: data.module_number || 1,
      title: data.title,
      duration_hours: data.duration_hours || null,
      syllabus_content: data.syllabus_content,
    });

    await assert.rejects(
      () => courseService.getCourseModules(7, { id: 3, role: 'student' }),
      (err: unknown) => (err as { statusCode?: number }).statusCode === 403
    );

    courseRepository.isTeacherAssigned = async (courseId, teacherId) =>
      courseId === 7 && teacherId === 1;
    courseRepository.isEnrolled = async () => true;
    const mods = await courseService.getCourseModules(7, {
      id: 3,
      role: 'student',
    });
    assert.equal(mods.length, 1);
    assert.equal(mods[0].title, 'Java Fundamentals');

    await assert.rejects(
      () =>
        courseService.createCourseModule(
          7,
          { title: 'Android', syllabus_content: 'Activities' },
          2
        ),
      (err: unknown) => (err as { statusCode?: number }).statusCode === 403
    );

    const created = await courseService.createCourseModule(
      7,
      {
        module_number: 2,
        title: 'Android',
        duration_hours: '80 Hours',
        syllabus_content: 'Activities, Intents',
      },
      1
    );
    assert.equal(created.title, 'Android');
  } finally {
    courseRepository.findById = origFindCourse;
    courseRepository.isTeacherAssigned = origIsAssigned;
    courseRepository.isEnrolled = origIsEnrolled;
    courseRepository.getModules = origGetModules;
    courseRepository.createModule = origCreateModule;
  }
});

test('PWA manifest, icons, and service worker satisfy required security and branding checks', () => {
  const manifestPath = path.join(process.cwd(), 'public', 'manifest.json');
  const swPath = path.join(process.cwd(), 'public', 'sw.js');

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
    name: string;
    short_name: string;
    display: string;
    start_url: string;
    scope: string;
    icons: Array<{ src: string; sizes: string; purpose?: string }>;
  };

  assert.equal(manifest.name, 'NEXORA');
  assert.equal(manifest.short_name, 'NEXORA');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.scope, '/');
  assert.ok(manifest.icons.some((i) => i.sizes === '192x192' && i.purpose === 'any'));
  assert.ok(manifest.icons.some((i) => i.sizes === '512x512' && i.purpose === 'any'));
  assert.ok(manifest.icons.some((i) => i.sizes === '192x192' && i.purpose === 'maskable'));
  assert.ok(manifest.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable'));

  for (const icon of manifest.icons) {
    const filePath = path.join(process.cwd(), 'public', icon.src.replace(/^\//, ''));
    assert.ok(fs.existsSync(filePath), `Missing icon ${icon.src}`);
  }

  const swContent = fs.readFileSync(swPath, 'utf8');
  assert.ok(swContent.includes("url.pathname.startsWith('/api/')"));
  assert.ok(swContent.includes("url.pathname.startsWith('/uploads/')"));
  assert.ok(swContent.includes("OFFLINE_URL = '/offline'"));
  assert.ok(swContent.includes('SKIP_WAITING'));
});

const SAMPLE_VALID_TXT = `QUESTION 1:
What is the primary purpose of an operating system?

A. Managing hardware and software resources
B. Creating websites
C. Designing databases
D. Compiling only Java programs

CORRECT ANSWER: A

REASON:
An operating system manages computer hardware, software resources, processes, memory, and file systems.

---

QUESTION 2:
Which data structure follows the FIFO principle?

A. Stack
B. Queue
C. Tree
D. Graph

CORRECT ANSWER: B

REASON:
A queue follows First In First Out (FIFO), meaning the first inserted element is removed first.

---

QUESTION 3:
Which protocol is used for secure web communication?

A. HTTP
B. FTP
C. HTTPS
D. SMTP

CORRECT ANSWER: C

REASON:
HTTPS uses TLS encryption to secure communication between a browser and a web server.

---

QUESTION 4:
Which language runs natively in the browser?

A. Java
B. C
C. Python
D. JavaScript

CORRECT ANSWER: D

REASON:
JavaScript is the primary programming language supported natively by modern web browsers.
`;

test('Question Bank TXT parser validates 4-MCQ format and rejects malformed files', async () => {
  const parsed = parseAndValidateQuestionTxt(SAMPLE_VALID_TXT, 'Core CS');
  assert.equal(parsed.length, 4);
  assert.equal(parsed[0].correct_option, 'A');
  assert.equal(parsed[1].correct_option, 'B');
  assert.equal(parsed[2].correct_option, 'C');
  assert.equal(parsed[3].correct_option, 'D');
  assert.equal(parsed[0].topic, 'Core CS');
  assert.ok(parsed[3].explanation.includes('modern web browsers'));

  // Reject wrong question count (3 instead of 4)
  const onlyThree = SAMPLE_VALID_TXT.split('QUESTION 4:')[0];
  assert.throws(
    () => parseAndValidateQuestionTxt(onlyThree),
    (err: unknown) => {
      const e = err as { statusCode?: number; message?: string };
      return e.statusCode === 400 && /Exactly 4 questions/i.test(e.message || '');
    }
  );

  // Reject missing option D, invalid correct answer E, and empty reason
  const malformed = `QUESTION 1:
Test Q1
A. Opt A
B. Opt B
C. Opt C
CORRECT ANSWER: E
REASON:

QUESTION 2:
Test Q2
A. Opt A
B. Opt B
C. Opt C
D. Opt D
CORRECT ANSWER: A
REASON: Valid reason

QUESTION 3:
Test Q3
A. Opt A
B. Opt B
C. Opt C
D. Opt D
CORRECT ANSWER: B
REASON: Valid reason

QUESTION 4:
Test Q4
A. Opt A
B. Opt B
C. Opt C
D. Opt D
CORRECT ANSWER: C
REASON: Valid reason
`;
  assert.throws(
    () => parseAndValidateQuestionTxt(malformed),
    (err: unknown) => {
      const e = err as { statusCode?: number; errors?: Array<{ message?: string }> };
      const joined = (e.errors || []).map((x) => x.message).join(' | ');
      return (
        e.statusCode === 400 &&
        /Option D is missing/i.test(joined) &&
        /must be A, B, C, or D/i.test(joined) &&
        /REASON/i.test(joined)
      );
    }
  );

  // Reject non-.txt file extension
  const badFile = new File(['hello'], 'quiz.pdf', { type: 'application/pdf' });
  await assert.rejects(
    () => validateAndReadTxtFile(badFile),
    (err: unknown) => (err as { statusCode?: number }).statusCode === 400
  );
});

test('Question Bank enforces student role, enrollment, duplicate prevention, and transactional save', async () => {
  const origFindCourse = courseRepository.findById;
  const origIsEnrolled = courseRepository.isEnrolled;
  const origFindDup = questionBankRepository.findDuplicateHashes;
  const origCreateSet = questionBankRepository.createQuestionSetWithQuestions;
  const origGetQuestions = questionBankRepository.getCourseQuestions;
  const origNotify = notificationRepository.createForCourseStudents;

  try {
    courseRepository.findById = async (id: number) => ({
      id,
      title: 'Operating Systems',
      description: null,
      course_code: 'CS-201',
      category: 'Core',
      thumbnail_url: null,
      teacher_id: 1,
    });
    courseRepository.isEnrolled = async (_courseId: number, studentId: number) =>
      studentId === 3;
    questionBankRepository.findDuplicateHashes = async () => new Set();
    notificationRepository.createForCourseStudents = async () => undefined;

    const teacherToken = generateToken({
      id: 1,
      email: 'teacher@edusphere.com',
      role: 'teacher',
    });
    const enrolledToken = generateToken({
      id: 3,
      email: 'enrolled@edusphere.com',
      role: 'student',
    });
    const unenrolledToken = generateToken({
      id: 99,
      email: 'outsider@edusphere.com',
      role: 'student',
    });

    const txtFile = new File([SAMPLE_VALID_TXT], 'os-basics.txt', {
      type: 'text/plain',
    });

    // Teacher blocked from student upload endpoint
    const fTeacher = new FormData();
    fTeacher.append('courseId', '7');
    fTeacher.append('file', txtFile);
    const teacherRes = await uploadQbTxt(
      new NextRequest('http://localhost:3000/api/question-bank/upload', {
        method: 'POST',
        headers: {
          host: 'localhost:3000',
          origin: 'http://localhost:3000',
          cookie: `edusphere_token=${teacherToken}`,
        },
        body: fTeacher,
      })
    );
    assert.equal(teacherRes.status, 403);

    // Unenrolled student blocked (403)
    const fOutsider = new FormData();
    fOutsider.append('courseId', '7');
    fOutsider.append('file', txtFile);
    const outsiderUploadRes = await uploadQbTxt(
      new NextRequest('http://localhost:3000/api/question-bank/upload', {
        method: 'POST',
        headers: {
          host: 'localhost:3000',
          origin: 'http://localhost:3000',
          cookie: `edusphere_token=${unenrolledToken}`,
        },
        body: fOutsider,
      })
    );
    assert.equal(outsiderUploadRes.status, 403);

    const outsiderBrowseRes = await getQbCourse(
      new NextRequest('http://localhost:3000/api/question-bank/7', {
        headers: { cookie: `edusphere_token=${unenrolledToken}` },
      }),
      { params: Promise.resolve({ courseId: '7' }) }
    );
    assert.equal(outsiderBrowseRes.status, 403);

    // Enrolled student previews 4 questions cleanly
    const fPreview = new FormData();
    fPreview.append('courseId', '7');
    fPreview.append('file', txtFile);
    fPreview.append('action', 'preview');
    const previewRes = await uploadQbTxt(
      new NextRequest('http://localhost:3000/api/question-bank/upload', {
        method: 'POST',
        headers: {
          host: 'localhost:3000',
          origin: 'http://localhost:3000',
          cookie: `edusphere_token=${enrolledToken}`,
        },
        body: fPreview,
      })
    );
    assert.equal(previewRes.status, 200);
    const previewBody = (await previewRes.json()) as {
      success: boolean;
      data: {
        hasDuplicates: boolean;
        questions: Array<{
          question_number: number;
          question_text: string;
          option_a: string;
          option_b: string;
          option_c: string;
          option_d: string;
          correct_option: string;
          explanation: string;
        }>;
      };
    };
    assert.equal(previewBody.data.questions.length, 4);
    assert.equal(previewBody.data.hasDuplicates, false);

    // Enrolled student saves previewed 4 questions
    let savedCount = 0;
    questionBankRepository.createQuestionSetWithQuestions = async (input) => {
      savedCount = input.questions.length;
      return {
        questionSet: {
          id: 11,
          course_id: input.courseId,
          uploaded_by: input.uploadedBy,
          title: input.title,
          original_file_name: input.originalFileName,
          question_count: input.questions.length,
          status: 'approved',
          created_at: new Date().toISOString(),
        },
        questions: input.questions.map((q, i) => ({
          id: 100 + i,
          question_set_id: 11,
          course_id: input.courseId,
          question_text: q.question_text,
          option_a: q.option_a,
          option_b: q.option_b,
          option_c: q.option_c,
          option_d: q.option_d,
          topic: q.topic || null,
          created_by: input.uploadedBy,
          status: 'approved',
          created_at: new Date().toISOString(),
        })),
      };
    };

    const saveRes = await uploadQbTxt(
      new NextRequest('http://localhost:3000/api/question-bank/upload', {
        method: 'POST',
        headers: {
          host: 'localhost:3000',
          origin: 'http://localhost:3000',
          cookie: `edusphere_token=${enrolledToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          courseId: 7,
          title: 'OS Basics',
          originalFileName: 'os-basics.txt',
          questions: previewBody.data.questions,
        }),
      })
    );
    assert.equal(saveRes.status, 201);
    assert.equal(savedCount, 4);

    // Duplicate upload detected on save -> 409
    questionBankRepository.findDuplicateHashes = async (_cid, hashes) =>
      new Set([hashes[0]]);
    const dupRes = await uploadQbTxt(
      new NextRequest('http://localhost:3000/api/question-bank/upload', {
        method: 'POST',
        headers: {
          host: 'localhost:3000',
          origin: 'http://localhost:3000',
          cookie: `edusphere_token=${enrolledToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          courseId: 7,
          questions: previewBody.data.questions,
        }),
      })
    );
    assert.equal(dupRes.status, 409);

    // Browse response must omit correct_option & explanation
    questionBankRepository.getCourseQuestions = async () => ({
      questions: [
        {
          id: 100,
          question_set_id: 11,
          course_id: 7,
          question_text: previewBody.data.questions[0].question_text,
          option_a: previewBody.data.questions[0].option_a,
          option_b: previewBody.data.questions[0].option_b,
          option_c: previewBody.data.questions[0].option_c,
          option_d: previewBody.data.questions[0].option_d,
          topic: null,
          created_by: 3,
          uploader_name: 'Enrolled Student',
          status: 'approved',
          attempt_count: 1,
          created_at: new Date().toISOString(),
        },
      ],
      pagination: { page: 1, limit: 12, total: 1, totalPages: 1 },
      stats: {
        total_questions: 1,
        total_contributors: 1,
        total_quizzes_available: 3,
        my_questions: 1,
      },
      topics: [],
      questionSets: [],
    });
    const browseRes = await getQbCourse(
      new NextRequest('http://localhost:3000/api/question-bank/7', {
        headers: { cookie: `edusphere_token=${enrolledToken}` },
      }),
      { params: Promise.resolve({ courseId: '7' }) }
    );
    assert.equal(browseRes.status, 200);
    const browseBody = (await browseRes.json()) as {
      data: { questions: Array<Record<string, unknown>> };
    };
    assert.equal(browseBody.data.questions[0].correct_option, undefined);
    assert.equal(browseBody.data.questions[0].explanation, undefined);
  } finally {
    courseRepository.findById = origFindCourse;
    courseRepository.isEnrolled = origIsEnrolled;
    questionBankRepository.findDuplicateHashes = origFindDup;
    questionBankRepository.createQuestionSetWithQuestions = origCreateSet;
    questionBankRepository.getCourseQuestions = origGetQuestions;
    notificationRepository.createForCourseStudents = origNotify;
  }
});

test('Question Bank auto quiz hides answers pre-submit, grades on backend, and blocks cross-student access', async () => {
  const origFindCourse = courseRepository.findById;
  const origIsEnrolled = courseRepository.isEnrolled;
  const origSelectQs = questionBankRepository.selectQuestionsForQuiz;
  const origCreateAttempt = questionBankRepository.createQuizAttemptWithQuestions;
  const origGetAttempt = questionBankRepository.getAttemptById;
  const origSubmit = questionBankRepository.submitQuizAttempt;
  const origCheckPractice =
    questionBankRepository.getPracticeSingleQuestionFeedback;
  const origGetReview = questionBankRepository.getAttemptReview;

  try {
    courseRepository.findById = async (id: number) => ({
      id,
      title: 'Operating Systems',
      description: null,
      course_code: 'CS-201',
      category: 'Core',
      thumbnail_url: null,
      teacher_id: 1,
    });
    courseRepository.isTeacherAssigned = async (courseId, teacherId) =>
      courseId === 7 && teacherId === 1;
    courseRepository.isEnrolled = async () => true;

    const studentAToken = generateToken({
      id: 3,
      email: 'studenta@edusphere.com',
      role: 'student',
    });
    const studentBToken = generateToken({
      id: 4,
      email: 'studentb@edusphere.com',
      role: 'student',
    });

    questionBankRepository.selectQuestionsForQuiz = async () => [
      {
        id: 101,
        question_set_id: 11,
        course_id: 7,
        question_order: 1,
        question_text: 'Q1',
        option_a: 'A1',
        option_b: 'B1',
        option_c: 'C1',
        option_d: 'D1',
        topic: null,
      },
      {
        id: 102,
        question_set_id: 11,
        course_id: 7,
        question_order: 2,
        question_text: 'Q2',
        option_a: 'A2',
        option_b: 'B2',
        option_c: 'C2',
        option_d: 'D2',
        topic: null,
      },
    ];

    let currentAttemptStatus: 'in_progress' | 'completed' = 'in_progress';
    let currentMode: 'random' | 'practice' = 'random';

    questionBankRepository.createQuizAttemptWithQuestions = async (input) => ({
      id: 55,
      student_id: input.studentId,
      course_id: input.courseId,
      course_title: 'Operating Systems',
      course_code: 'CS-201',
      question_set_id: input.questionSetId,
      quiz_mode: input.mode,
      total_questions: input.questionIds.length,
      correct_answers: 0,
      incorrect_answers: 0,
      unanswered_questions: 0,
      score: 0,
      percentage: 0,
      time_taken: 0,
      status: 'in_progress',
      started_at: new Date().toISOString(),
      submitted_at: null,
    });

    const startRes = await startQbQuiz(
      new NextRequest('http://localhost:3000/api/question-bank/quizzes/start', {
        method: 'POST',
        headers: {
          host: 'localhost:3000',
          origin: 'http://localhost:3000',
          cookie: `edusphere_token=${studentAToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          courseId: 7,
          mode: 'random',
          questionCount: 5,
        }),
      })
    );
    assert.equal(startRes.status, 201);
    const startBody = (await startRes.json()) as {
      data: {
        attempt: { id: number };
        questions: Array<Record<string, unknown>>;
      };
    };
    assert.equal(startBody.data.questions[0].correct_option, undefined);
    assert.equal(startBody.data.questions[0].explanation, undefined);

    questionBankRepository.getAttemptById = async () => ({
      id: 55,
      student_id: 3,
      course_id: 7,
      question_set_id: null,
      quiz_mode: currentMode,
      total_questions: 4,
      correct_answers: currentAttemptStatus === 'completed' ? 3 : 0,
      incorrect_answers: currentAttemptStatus === 'completed' ? 1 : 0,
      unanswered_questions: 0,
      score: currentAttemptStatus === 'completed' ? 3 : 0,
      percentage: currentAttemptStatus === 'completed' ? 75 : 0,
      time_taken: 42,
      status: currentAttemptStatus,
      started_at: new Date().toISOString(),
      submitted_at:
        currentAttemptStatus === 'completed' ? new Date().toISOString() : null,
    });

    // Immediate answer check blocked in random mode
    const checkBlockedRes = await checkPracticeAns(
      new NextRequest(
        'http://localhost:3000/api/question-bank/quizzes/55/check-answer',
        {
          method: 'POST',
          headers: {
            host: 'localhost:3000',
            origin: 'http://localhost:3000',
            cookie: `edusphere_token=${studentAToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ questionId: 101, selectedOption: 'A' }),
        }
      ),
      { params: Promise.resolve({ attemptId: '55' }) }
    );
    assert.equal(checkBlockedRes.status, 403);

    // Practice mode immediate check works
    currentMode = 'practice';
    questionBankRepository.getPracticeSingleQuestionFeedback = async () => ({
      correct_option: 'A',
      explanation: 'Because A is correct.',
    });
    const checkPracticeRes = await checkPracticeAns(
      new NextRequest(
        'http://localhost:3000/api/question-bank/quizzes/55/check-answer',
        {
          method: 'POST',
          headers: {
            host: 'localhost:3000',
            origin: 'http://localhost:3000',
            cookie: `edusphere_token=${studentAToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ questionId: 101, selectedOption: 'A' }),
        }
      ),
      { params: Promise.resolve({ attemptId: '55' }) }
    );
    assert.equal(checkPracticeRes.status, 200);

    // Reading result before submission is forbidden (403)
    const prematureResult = await getQbResult(
      new NextRequest(
        'http://localhost:3000/api/question-bank/quizzes/55/result',
        { headers: { cookie: `edusphere_token=${studentAToken}` } }
      ),
      { params: Promise.resolve({ attemptId: '55' }) }
    );
    assert.equal(prematureResult.status, 403);

    // Student B cannot submit Student A's attempt
    const hijackSubmit = await submitQbQuiz(
      new NextRequest(
        'http://localhost:3000/api/question-bank/quizzes/55/submit',
        {
          method: 'POST',
          headers: {
            host: 'localhost:3000',
            origin: 'http://localhost:3000',
            cookie: `edusphere_token=${studentBToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ answers: [] }),
        }
      ),
      { params: Promise.resolve({ attemptId: '55' }) }
    );
    assert.equal(hijackSubmit.status, 403);

    // Submit by Student A grades and exposes explanations
    questionBankRepository.submitQuizAttempt = async () => {
      currentAttemptStatus = 'completed';
      return {
        attempt: {
          id: 55,
          student_id: 3,
          course_id: 7,
          question_set_id: null,
          quiz_mode: 'practice',
          total_questions: 4,
          correct_answers: 3,
          incorrect_answers: 1,
          unanswered_questions: 0,
          score: 3,
          percentage: 75,
          time_taken: 42,
          status: 'completed',
          started_at: new Date().toISOString(),
          submitted_at: new Date().toISOString(),
        },
        reviews: [
          {
            id: 1,
            question_id: 101,
            question_order: 1,
            question_text: 'Q1',
            option_a: 'A1',
            option_b: 'B1',
            option_c: 'C1',
            option_d: 'D1',
            selected_option: 'A',
            correct_option: 'A',
            is_correct: 1,
            explanation: 'Because A is correct.',
            topic: null,
          },
        ],
      };
    };

    const submitRes = await submitQbQuiz(
      new NextRequest(
        'http://localhost:3000/api/question-bank/quizzes/55/submit',
        {
          method: 'POST',
          headers: {
            host: 'localhost:3000',
            origin: 'http://localhost:3000',
            cookie: `edusphere_token=${studentAToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            answers: [{ questionId: 101, selectedOption: 'A' }],
            timeTaken: 42,
          }),
        }
      ),
      { params: Promise.resolve({ attemptId: '55' }) }
    );
    assert.equal(submitRes.status, 200);
    const submitBody = (await submitRes.json()) as {
      data: {
        attempt: { score: number; percentage: number };
        reviews: Array<{ explanation: string; correct_option: string }>;
      };
    };
    assert.equal(submitBody.data.attempt.score, 3);
    assert.equal(submitBody.data.attempt.percentage, 75);
    assert.equal(submitBody.data.reviews[0].explanation, 'Because A is correct.');

    // Duplicate resubmit blocked with 409
    const doubleSubmitRes = await submitQbQuiz(
      new NextRequest(
        'http://localhost:3000/api/question-bank/quizzes/55/submit',
        {
          method: 'POST',
          headers: {
            host: 'localhost:3000',
            origin: 'http://localhost:3000',
            cookie: `edusphere_token=${studentAToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ answers: [] }),
        }
      ),
      { params: Promise.resolve({ attemptId: '55' }) }
    );
    assert.equal(doubleSubmitRes.status, 409);

    // Student B cannot view Student A's completed result
    questionBankRepository.getAttemptReview = async () => [];
    const crossResultRes = await getQbResult(
      new NextRequest(
        'http://localhost:3000/api/question-bank/quizzes/55/result',
        { headers: { cookie: `edusphere_token=${studentBToken}` } }
      ),
      { params: Promise.resolve({ attemptId: '55' }) }
    );
    assert.equal(crossResultRes.status, 403);
  } finally {
    courseRepository.findById = origFindCourse;
    courseRepository.isEnrolled = origIsEnrolled;
    questionBankRepository.selectQuestionsForQuiz = origSelectQs;
    questionBankRepository.createQuizAttemptWithQuestions = origCreateAttempt;
    questionBankRepository.getAttemptById = origGetAttempt;
    questionBankRepository.submitQuizAttempt = origSubmit;
    questionBankRepository.getPracticeSingleQuestionFeedback = origCheckPractice;
    questionBankRepository.getAttemptReview = origGetReview;
  }
});

test('Course Chat moderation filter and URL validator block abuse while allowing technical terms', () => {
  // Technical/educational terms must never be false-positived
  const techCheck = detectProhibitedLanguage(
    'In C++, a derived class can override a method; kill the child process via shell or call abort() on heap overflow.',
    'kill -9 $PID; class Node { int x; };'
  );
  assert.equal(techCheck.flagged, false);
  assert.equal(techCheck.matchedTerms.length, 0);

  // Explicit & obfuscated profanity should be flagged
  assert.equal(detectProhibitedLanguage('You are such an a$$hole').flagged, true);
  assert.equal(detectProhibitedLanguage('Stop this bullsh1t now').flagged, true);
  assert.equal(detectProhibitedLanguage('This is fu\u200Bck\u200Bing broken').flagged, true);

  // URL safety check blocks XSS/data schemes and allows http/https
  assert.equal(isSafeHttpUrl('https://developer.mozilla.org/en-US/docs/Web'), true);
  assert.equal(isSafeHttpUrl('http://localhost:3000/docs'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,<script>alert(1)</script>'), false);

  const parsedBadUrl = sendMessageSchema.safeParse({
    message_type: 'resource',
    content: 'Check this link',
    resource_url: 'javascript:alert(document.cookie)',
  });
  assert.equal(parsedBadUrl.success, false);

  const parsedCodeMsg = sendMessageSchema.safeParse({
    message_type: 'code',
    content: 'Here is BFS queue code:',
    code_language: 'typescript',
    code_snippet: 'const queue: number[] = [];\nqueue.push(1);',
  });
  assert.equal(parsedCodeMsg.success, true);
});

test('Course Chat enforces course isolation, student/teacher permissions, course-specific blocking, reporting, and SSE events', async () => {
  const teacherToken = generateToken({
    id: 1,
    email: 'teacher@edusphere.com',
    role: 'teacher',
  });
  const otherTeacherToken = generateToken({
    id: 2,
    email: 'otherteacher@edusphere.com',
    role: 'teacher',
  });
  const enrolledStudentToken = generateToken({
    id: 3,
    email: 'student3@edusphere.com',
    role: 'student',
  });
  const otherStudentToken = generateToken({
    id: 4,
    email: 'student4@edusphere.com',
    role: 'student',
  });

  const origFindCourse = courseRepository.findById;
  const origIsAssignedSol = courseRepository.isTeacherAssigned;
  const origIsEnrolled = courseRepository.isEnrolled;
  const origGetActiveBlock = chatPermissions.getActiveBlock;
  const origGetOrCreateRoom = chatRepository.getOrCreateRoom;
  const origTouchPresence = chatRepository.touchPresence;
  const origGetRoomMessages = chatRepository.getRoomMessages;
  const origCreateMessage = chatRepository.createMessage;
  const origGetMessageById = chatRepository.getMessageById;
  const origUpdateMessage = chatRepository.updateMessage;
  const origSoftDeleteMessage = chatRepository.softDeleteMessage;
  const origSetMessagePinned = chatRepository.setMessagePinned;
  const origCreateReport = chatRepository.createReport;
  const origCreateLog = chatRepository.createModerationLog;
  const origFindUser = authRepository.findById;
  const origBlockStudent = chatRepository.blockStudent;
  const origGetBlockById = chatRepository.getBlockById;
  const origUnblockStudentById = chatRepository.unblockStudentById;

  let isStudentBlockedInCourse7 = false;
  const publishedEvents: Array<{ type: string }> = [];
  const unsubscribe = subscribeCourseChatEvents(7, (evt) => {
    publishedEvents.push({ type: evt.type });
  });

  const mockMessage = {
    id: 901,
    room_id: 11,
    course_id: 7,
    sender_id: 3,
    sender_name: 'Student Three',
    sender_role: 'student' as const,
    sender_avatar_url: null,
    parent_message_id: null,
    parent_sender_id: null,
    reply_preview: null,
    message_type: 'code' as const,
    content: 'Help with async/await',
    code_language: 'javascript',
    code_snippet: 'await Promise.resolve(42);',
    resource_url: null,
    is_edited: false,
    edited_at: null,
    is_deleted: false,
    is_pinned: false,
    pinned_by: null,
    pinned_at: null,
    is_accepted_solution: false,
    accepted_by: null,
    accepted_by_name: null,
    accepted_at: null,
    is_verified_solution: false,
    verified_by: null,
    verified_by_name: null,
    verified_at: null,
    reactions: [],
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  try {
    courseRepository.findById = async (id: number) =>
      id === 7 || id === 8
        ? {
            id,
            title: id === 7 ? 'Mobile Computing' : 'Big Data Analytics',
            description: 'Course desc',
            course_code: id === 7 ? 'PGCP-MC' : 'PGCP-BDA',
            category:
              id === 7
                ? 'Software Development'
                : 'Artificial Intelligence & Data Science',
            teacher_id: 1,
            teacher_name: 'Prof. Teacher',
            thumbnail_url: null,
            enrollment_count: 10,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          }
        : null;

    // Student 3 is enrolled in course 7 AND course 8; Student 4 is NOT enrolled in course 7
    courseRepository.isTeacherAssigned = async (courseId, teacherId) =>
      (courseId === 7 || courseId === 8) && teacherId === 1;
    courseRepository.isEnrolled = async (courseId: number, studentId: number) => {
      if (studentId === 3 && (courseId === 7 || courseId === 8)) return true;
      if (studentId === 4 && courseId === 8) return true;
      return false;
    };

    // Blocking is strictly scoped to course 7 for Student 3
    chatPermissions.getActiveBlock = async (courseId: number, studentId: number) => {
      if (isStudentBlockedInCourse7 && courseId === 7 && studentId === 3) {
        return {
          id: 77,
          reason: 'Repeated abusive language',
          blocked_at: new Date().toISOString(),
        };
      }
      return null;
    };

    chatRepository.getOrCreateRoom = async (courseId: number) => ({
      id: courseId === 7 ? 11 : 12,
      course_id: courseId,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    chatRepository.touchPresence = async () => 1;
    chatRepository.getRoomMessages = async () => ({
      messages: [mockMessage],
      hasMore: false,
    });
    chatRepository.createMessage = async (input) => ({
      ...mockMessage,
      course_id: input.courseId,
      room_id: input.roomId,
      sender_id: input.senderId,
      message_type: input.messageType,
      content: input.content,
      code_language: input.codeLanguage ?? null,
      code_snippet: input.codeSnippet ?? null,
    });
    chatRepository.getMessageById = async () => mockMessage;
    chatRepository.updateMessage = async (_id, _uid, fields) => ({
      ...mockMessage,
      content: fields.content,
      is_edited: true,
      edited_at: new Date().toISOString(),
    });
    chatRepository.softDeleteMessage = async () => ({
      ...mockMessage,
      is_deleted: true,
      is_pinned: false,
    });
    chatRepository.setMessagePinned = async (_id, nextPinned, actorId) => ({
      ...mockMessage,
      is_pinned: nextPinned,
      pinned_by: nextPinned ? actorId : null,
      pinned_at: nextPinned ? new Date().toISOString() : null,
    });
    chatRepository.createModerationLog = async () => undefined;
    chatRepository.createReport = async () => 501;
    authRepository.findById = async (id: number) =>
      id === 3
        ? {
            id: 3,
            full_name: 'Student Three',
            email: 'student3@edusphere.com',
            role: 'student',
            avatar_url: null,
            is_email_verified: true,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          }
        : null;
    const mockBlockedItem = {
      id: 77,
      course_id: 7,
      course_code: 'CS401',
      course_title: 'Distributed Systems',
      student_id: 3,
      student_name: 'Student Three',
      student_email: 'student3@edusphere.com',
      teacher_id: 1,
      teacher_name: 'Prof. Teacher',
      reason: 'Repeated abusive language',
      is_active: true,
      blocked_at: new Date().toISOString(),
      unblocked_at: null,
      unblocked_by: null,
    };
    chatRepository.blockStudent = async () => {
      isStudentBlockedInCourse7 = true;
      return mockBlockedItem;
    };
    chatRepository.getBlockById = async (blockId: number) =>
      blockId === 77
        ? { ...mockBlockedItem, is_active: isStudentBlockedInCourse7 }
        : null;
    chatRepository.unblockStudentById = async () => {
      isStudentBlockedInCourse7 = false;
      return {
        ...mockBlockedItem,
        is_active: false,
        unblocked_at: new Date().toISOString(),
        unblocked_by: 1,
      };
    };

    // 1. Enrolled student reads messages (200); unenrolled student & unrelated teacher get 403
    const enrolledGetRes = await getChatRoomMessages(
      new NextRequest('http://localhost:3000/api/chat/rooms/7/messages', {
        headers: { cookie: `edusphere_token=${enrolledStudentToken}` },
      }),
      { params: Promise.resolve({ courseId: '7' }) }
    );
    assert.equal(enrolledGetRes.status, 200);

    const unenrolledGetRes = await getChatRoomMessages(
      new NextRequest('http://localhost:3000/api/chat/rooms/7/messages', {
        headers: { cookie: `edusphere_token=${otherStudentToken}` },
      }),
      { params: Promise.resolve({ courseId: '7' }) }
    );
    assert.equal(unenrolledGetRes.status, 403);

    const otherTeacherGetRes = await getChatRoomMessages(
      new NextRequest('http://localhost:3000/api/chat/rooms/7/messages', {
        headers: { cookie: `edusphere_token=${otherTeacherToken}` },
      }),
      { params: Promise.resolve({ courseId: '7' }) }
    );
    assert.equal(otherTeacherGetRes.status, 403);

    // 2. Enrolled student sends valid code message (201) + emits SSE event
    const sendRes = await postChatRoomMessage(
      new NextRequest('http://localhost:3000/api/chat/rooms/7/messages', {
        method: 'POST',
        headers: {
          host: 'localhost:3000',
          origin: 'http://localhost:3000',
          cookie: `edusphere_token=${enrolledStudentToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message_type: 'code',
          content: 'Help with async/await',
          code_language: 'javascript',
          code_snippet: 'await Promise.resolve(42);',
        }),
      }),
      { params: Promise.resolve({ courseId: '7' }) }
    );
    assert.equal(sendRes.status, 201);
    assert.ok(publishedEvents.some((e) => e.type === 'message:created'));

    // 3. Abusive message blocked server-side (400); student announcement rejected (403)
    const abuseRes = await postChatRoomMessage(
      new NextRequest('http://localhost:3000/api/chat/rooms/7/messages', {
        method: 'POST',
        headers: {
          host: 'localhost:3000',
          origin: 'http://localhost:3000',
          cookie: `edusphere_token=${enrolledStudentToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message_type: 'text',
          content: 'You are an asshole',
        }),
      }),
      { params: Promise.resolve({ courseId: '7' }) }
    );
    assert.equal(abuseRes.status, 400);

    const announceAsStudentRes = await postChatRoomMessage(
      new NextRequest('http://localhost:3000/api/chat/rooms/7/messages', {
        method: 'POST',
        headers: {
          host: 'localhost:3000',
          origin: 'http://localhost:3000',
          cookie: `edusphere_token=${enrolledStudentToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message_type: 'announcement',
          content: 'Fake announcement',
        }),
      }),
      { params: Promise.resolve({ courseId: '7' }) }
    );
    assert.equal(announceAsStudentRes.status, 403);

    // 4. Student can edit own message; student cannot pin or delete other users' messages
    const editRes = await patchChatMessage(
      new NextRequest('http://localhost:3000/api/chat/messages/901', {
        method: 'PATCH',
        headers: {
          host: 'localhost:3000',
          origin: 'http://localhost:3000',
          cookie: `edusphere_token=${enrolledStudentToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ content: 'Updated async/await question' }),
      }),
      { params: Promise.resolve({ messageId: '901' }) }
    );
    assert.equal(editRes.status, 200);

    const studentPinRes = await toggleChatPin(
      new NextRequest('http://localhost:3000/api/chat/messages/901/pin', {
        method: 'POST',
        headers: {
          host: 'localhost:3000',
          origin: 'http://localhost:3000',
          cookie: `edusphere_token=${enrolledStudentToken}`,
        },
      }),
      { params: Promise.resolve({ messageId: '901' }) }
    );
    assert.equal(studentPinRes.status, 403);

    // 5. Duplicate report returns 409
    chatRepository.createReport = async () => {
      const dupErr = Object.assign(new Error('Duplicate entry'), {
        code: 'ER_DUP_ENTRY',
      });
      throw dupErr;
    };
    const dupReportRes = await reportChatMessage(
      new NextRequest('http://localhost:3000/api/chat/messages/901/report', {
        method: 'POST',
        headers: {
          host: 'localhost:3000',
          origin: 'http://localhost:3000',
          cookie: `edusphere_token=${teacherToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          reason: 'spam',
          description: 'Repeated message',
        }),
      }),
      { params: Promise.resolve({ messageId: '901' }) }
    );
    assert.equal(dupReportRes.status, 409);

    // 6. Student cannot block; teacher blocks student 3 in course 7 -> student blocked in 7 (403)
    //    but STILL allowed in course 8 (201)!
    const studentTryBlockRes = await blockChatStudent(
      new NextRequest('http://localhost:3000/api/chat/moderation/block', {
        method: 'POST',
        headers: {
          host: 'localhost:3000',
          origin: 'http://localhost:3000',
          cookie: `edusphere_token=${enrolledStudentToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          courseId: 7,
          studentId: 3,
          reason: 'Unauthorized block attempt',
        }),
      })
    );
    assert.equal(studentTryBlockRes.status, 403);

    const teacherBlockRes = await blockChatStudent(
      new NextRequest('http://localhost:3000/api/chat/moderation/block', {
        method: 'POST',
        headers: {
          host: 'localhost:3000',
          origin: 'http://localhost:3000',
          cookie: `edusphere_token=${teacherToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          courseId: 7,
          studentId: 3,
          reason: 'Repeated abusive language',
        }),
      })
    );
    assert.equal(teacherBlockRes.status, 201);

    const blockedSendIn7Res = await postChatRoomMessage(
      new NextRequest('http://localhost:3000/api/chat/rooms/7/messages', {
        method: 'POST',
        headers: {
          host: 'localhost:3000',
          origin: 'http://localhost:3000',
          cookie: `edusphere_token=${enrolledStudentToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message_type: 'text',
          content: 'Trying to send while blocked',
        }),
      }),
      { params: Promise.resolve({ courseId: '7' }) }
    );
    assert.equal(blockedSendIn7Res.status, 403);

    const allowedSendIn8Res = await postChatRoomMessage(
      new NextRequest('http://localhost:3000/api/chat/rooms/8/messages', {
        method: 'POST',
        headers: {
          host: 'localhost:3000',
          origin: 'http://localhost:3000',
          cookie: `edusphere_token=${enrolledStudentToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message_type: 'text',
          content: 'Asking question in course 8 while blocked only in course 7',
        }),
      }),
      { params: Promise.resolve({ courseId: '8' }) }
    );
    assert.equal(allowedSendIn8Res.status, 201);

    // 7. Teacher unblocks student 3 -> can send again in course 7, and teacher can delete & pin
    const unblockRes = await unblockChatStudent(
      new NextRequest('http://localhost:3000/api/chat/moderation/block/77', {
        method: 'DELETE',
        headers: {
          host: 'localhost:3000',
          origin: 'http://localhost:3000',
          cookie: `edusphere_token=${teacherToken}`,
        },
      }),
      { params: Promise.resolve({ blockId: '77' }) }
    );
    assert.equal(unblockRes.status, 200);

    const unblockedSendIn7Res = await postChatRoomMessage(
      new NextRequest('http://localhost:3000/api/chat/rooms/7/messages', {
        method: 'POST',
        headers: {
          host: 'localhost:3000',
          origin: 'http://localhost:3000',
          cookie: `edusphere_token=${enrolledStudentToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message_type: 'text',
          content: 'Thank you, glad to participate responsibly!',
        }),
      }),
      { params: Promise.resolve({ courseId: '7' }) }
    );
    assert.equal(unblockedSendIn7Res.status, 201);

    const teacherDeleteRes = await deleteChatMessage(
      new NextRequest('http://localhost:3000/api/chat/messages/901', {
        method: 'DELETE',
        headers: {
          host: 'localhost:3000',
          origin: 'http://localhost:3000',
          cookie: `edusphere_token=${teacherToken}`,
        },
      }),
      { params: Promise.resolve({ messageId: '901' }) }
    );
    assert.equal(teacherDeleteRes.status, 200);
  } finally {
    unsubscribe();
    courseRepository.findById = origFindCourse;
    courseRepository.isTeacherAssigned = origIsAssignedSol;
    courseRepository.isEnrolled = origIsEnrolled;
    chatPermissions.getActiveBlock = origGetActiveBlock;
    chatRepository.getOrCreateRoom = origGetOrCreateRoom;
    chatRepository.touchPresence = origTouchPresence;
    chatRepository.getRoomMessages = origGetRoomMessages;
    chatRepository.createMessage = origCreateMessage;
    chatRepository.getMessageById = origGetMessageById;
    chatRepository.updateMessage = origUpdateMessage;
    chatRepository.softDeleteMessage = origSoftDeleteMessage;
    chatRepository.setMessagePinned = origSetMessagePinned;
    chatRepository.createReport = origCreateReport;
    chatRepository.createModerationLog = origCreateLog;
    authRepository.findById = origFindUser;
    chatRepository.blockStudent = origBlockStudent;
    chatRepository.getBlockById = origGetBlockById;
    chatRepository.unblockStudentById = origUnblockStudentById;
  }
});

test('Phase 2: Teachers and students are blocked (403) from creating, editing, or deleting course records', async () => {
  const teacherToken = generateToken({
    id: 1,
    email: 'teacher@edusphere.com',
    role: 'teacher',
  });
  const studentToken = generateToken({
    id: 3,
    email: 'student@edusphere.com',
    role: 'student',
  });

  // POST /api/courses blocked for teachers
  const postAsTeacher = await postCourses(
    new NextRequest('http://localhost:3000/api/courses', {
      method: 'POST',
      headers: {
        host: 'localhost:3000',
        origin: 'http://localhost:3000',
        cookie: `edusphere_token=${teacherToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ title: 'Unauthorized Course', course_code: 'NOPE101' }),
    })
  );
  assert.equal(postAsTeacher.status, 403);

  // PUT /api/courses/[id] blocked for teachers and students
  const putAsTeacher = await putCourseById(
    new NextRequest('http://localhost:3000/api/courses/7', {
      method: 'PUT',
      headers: {
        host: 'localhost:3000',
        origin: 'http://localhost:3000',
        cookie: `edusphere_token=${teacherToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ title: 'Edited Title' }),
    }),
    { params: Promise.resolve({ id: '7' }) }
  );
  assert.equal(putAsTeacher.status, 403);

  const putAsStudent = await putCourseById(
    new NextRequest('http://localhost:3000/api/courses/7', {
      method: 'PUT',
      headers: {
        host: 'localhost:3000',
        origin: 'http://localhost:3000',
        cookie: `edusphere_token=${studentToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ title: 'Edited Title' }),
    }),
    { params: Promise.resolve({ id: '7' }) }
  );
  assert.equal(putAsStudent.status, 403);

  // DELETE /api/courses/[id] blocked for teachers
  const deleteAsTeacher = await deleteCourseById(
    new NextRequest('http://localhost:3000/api/courses/7', {
      method: 'DELETE',
      headers: {
        host: 'localhost:3000',
        origin: 'http://localhost:3000',
        cookie: `edusphere_token=${teacherToken}`,
      },
    }),
    { params: Promise.resolve({ id: '7' }) }
  );
  assert.equal(deleteAsTeacher.status, 403);

  // Service-layer defense-in-depth rejects teacher calls directly
  await assert.rejects(
    () => courseService.createCourse({ title: 'Direct', course_code: 'DIR1' }, 1, 'teacher'),
    (err: { statusCode?: number }) => err?.statusCode === 403
  );
  await assert.rejects(
    () => courseService.updateCourse(7, { title: 'Direct Edit' }, 1, 'teacher'),
    (err: { statusCode?: number }) => err?.statusCode === 403
  );
  await assert.rejects(
    () => courseService.deleteCourse(7, 1, 'teacher'),
    (err: { statusCode?: number }) => err?.statusCode === 403
  );
});

test('Phase 3: Teacher courses and course-specific dashboard enforce assignment ownership and course scoping', async () => {
  const teacher1Token = generateToken({
    id: 1,
    email: 't1@edusphere.com',
    role: 'teacher',
  });
  const teacher2Token = generateToken({
    id: 2,
    email: 't2@edusphere.com',
    role: 'teacher',
  });
  const studentToken = generateToken({
    id: 3,
    email: 's3@edusphere.com',
    role: 'student',
  });

  const origFindAll = courseRepository.findAll;
  const origFindById = courseRepository.findById;
  const origIsAssignedDash = courseRepository.isTeacherAssigned;
  const origCourseDashboard = dashboardRepository.getTeacherCourseDashboardData;
  const origFindUser = authRepository.findById;

  try {
    authRepository.findById = async (id: number) => ({
      id,
      full_name: `Teacher ${id}`,
      email: `t${id}@edusphere.com`,
      role: 'teacher',
      account_status: 'ACTIVE',
      token_version: 1,
      avatar_url: null,
      is_email_verified: true,
    });
    courseRepository.isTeacherAssigned = async (courseId, teacherId) =>
      courseId === 7 && teacherId === 1;
    courseRepository.findAll = async (teacherId) =>
      teacherId === 1
        ? [
            {
              id: 7,
              title: 'Mobile Computing',
              description: 'MC desc',
              course_code: 'PGCP-MC',
              category: 'Software Development',
              thumbnail_url: null,
              teacher_id: 1,
              student_count: 14,
              module_count: 10,
            },
          ]
        : [];

    courseRepository.findById = async (id: number) =>
      id === 7
        ? {
            id: 7,
            title: 'Mobile Computing',
            description: 'MC desc',
            course_code: 'PGCP-MC',
            category: 'Software Development',
            thumbnail_url: null,
            teacher_id: 1,
          }
        : null;

    dashboardRepository.getTeacherCourseDashboardData = async (courseId: number) => ({
      stats: {
        total_courses: 1,
        total_students: courseId === 7 ? 14 : 0,
        total_assignments: 3,
        pending_submissions: 2,
        evaluated_submissions: 5,
        upcoming_quizzes: 1,
        total_quizzes: 2,
        total_modules: 10,
        total_materials: 4,
        attendance_rate: 92,
        attendance_records: 24,
        course_progress: 65,
      },
      attendance_stats: { total: 24, present: 20, late: 2, absent: 2, rate: 92 },
      attendance_chart: [
        { name: 'Present', value: 20 },
        { name: 'Late', value: 2 },
        { name: 'Absent', value: 2 },
      ],
      course_progress: {
        total_modules: 10,
        total_assignments: 3,
        evaluated_submissions: 5,
        total_submitted: 7,
        total_expected_submissions: 42,
        completion_percentage: 65,
      },
      enrollment_stats: [],
      submission_stats: [],
      course_performance: [],
      recent_activities: [],
      upcoming_events: [],
    });

    // Assigned teacher gets assigned courses only; teacher 2 gets empty list; student gets 403
    const t1ListRes = await getTeacherAssignedCourses(
      new NextRequest('http://localhost:3000/api/teacher/courses', {
        headers: { cookie: `edusphere_token=${teacher1Token}` },
      })
    );
    assert.equal(t1ListRes.status, 200);
    const t1ListBody = (await t1ListRes.json()) as { data: Array<{ id: number }> };
    assert.equal(t1ListBody.data.length, 1);
    assert.equal(t1ListBody.data[0].id, 7);

    const t2ListRes = await getTeacherAssignedCourses(
      new NextRequest('http://localhost:3000/api/teacher/courses', {
        headers: { cookie: `edusphere_token=${teacher2Token}` },
      })
    );
    assert.equal(t2ListRes.status, 200);
    const t2ListBody = (await t2ListRes.json()) as { data: unknown[] };
    assert.equal(t2ListBody.data.length, 0);

    const studentListRes = await getTeacherAssignedCourses(
      new NextRequest('http://localhost:3000/api/teacher/courses', {
        headers: { cookie: `edusphere_token=${studentToken}` },
      })
    );
    assert.equal(studentListRes.status, 403);

    // Course dashboard allowed for assigned teacher (200), blocked for other teacher (403) and student (403)
    const dashOkRes = await getTeacherCourseDashboard(
      new NextRequest('http://localhost:3000/api/teacher/courses/7/dashboard', {
        headers: { cookie: `edusphere_token=${teacher1Token}` },
      }),
      { params: Promise.resolve({ courseId: '7' }) }
    );
    assert.equal(dashOkRes.status, 200);
    const dashOkBody = (await dashOkRes.json()) as {
      data: { course: { course_code: string }; stats: { attendance_rate: number; total_students: number } };
    };
    assert.equal(dashOkBody.data.course.course_code, 'PGCP-MC');
    assert.equal(dashOkBody.data.stats.total_students, 14);
    assert.equal(dashOkBody.data.stats.attendance_rate, 92);

    const dashForbiddenTeacher = await getTeacherCourseDashboard(
      new NextRequest('http://localhost:3000/api/teacher/courses/7/dashboard', {
        headers: { cookie: `edusphere_token=${teacher2Token}` },
      }),
      { params: Promise.resolve({ courseId: '7' }) }
    );
    assert.equal(dashForbiddenTeacher.status, 403);

    const dashForbiddenStudent = await getTeacherCourseDashboard(
      new NextRequest('http://localhost:3000/api/teacher/courses/7/dashboard', {
        headers: { cookie: `edusphere_token=${studentToken}` },
      }),
      { params: Promise.resolve({ courseId: '7' }) }
    );
    assert.equal(dashForbiddenStudent.status, 403);
  } finally {
    courseRepository.findAll = origFindAll;
    courseRepository.findById = origFindById;
    courseRepository.isTeacherAssigned = origIsAssignedDash;
    dashboardRepository.getTeacherCourseDashboardData = origCourseDashboard;
    authRepository.findById = origFindUser;
  }
});

test('Phase 5-6: Doubt accepted solution, teacher verification, and misinformation report work with strict authorization', async () => {
  const teacherToken = generateToken({
    id: 1,
    email: 't1@edusphere.com',
    role: 'teacher',
  });
  const doubtOwnerToken = generateToken({
    id: 3,
    email: 'owner@edusphere.com',
    role: 'student',
  });
  const peerStudentToken = generateToken({
    id: 4,
    email: 'peer@edusphere.com',
    role: 'student',
  });

  // Misinformation report reason validates cleanly
  assert.equal(
    reportMessageSchema.safeParse({
      reason: 'misinformation',
      description: 'Incorrect SQL complexity claim',
    }).success,
    true
  );

  const origFindCourse = courseRepository.findById;
  const origIsAssignedSol = courseRepository.isTeacherAssigned;
  const origIsEnrolled = courseRepository.isEnrolled;
  const origGetActiveBlock = chatPermissions.getActiveBlock;
  const origGetMessageById = chatRepository.getMessageById;
  const origSetAccepted = chatRepository.setMessageAcceptedSolution;
  const origSetVerified = chatRepository.setMessageVerifiedSolution;
  const origCreateLog = chatRepository.createModerationLog;

  let acceptedFlag = false;
  let verifiedFlag = false;

  const replyMessage = {
    id: 950,
    room_id: 11,
    course_id: 7,
    sender_id: 4,
    sender_name: 'Peer Student',
    sender_role: 'student' as const,
    sender_avatar_url: null,
    parent_message_id: 900,
    parent_sender_id: 3,
    reply_preview: {
      id: 900,
      sender_name: 'Doubt Owner',
      content: 'Why does deadlock happen here?',
      is_deleted: false,
    },
    message_type: 'solution' as const,
    content: 'Use lock ordering across resources.',
    code_language: null,
    code_snippet: null,
    resource_url: null,
    is_edited: false,
    edited_at: null,
    is_deleted: false,
    is_pinned: false,
    pinned_by: null,
    pinned_at: null,
    is_accepted_solution: false,
    accepted_by: null,
    accepted_by_name: null,
    accepted_at: null,
    is_verified_solution: false,
    verified_by: null,
    verified_by_name: null,
    verified_at: null,
    reactions: [],
    created_at: new Date().toISOString(),
  };

  try {
    courseRepository.findById = async (id: number) =>
      id === 7
        ? {
            id: 7,
            title: 'OS Concepts',
            description: null,
            course_code: 'PGCP-AC',
            category: 'Software Development',
            thumbnail_url: null,
            teacher_id: 1,
          }
        : null;
    courseRepository.isTeacherAssigned = async (courseId, teacherId) =>
      courseId === 7 && teacherId === 1;
    courseRepository.isEnrolled = async () => true;
    chatPermissions.getActiveBlock = async () => null;
    chatRepository.createModerationLog = async () => undefined;
    chatRepository.getMessageById = async () => ({
      ...replyMessage,
      is_accepted_solution: acceptedFlag,
      is_verified_solution: verifiedFlag,
    });
    chatRepository.setMessageAcceptedSolution = async (_id, next, actorId) => {
      acceptedFlag = next;
      return {
        ...replyMessage,
        is_accepted_solution: next,
        accepted_by: next ? actorId : null,
        accepted_at: next ? new Date().toISOString() : null,
        is_verified_solution: verifiedFlag,
      };
    };
    chatRepository.setMessageVerifiedSolution = async (_id, next, actorId) => {
      verifiedFlag = next;
      return {
        ...replyMessage,
        is_accepted_solution: acceptedFlag,
        is_verified_solution: next,
        verified_by: next ? actorId : null,
        verified_at: next ? new Date().toISOString() : null,
      };
    };

    // Random peer student (not the doubt owner) CANNOT accept solution -> 403
    const peerAcceptRes = await acceptChatSolution(
      new NextRequest('http://localhost:3000/api/chat/messages/950/accept-solution', {
        method: 'POST',
        headers: {
          host: 'localhost:3000',
          origin: 'http://localhost:3000',
          cookie: `edusphere_token=${peerStudentToken}`,
        },
      }),
      { params: Promise.resolve({ messageId: '950' }) }
    );
    assert.equal(peerAcceptRes.status, 403);

    // Doubt owner CAN accept solution -> 200
    const ownerAcceptRes = await acceptChatSolution(
      new NextRequest('http://localhost:3000/api/chat/messages/950/accept-solution', {
        method: 'POST',
        headers: {
          host: 'localhost:3000',
          origin: 'http://localhost:3000',
          cookie: `edusphere_token=${doubtOwnerToken}`,
        },
      }),
      { params: Promise.resolve({ messageId: '950' }) }
    );
    assert.equal(ownerAcceptRes.status, 200);
    const ownerAcceptBody = (await ownerAcceptRes.json()) as {
      data: { is_accepted_solution: boolean };
    };
    assert.equal(ownerAcceptBody.data.is_accepted_solution, true);

    // Students CANNOT verify solution -> 403
    const studentVerifyRes = await verifyChatSolution(
      new NextRequest('http://localhost:3000/api/chat/messages/950/verify-solution', {
        method: 'POST',
        headers: {
          host: 'localhost:3000',
          origin: 'http://localhost:3000',
          cookie: `edusphere_token=${doubtOwnerToken}`,
        },
      }),
      { params: Promise.resolve({ messageId: '950' }) }
    );
    assert.equal(studentVerifyRes.status, 403);

    // Assigned teacher CAN verify solution -> 200
    const teacherVerifyRes = await verifyChatSolution(
      new NextRequest('http://localhost:3000/api/chat/messages/950/verify-solution', {
        method: 'POST',
        headers: {
          host: 'localhost:3000',
          origin: 'http://localhost:3000',
          cookie: `edusphere_token=${teacherToken}`,
        },
      }),
      { params: Promise.resolve({ messageId: '950' }) }
    );
    assert.equal(teacherVerifyRes.status, 200);
    const teacherVerifyBody = (await teacherVerifyRes.json()) as {
      data: { is_verified_solution: boolean };
    };
    assert.equal(teacherVerifyBody.data.is_verified_solution, true);
  } finally {
    courseRepository.findById = origFindCourse;
    courseRepository.isTeacherAssigned = origIsAssignedSol;
    courseRepository.isEnrolled = origIsEnrolled;
    chatPermissions.getActiveBlock = origGetActiveBlock;
    chatRepository.getMessageById = origGetMessageById;
    chatRepository.setMessageAcceptedSolution = origSetAccepted;
    chatRepository.setMessageVerifiedSolution = origSetVerified;
    chatRepository.createModerationLog = origCreateLog;
  }
});

test('Unified 8 PGCP courses catalog, canonical sorting, non-official isolation, and co-teacher access', async () => {
  assert.equal(OFFICIAL_COURSES.length, 8);
  assert.equal(isOfficialCourseCode('PGCP-AC'), true);
  assert.equal(isOfficialCourseCode('PGCP-CSF'), true);
  assert.equal(isOfficialCourseCode('CS401'), false);

  const shuffled = [
    { course_code: 'PGCP-CSF', category: 'Security & Blockchain' },
    { course_code: 'PGCP-AC', category: 'Software Development' },
    { course_code: 'PGCP-AI', category: 'Artificial Intelligence & Data Science' },
    { course_code: 'PGCP-VLSI', category: 'Electronics & Software' },
  ];
  const sorted = sortCoursesCanonically(shuffled);
  assert.deepEqual(
    sorted.map((c) => c.course_code),
    ['PGCP-AC', 'PGCP-VLSI', 'PGCP-AI', 'PGCP-CSF']
  );
  const grouped = groupOfficialCoursesByCategory(shuffled);
  assert.deepEqual(
    grouped.map(([cat]) => cat),
    [
      'Software Development',
      'Electronics & Software',
      'Artificial Intelligence & Data Science',
      'Security & Blockchain',
    ]
  );

  // Co-teacher (id=9) accesses course 7 shared room alongside primary teacher (id=1) & student (id=3)
  const coTeacherToken = generateToken({
    id: 9,
    email: 'co@edusphere.com',
    role: 'teacher',
  });
  const outsiderTeacherToken = generateToken({
    id: 99,
    email: 'outsider@edusphere.com',
    role: 'teacher',
  });

  const origFindById = courseRepository.findById;
  const origIsAssigned = courseRepository.isTeacherAssigned;
  const origGetRoom = chatRepository.getOrCreateRoom;
  const origTouch = chatRepository.touchPresence;
  const origGetMessages = chatRepository.getRoomMessages;

  try {
    courseRepository.findById = async (id: number) =>
      id === 7
        ? {
            id: 7,
            title: 'Post Graduate Certificate Programme in Mobile Computing',
            description: null,
            course_code: 'PGCP-MC',
            category: 'Software Development',
            thumbnail_url: null,
            teacher_id: 1,
          }
        : id === 999
          ? {
              id: 999,
              title: 'Obsolete Legacy Course',
              description: null,
              course_code: 'OLD-101',
              category: 'Legacy',
              thumbnail_url: null,
              teacher_id: 1,
            }
          : null;

    courseRepository.isTeacherAssigned = async (courseId, teacherId) =>
      courseId === 7 && (teacherId === 1 || teacherId === 9);
    chatRepository.getOrCreateRoom = async (courseId) => ({
      id: 1,
      course_id: courseId,
      created_at: new Date().toISOString(),
    });
    chatRepository.touchPresence = async () => 2;
    chatRepository.getRoomMessages = async () => ({
      messages: [],
      hasMore: false,
    });

    // Co-teacher accesses PGCP-MC chat room (200)
    const coTeacherRes = await getChatRoomMessages(
      new NextRequest('http://localhost:3000/api/chat/rooms/7/messages', {
        headers: { cookie: `edusphere_token=${coTeacherToken}` },
      }),
      { params: Promise.resolve({ courseId: '7' }) }
    );
    assert.equal(coTeacherRes.status, 200);

    // Unassigned teacher is blocked (403)
    const outsiderRes = await getChatRoomMessages(
      new NextRequest('http://localhost:3000/api/chat/rooms/7/messages', {
        headers: { cookie: `edusphere_token=${outsiderTeacherToken}` },
      }),
      { params: Promise.resolve({ courseId: '7' }) }
    );
    assert.equal(outsiderRes.status, 403);

    // Non-official legacy course is blocked cleanly from enrollment & chat (404)
    await assert.rejects(
      () => courseService.enrollInCourse(999, 3),
      (err: { statusCode?: number }) => err?.statusCode === 404
    );
    const legacyChatRes = await getChatRoomMessages(
      new NextRequest('http://localhost:3000/api/chat/rooms/999/messages', {
        headers: { cookie: `edusphere_token=${coTeacherToken}` },
      }),
      { params: Promise.resolve({ courseId: '999' }) }
    );
    assert.equal(legacyChatRes.status, 404);
  } finally {
    courseRepository.findById = origFindById;
    courseRepository.isTeacherAssigned = origIsAssigned;
    chatRepository.getOrCreateRoom = origGetRoom;
    chatRepository.touchPresence = origTouch;
    chatRepository.getRoomMessages = origGetMessages;
  }
});

test('Phase 2: Assignment & Evaluation Zod schemas validate subject fields, file types, and incomplete reason', () => {
  const validCreate = createAssignmentSchema.parse({
    course_id: 7,
    module_id: 12,
    title: 'Java Socket Programming Lab',
    description: 'Build a multi-threaded client-server chat app',
    max_marks: 100,
    allowed_file_types: 'pdf, .java, ZIP',
    max_file_size_mb: 15,
    allow_late_submission: 'true',
    allow_resubmission: 'false',
    status: 'draft',
  });
  assert.equal(validCreate.module_id, 12);
  assert.deepEqual(validCreate.allowed_file_types, ['pdf', 'java', 'zip']);
  assert.equal(validCreate.max_file_size_mb, 15);
  assert.equal(validCreate.allow_late_submission, true);
  assert.equal(validCreate.allow_resubmission, false);
  assert.equal(validCreate.status, 'draft');

  // Disallow unsafe extensions like .exe or .sh
  assert.throws(() =>
    createAssignmentSchema.parse({
      course_id: 7,
      title: 'Unsafe test',
      allowed_file_types: ['pdf', 'exe'],
    })
  );

  // Valid evaluated submission
  const evalOk = evaluateSubmissionSchema.parse({
    marks: 85,
    evaluation_status: 'evaluated',
    feedback: 'Good implementation.',
  });
  assert.equal(evalOk.marks, 85);
  assert.equal(evalOk.evaluation_status, 'evaluated');

  // Missing marks when status is evaluated fails
  assert.throws(() =>
    evaluateSubmissionSchema.parse({
      evaluation_status: 'evaluated',
      feedback: 'No score provided',
    })
  );

  // Incomplete without reason/feedback fails
  assert.throws(() =>
    evaluateSubmissionSchema.parse({
      evaluation_status: 'incomplete',
    })
  );

  // Incomplete with reason passes even without marks
  const incompleteOk = evaluateSubmissionSchema.parse({
    evaluation_status: 'incomplete',
    incomplete_reason: 'Missing database connection module.',
    allow_resubmit: true,
  });
  assert.equal(incompleteOk.evaluation_status, 'incomplete');
  assert.equal(incompleteOk.allow_resubmit, true);

  // Update schema accepts archived status and valid file types
  const updateOk = updateAssignmentSchema.parse({
    status: 'archived',
    allowed_file_types: JSON.stringify(['py', 'sql']),
  });
  assert.equal(updateOk.status, 'archived');
  assert.deepEqual(updateOk.allowed_file_types, ['py', 'sql']);

  // Request resubmission requires a non-trivial reason
  assert.throws(() => requestResubmissionSchema.parse({ reason: 'no' }));
  const reqOk = requestResubmissionSchema.parse({
    reason: 'I fixed the SQL foreign key error in version 2.',
  });
  assert.ok(reqOk.reason.includes('SQL'));
});

test('Phase 3: Secure academic file upload validates extensions/magic bytes & subjects endpoint enforces role/enrollment', async () => {
  // 1. Valid Java source code upload succeeds and records original filename + size
  const javaFile = new File(['public class Main { public static void main(String[] a) {} }'], 'Solution.java', {
    type: 'text/plain',
  });
  const savedJava = await saveUploadedFile(javaFile, 'assignments', {
    allowedExtensions: ['java', 'pdf'],
    maxSizeBytes: 5 * 1024 * 1024,
  });
  assert.equal(savedJava.originalFilename, 'Solution.java');
  assert.ok(savedJava.url.startsWith('/uploads/assignments/'));
  const readBack = await readStoredUploadFile(savedJava.url);
  assert.ok(readBack.buffer.toString('utf8').includes('class Main'));

  const fsMod = await import('node:fs/promises');
  await fsMod.unlink(readBack.resolvedFile).catch(() => {});

  // 2. Spoofed PDF without %PDF- magic bytes is rejected
  const fakePdf = new File(['MZ_FAKE_EXE_BYTES'], 'malware.pdf', {
    type: 'application/pdf',
  });
  await assert.rejects(
    () => saveUploadedFile(fakePdf, 'assignments'),
    (err: { statusCode?: number; message?: string }) =>
      err?.statusCode === 400 && /PDF/i.test(err?.message || '')
  );

  // 3. Disallowed extension is rejected when assignment restricts file types
  const disallowedPy = new File(['print(1)'], 'script.py', {
    type: 'text/plain',
  });
  await assert.rejects(
    () =>
      saveUploadedFile(disallowedPy, 'assignments', {
        allowedExtensions: ['pdf', 'java'],
      }),
    (err: { statusCode?: number }) => err?.statusCode === 400
  );

  // 4. GET /api/courses/[id]/subjects enforces course assignment & student enrollment
  const origFindById = courseRepository.findById;
  const origIsAssigned = courseRepository.isTeacherAssigned;
  const origIsEnrolled = courseRepository.isEnrolled;
  const origGetSubjects = assignmentRepository.getSubjectsWithStats;

  try {
    const teacherToken = generateToken({
      id: 1,
      email: 't@test.com',
      role: 'teacher',
    });
    const studentToken = generateToken({
      id: 3,
      email: 's@test.com',
      role: 'student',
    });

    courseRepository.findById = async (id) =>
      id === 7
        ? {
            id: 7,
            title: 'PGCP-MC Title',
            course_code: 'PGCP-MC',
            description: null,
            category: 'Mobile',
            thumbnail_url: null,
            teacher_id: 1,
          }
        : null;

    courseRepository.isTeacherAssigned = async (cid, tid) => cid === 7 && tid === 1;
    courseRepository.isEnrolled = async (cid, sid) => cid === 7 && sid === 3;
    assignmentRepository.getSubjectsWithStats = async () => [
      {
        id: 11,
        course_id: 7,
        course_title: 'PGCP-MC Title',
        course_code: 'PGCP-MC',
        module_number: 1,
        title: 'Java Programming',
        duration_hours: '40h',
        syllabus_content: 'Core Java',
        total_assignments: 2,
        published_assignments: 2,
        closed_assignments: 0,
        draft_assignments: 0,
        total_submissions: 1,
        pending_evaluations: 1,
        evaluated_count: 1,
        total_students: 10,
      },
    ];

    const okTeacher = await getCourseSubjectsRoute(
      new NextRequest('http://localhost:3000/api/courses/7/subjects', {
        headers: {
          host: 'localhost:3000',
          origin: 'http://localhost:3000',
          cookie: `edusphere_token=${teacherToken}`,
        },
      }),
      { params: Promise.resolve({ id: '7' }) }
    );
    assert.equal(okTeacher.status, 200);
    const teacherJson = await okTeacher.json();
    assert.equal(teacherJson.data.subjects.length, 1);
    assert.equal(teacherJson.data.subjects[0].title, 'Java Programming');

    courseRepository.isEnrolled = async () => false;
    const blockedStudent = await getCourseSubjectsRoute(
      new NextRequest('http://localhost:3000/api/courses/7/subjects', {
        headers: { cookie: `edusphere_token=${studentToken}` },
      }),
      { params: Promise.resolve({ id: '7' }) }
    );
    assert.equal(blockedStudent.status, 403);
  } finally {
    courseRepository.findById = origFindById;
    courseRepository.isTeacherAssigned = origIsAssigned;
    courseRepository.isEnrolled = origIsEnrolled;
    assignmentRepository.getSubjectsWithStats = origGetSubjects;
  }
});

test('Phase 4-6: Subject-wise assignments, draft isolation, archive protection, roster & evaluation workflow', async () => {
  const origFindCourse = courseRepository.findById;
  const origIsAssigned = courseRepository.isTeacherAssigned;
  const origIsEnrolled = courseRepository.isEnrolled;
  const origFindSubj = assignmentRepository.findSubjectById;
  const origFindBySubjTeacher = assignmentRepository.findBySubjectForTeacher;
  const origFindBySubjStudent = assignmentRepository.findBySubjectForStudent;
  const origCreateAssign = assignmentRepository.create;
  const origFindAssign = assignmentRepository.findById;
  const origHasSubs = assignmentRepository.hasSubmissions;
  const origRoster = assignmentRepository.getAssignmentRosterWithSubmissions;
  const origGetSubById = assignmentRepository.getSubmissionById;
  const origGetStudentSub = assignmentRepository.getStudentSubmission;
  const origCreateSub = assignmentRepository.createSubmission;
  const origResubmitSub = assignmentRepository.resubmitSubmission;
  const origEvalSub = assignmentRepository.evaluateSubmission;
  const origReopenSub = assignmentRepository.reopenSubmissionForResubmit;
  const origNotifCreate = notificationRepository.create;
  const origNotifCourse = notificationRepository.createForCourseStudents;
  const origAuthFindById = authRepository.findById;

  try {
    authRepository.findById = async (id: number) => ({
      id,
      full_name: id === 3 ? 'Student 3' : `Teacher ${id}`,
      email: id === 3 ? 's3@test.com' : `t${id}@test.com`,
      role: id === 3 ? 'student' : 'teacher',
      account_status: 'ACTIVE',
      token_version: 1,
      avatar_url: null,
      is_email_verified: true,
    });
    const teacherToken = generateToken({ id: 1, email: 't1@test.com', role: 'teacher' });
    const outsiderTeacherToken = generateToken({ id: 99, email: 't99@test.com', role: 'teacher' });
    const studentToken = generateToken({ id: 3, email: 's3@test.com', role: 'student' });

    courseRepository.findById = async (id) =>
      id === 7
        ? {
            id: 7,
            title: 'PGCP-MC',
            course_code: 'PGCP-MC',
            description: null,
            category: 'Mobile',
            thumbnail_url: null,
            teacher_id: 1,
          }
        : null;
    courseRepository.isTeacherAssigned = async (cid, tid) => cid === 7 && tid === 1;
    courseRepository.isEnrolled = async (cid, sid) => cid === 7 && sid === 3;
    assignmentRepository.findSubjectById = async (sid) =>
      sid === 11
        ? {
            id: 11,
            course_id: 7,
            module_number: 1,
            title: 'Java Programming',
            duration_hours: '40h',
            course_title: 'PGCP-MC',
            course_code: 'PGCP-MC',
            teacher_id: 1,
          }
        : null;
    notificationRepository.create = async () => 1;
    notificationRepository.createForCourseStudents = async () => {};

    // 1. Unassigned teacher is blocked from subject assignments (403)
    const blockedTeacherRes = await getTeacherSubjectAssignments(
      new NextRequest('http://localhost:3000/api/teacher/subjects/11/assignments', {
        headers: { cookie: `edusphere_token=${outsiderTeacherToken}` },
      }),
      { params: Promise.resolve({ subjectId: '11' }) }
    );
    assert.equal(blockedTeacherRes.status, 403);

    // 2. Assigned teacher creates draft assignment -> students NOT notified yet
    let notifCalled = 0;
    notificationRepository.createForCourseStudents = async () => {
      notifCalled += 1;
    };
    assignmentRepository.create = async (data) => ({
      id: 501,
      course_id: data.course_id,
      module_id: data.module_id ?? null,
      title: data.title,
      description: data.description ?? null,
      instructions: null,
      attachment_url: null,
      due_date: null,
      max_marks: data.max_marks ?? 100,
      allow_late_submission: false,
      allow_resubmission: true,
      status: data.status ?? 'draft',
    });

    const createDraftRes = await postTeacherSubjectAssignment(
      new NextRequest('http://localhost:3000/api/teacher/subjects/11/assignments', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          host: 'localhost:3000',
          origin: 'http://localhost:3000',
          cookie: `edusphere_token=${teacherToken}`,
        },
        body: JSON.stringify({
          title: 'Java Lab Draft',
          max_marks: 50,
          status: 'draft',
        }),
      }),
      { params: Promise.resolve({ subjectId: '11' }) }
    );
    assert.equal(createDraftRes.status, 201);
    assert.equal(notifCalled, 0);

    // 3. Student cannot view draft assignment (404)
    assignmentRepository.findById = async (id) =>
      id === 501
        ? {
            id: 501,
            course_id: 7,
            module_id: 11,
            title: 'Java Lab Draft',
            description: null,
            instructions: null,
            attachment_url: null,
            due_date: null,
            max_marks: 50,
            allow_late_submission: false,
            allow_resubmission: true,
            status: 'draft',
            teacher_id: 1,
          }
        : null;
    await assert.rejects(
      () => assignmentService.getAssignmentById(501, { id: 3, role: 'student' }),
      (err: { statusCode?: number }) => err?.statusCode === 404
    );

    // 4. Hard-delete is blocked (409) when assignment has submissions
    assignmentRepository.hasSubmissions = async () => true;
    const delConflict = await deleteTeacherAssignment(
      new NextRequest('http://localhost:3000/api/teacher/assignments/501', {
        method: 'DELETE',
        headers: {
          host: 'localhost:3000',
          origin: 'http://localhost:3000',
          cookie: `edusphere_token=${teacherToken}`,
        },
      }),
      { params: Promise.resolve({ assignmentId: '501' }) }
    );
    assert.equal(delConflict.status, 409);

    // 5. Student subject assignments endpoint enforces enrollment & returns published items
    assignmentRepository.findBySubjectForStudent = async () => [];
    const stuSubjOk = await getStudentSubjectAssignments(
      new NextRequest('http://localhost:3000/api/student/subjects/11/assignments', {
        headers: { cookie: `edusphere_token=${studentToken}` },
      }),
      { params: Promise.resolve({ subjectId: '11' }) }
    );
    assert.equal(stuSubjOk.status, 200);

    // 6. Teacher assignment roster returns both Submitted & Not Submitted students
    assignmentRepository.findById = async () => ({
      id: 502,
      course_id: 7,
      module_id: 11,
      title: 'Java Lab 1',
      description: null,
      instructions: null,
      attachment_url: null,
      due_date: null,
      max_marks: 100,
      allow_late_submission: false,
      allow_resubmission: true,
      status: 'published',
      teacher_id: 1,
    });
    assignmentRepository.getAssignmentRosterWithSubmissions = async () => [
      {
        student_id: 3,
        student_name: 'Student A',
        student_email: 'a@test.com',
        enrolled_at: new Date().toISOString(),
        submission: {
          id: 90,
          assignment_id: 502,
          student_id: 3,
          file_url: '/uploads/assignments/sub.pdf',
          original_filename: 'Lab1.pdf',
          submission_text: 'Done',
          submitted_at: new Date().toISOString(),
          marks: null,
          feedback: null,
          evaluated_at: null,
          status: 'submitted',
          current_version: 1,
        },
      },
      {
        student_id: 4,
        student_name: 'Student B',
        student_email: 'b@test.com',
        enrolled_at: new Date().toISOString(),
        submission: null,
      },
    ];

    const rosterRes = await getTeacherAssignmentRoster(
      new NextRequest('http://localhost:3000/api/teacher/assignments/502/submissions', {
        headers: {
          host: 'localhost:3000',
          origin: 'http://localhost:3000',
          cookie: `edusphere_token=${teacherToken}`,
        },
      }),
      { params: Promise.resolve({ assignmentId: '502' }) }
    );
    assert.equal(rosterRes.status, 200);
    const rosterJson = await rosterRes.json();
    assert.equal(rosterJson.data.stats.total_students, 2);
    assert.equal(rosterJson.data.stats.submitted_count, 1);
    assert.equal(rosterJson.data.stats.not_submitted_count, 1);

    // 7. Evaluated submission rejects resubmission until teacher reopens, and rejects > max_marks
    assignmentRepository.getSubmissionById = async () => ({
      id: 90,
      assignment_id: 502,
      student_id: 3,
      file_url: '/uploads/assignments/sub.pdf',
      submission_text: 'Done',
      submitted_at: new Date().toISOString(),
      marks: 85,
      feedback: 'Good work',
      evaluated_at: new Date().toISOString(),
      status: 'evaluated',
      current_version: 1,
      allow_resubmit: false,
      max_marks: 100,
      course_id: 7,
      teacher_id: 1,
      assignment_title: 'Java Lab 1',
    });

    // Reject marks > max_marks
    const tooHighRes = await evaluateTeacherSubmission(
      new NextRequest('http://localhost:3000/api/teacher/submissions/90/evaluate', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          host: 'localhost:3000',
          origin: 'http://localhost:3000',
          cookie: `edusphere_token=${teacherToken}`,
        },
        body: JSON.stringify({
          evaluation_status: 'evaluated',
          marks: 150,
          feedback: 'Too high',
        }),
      }),
      { params: Promise.resolve({ submissionId: '90' }) }
    );
    assert.equal(tooHighRes.status, 400);

    // Block evaluated student from resubmitting without reopen
    assignmentRepository.getStudentSubmission = async () => ({
      id: 90,
      assignment_id: 502,
      student_id: 3,
      file_url: '/uploads/assignments/sub.pdf',
      submission_text: 'Done',
      submitted_at: new Date().toISOString(),
      marks: 85,
      feedback: 'Good',
      evaluated_at: new Date().toISOString(),
      status: 'evaluated',
      allow_resubmit: false,
      current_version: 1,
    });
    await assert.rejects(
      () => assignmentService.submitAssignment(502, 3, null, 'Trying overwrite'),
      (err: { statusCode?: number }) => err?.statusCode === 409
    );

    // Teacher reopens resubmission
    assignmentRepository.reopenSubmissionForResubmit = async () => ({
      id: 90,
      assignment_id: 502,
      student_id: 3,
      file_url: '/uploads/assignments/sub.pdf',
      submission_text: 'Done',
      submitted_at: new Date().toISOString(),
      marks: null,
      feedback: 'Add exception handling',
      incomplete_reason: 'Add exception handling',
      evaluated_at: new Date().toISOString(),
      status: 'needs_resubmission',
      allow_resubmit: true,
      current_version: 1,
    });
    const reopenRes = await reopenTeacherSubmission(
      new NextRequest('http://localhost:3000/api/teacher/submissions/90/request-resubmission', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          host: 'localhost:3000',
          origin: 'http://localhost:3000',
          cookie: `edusphere_token=${teacherToken}`,
        },
        body: JSON.stringify({ reason: 'Add exception handling' }),
      }),
      { params: Promise.resolve({ submissionId: '90' }) }
    );
    assert.equal(reopenRes.status, 200);

    // Now student resubmits v2 cleanly
    assignmentRepository.getStudentSubmission = async () => ({
      id: 90,
      assignment_id: 502,
      student_id: 3,
      file_url: '/uploads/assignments/sub.pdf',
      submission_text: 'Done',
      submitted_at: new Date().toISOString(),
      marks: null,
      feedback: 'Add exception handling',
      evaluated_at: new Date().toISOString(),
      status: 'needs_resubmission',
      allow_resubmit: true,
      current_version: 1,
    });
    assignmentRepository.resubmitSubmission = async (_sid, data) => ({
      id: 90,
      assignment_id: 502,
      student_id: 3,
      file_url: data.file_url,
      submission_text: data.submission_text,
      submitted_at: new Date().toISOString(),
      marks: null,
      feedback: null,
      evaluated_at: null,
      status: 'submitted',
      current_version: 2,
      is_late: data.is_late,
    });
    const v2 = await assignmentService.submitAssignment(502, 3, null, 'Fixed try/catch');
    assert.equal(v2.current_version, 2);
  } finally {
    courseRepository.findById = origFindCourse;
    courseRepository.isTeacherAssigned = origIsAssigned;
    courseRepository.isEnrolled = origIsEnrolled;
    assignmentRepository.findSubjectById = origFindSubj;
    assignmentRepository.findBySubjectForTeacher = origFindBySubjTeacher;
    assignmentRepository.findBySubjectForStudent = origFindBySubjStudent;
    assignmentRepository.create = origCreateAssign;
    assignmentRepository.findById = origFindAssign;
    assignmentRepository.hasSubmissions = origHasSubs;
    assignmentRepository.getAssignmentRosterWithSubmissions = origRoster;
    assignmentRepository.getSubmissionById = origGetSubById;
    assignmentRepository.getStudentSubmission = origGetStudentSub;
    assignmentRepository.createSubmission = origCreateSub;
    assignmentRepository.resubmitSubmission = origResubmitSub;
    assignmentRepository.evaluateSubmission = origEvalSub;
    assignmentRepository.reopenSubmissionForResubmit = origReopenSub;
    notificationRepository.create = origNotifCreate;
    notificationRepository.createForCourseStudents = origNotifCourse;
    assignmentRepository.findBySubjectForTeacher = origFindBySubjTeacher;
    assignmentRepository.createSubmission = origCreateSub;
    assignmentRepository.evaluateSubmission = origEvalSub;
    authRepository.findById = origAuthFindById;
  }
});

test('Student Management: enforces teacher role, course isolation, deduplicated multi-course directory, and safe profile access', async () => {
  const origFindCourse = courseRepository.findById;
  const origFindAllCourses = courseRepository.findAll;
  const origIsAssigned = courseRepository.isTeacherAssigned;
  const origGetDir = teacherStudentsRepository.getDirectory;
  const origFindSafe = teacherStudentsRepository.findSafeStudentById;
  const origIsInCourses = teacherStudentsRepository.isStudentInTeacherCourses;
  const origGetCourses = teacherStudentsRepository.getStudentAuthorizedCourses;
  const origGetSummary = teacherStudentsRepository.getStudentAcademicSummary;
  const origGetAssignments = teacherStudentsRepository.getStudentAssignmentPerformance;
  const origGetQuizzes = teacherStudentsRepository.getStudentQuizPerformance;
  const origGetAttendance = teacherStudentsRepository.getStudentAttendance;
  const origAuthFindById = authRepository.findById;

  try {
    authRepository.findById = async (id: number) => ({
      id,
      full_name: `Teacher ${id}`,
      email: `t${id}@test.com`,
      role: 'teacher',
      account_status: 'ACTIVE',
      token_version: 1,
      avatar_url: null,
      is_email_verified: true,
    });
    const teacherToken = generateToken({ id: 1, email: 't1@test.com', role: 'teacher' });
    const outsiderTeacherToken = generateToken({ id: 7, email: 't7@test.com', role: 'teacher' });
    const studentToken = generateToken({ id: 8, email: 's8@test.com', role: 'student' });

    courseRepository.findById = async (id) =>
      id === 7
        ? {
            id: 7,
            title: 'PGCP-MC',
            course_code: 'PGCP-MC',
            description: null,
            category: 'Mobile',
            thumbnail_url: null,
            teacher_id: 1,
          }
        : null;
    courseRepository.isTeacherAssigned = async (cid, tid) => cid === 7 && tid === 1;
    courseRepository.findAll = async () => [
      {
        id: 7,
        title: 'PGCP-MC',
        course_code: 'PGCP-MC',
        description: null,
        category: 'Mobile',
        thumbnail_url: null,
        teacher_id: 1,
        student_count: 1,
      },
    ];

    teacherStudentsRepository.getDirectory = async (_tid, query) => ({
      stats: {
        total_students: 1,
        active_students: 1,
        total_assigned_courses: 2,
        total_enrollments: query.course_id ? 1 : 2,
      },
      students: [
        {
          id: 8,
          full_name: 'Harsh Saurangpate',
          email: 'harsh@example.com',
          avatar_url: null,
          is_email_verified: true,
          registration_date: new Date().toISOString(),
          enrolled_courses: [
            {
              course_id: 7,
              course_code: 'PGCP-MC',
              title: 'Mobile Computing',
              category: 'Mobile',
              enrolled_at: new Date().toISOString(),
            },
            {
              course_id: 6,
              course_code: 'PGCP-AC',
              title: 'Advanced Computing',
              category: 'Software',
              enrolled_at: new Date().toISOString(),
            },
          ],
          enrolled_course_count: 2,
          first_enrolled_at: new Date().toISOString(),
          latest_enrolled_at: new Date().toISOString(),
          submitted_assignments: 1,
          total_assignments: 2,
          completed_quizzes: 1,
          attendance_percentage: 90,
        },
      ],
      pagination: { page: query.page, limit: query.limit, total: 1, total_pages: 1 },
    });

    // 1. Students cannot access teacher directory (403)
    const stuBlocked = await getTeacherStudentsDirectory(
      new NextRequest('http://localhost:3000/api/teacher/students', {
        headers: { cookie: `edusphere_token=${studentToken}` },
      })
    );
    assert.equal(stuBlocked.status, 403);

    // 2. Unassigned teacher cannot filter by teacher 1's course (403)
    const outsiderCourseBlocked = await getTeacherStudentsDirectory(
      new NextRequest('http://localhost:3000/api/teacher/students?course_id=7', {
        headers: { cookie: `edusphere_token=${outsiderTeacherToken}` },
      })
    );
    assert.equal(outsiderCourseBlocked.status, 403);

    // 3. Assigned teacher retrieves deduplicated multi-course directory (200)
    const dirOk = await getTeacherStudentsDirectory(
      new NextRequest('http://localhost:3000/api/teacher/students?course_id=7&search=Harsh', {
        headers: { cookie: `edusphere_token=${teacherToken}` },
      })
    );
    assert.equal(dirOk.status, 200);
    const dirJson = await dirOk.json();
    assert.equal(dirJson.data.students.length, 1);
    assert.equal(dirJson.data.students[0].enrolled_courses.length, 2);
    assert.equal(dirJson.data.stats.total_students, 1);

    // 4. Student Profile endpoints block unauthorized teacher (403) & omit private auth secrets
    teacherStudentsRepository.findSafeStudentById = async (sid) =>
      sid === 8
        ? {
            id: 8,
            full_name: 'Harsh Saurangpate',
            email: 'harsh@example.com',
            avatar_url: null,
            is_email_verified: true,
            created_at: new Date().toISOString(),
            updated_at: null,
          }
        : null;
    teacherStudentsRepository.isStudentInTeacherCourses = async (tid, sid) =>
      tid === 1 && sid === 8;

    const profileForbidden = await getTeacherStudentProfile(
      new NextRequest('http://localhost:3000/api/teacher/students/8', {
        headers: { cookie: `edusphere_token=${outsiderTeacherToken}` },
      }),
      { params: Promise.resolve({ studentId: '8' }) }
    );
    assert.equal(profileForbidden.status, 403);

    teacherStudentsRepository.getStudentAuthorizedCourses = async () => [];
    teacherStudentsRepository.getStudentAcademicSummary = async () => ({
      total_assignments: 2,
      submitted_assignments: 1,
      pending_assignments: 1,
      evaluated_assignments: 1,
      incomplete_assignments: 0,
      submission_rate: 50,
      avg_assignment_percentage: 85,
      total_quizzes: 1,
      completed_quizzes: 1,
      avg_quiz_percentage: 90,
      qb_completed_quizzes: 0,
      qb_avg_percentage: null,
      attendance_total: 10,
      attendance_present: 9,
      attendance_late: 0,
      attendance_absent: 1,
      attendance_percentage: 90,
      course_progress_percentage: 50,
    });
    teacherStudentsRepository.getStudentAssignmentPerformance = async () => [];
    teacherStudentsRepository.getStudentQuizPerformance = async () => [];
    teacherStudentsRepository.getStudentAttendance = async () => ({
      by_course: [],
      records: [],
    });

    const profileOk = await getTeacherStudentProfile(
      new NextRequest('http://localhost:3000/api/teacher/students/8?course_id=7', {
        headers: { cookie: `edusphere_token=${teacherToken}` },
      }),
      { params: Promise.resolve({ studentId: '8' }) }
    );
    assert.equal(profileOk.status, 200);
    const profJson = await profileOk.json();
    assert.equal(profJson.data.personal.id, 8);
    assert.equal('password' in profJson.data.personal, false);
    assert.equal(profJson.data.academic_summary.avg_quiz_percentage, 90);

    const [coursesRes, summaryRes, assignRes, quizRes, attRes] =
      await Promise.all([
        getTeacherStudentCourses(
          new NextRequest('http://localhost:3000/api/teacher/students/8/courses', {
            headers: { cookie: `edusphere_token=${teacherToken}` },
          }),
          { params: Promise.resolve({ studentId: '8' }) }
        ),
        getTeacherStudentSummary(
          new NextRequest('http://localhost:3000/api/teacher/students/8/academic-summary', {
            headers: { cookie: `edusphere_token=${teacherToken}` },
          }),
          { params: Promise.resolve({ studentId: '8' }) }
        ),
        getTeacherStudentAssignments(
          new NextRequest('http://localhost:3000/api/teacher/students/8/assignments', {
            headers: { cookie: `edusphere_token=${teacherToken}` },
          }),
          { params: Promise.resolve({ studentId: '8' }) }
        ),
        getTeacherStudentQuizzes(
          new NextRequest('http://localhost:3000/api/teacher/students/8/quizzes', {
            headers: { cookie: `edusphere_token=${teacherToken}` },
          }),
          { params: Promise.resolve({ studentId: '8' }) }
        ),
        getTeacherStudentAttendance(
          new NextRequest('http://localhost:3000/api/teacher/students/8/attendance', {
            headers: { cookie: `edusphere_token=${teacherToken}` },
          }),
          { params: Promise.resolve({ studentId: '8' }) }
        ),
      ]);

    assert.equal(coursesRes.status, 200);
    assert.equal(summaryRes.status, 200);
    assert.equal(assignRes.status, 200);
    assert.equal(quizRes.status, 200);
    assert.equal(attRes.status, 200);
  } finally {
    courseRepository.findById = origFindCourse;
    courseRepository.findAll = origFindAllCourses;
    courseRepository.isTeacherAssigned = origIsAssigned;
    teacherStudentsRepository.getDirectory = origGetDir;
    teacherStudentsRepository.findSafeStudentById = origFindSafe;
    teacherStudentsRepository.isStudentInTeacherCourses = origIsInCourses;
    teacherStudentsRepository.getStudentAuthorizedCourses = origGetCourses;
    teacherStudentsRepository.getStudentAcademicSummary = origGetSummary;
    teacherStudentsRepository.getStudentAssignmentPerformance = origGetAssignments;
    teacherStudentsRepository.getStudentQuizPerformance = origGetQuizzes;
    teacherStudentsRepository.getStudentAttendance = origGetAttendance;
    authRepository.findById = origAuthFindById;
  }
});

test('Phase 9 RBAC Security Suite: enforces student-only signup, role escalation blocking, teacher approval/suspension, and admin/course isolation', async () => {
  const origFindByEmail = authRepository.findByEmail;
  const origFindById = authRepository.findById;
  const origCreateUser = authRepository.create;
  const origUpdateProfile = authRepository.updateProfile;
  const origListTeachers = adminTeachersRepository.listTeachers;
  const origFindTeacherById = adminTeachersRepository.findTeacherById;
  const origCreateTeacher = adminTeachersRepository.createTeacher;
  const origUpdateTeacherStatus = adminTeachersRepository.updateTeacherStatus;
  const origIsAssigned = courseRepository.isTeacherAssigned;
  const origFindCourse = courseRepository.findById;
  const origFindAllCourses = courseRepository.findAll;
  const origCourseDash = dashboardRepository.getTeacherCourseDashboardData;
  const origFindVerifiedByToken = otpRepository.findVerifiedByToken;
  const origMarkOtpUsed = otpRepository.markUsed;

  const users = new Map<
    number,
    {
      id: number;
      full_name: string;
      email: string;
      password: string;
      role: UserRole;
      account_status: AccountStatus;
      token_version: number;
      avatar_url: string | null;
      is_email_verified: boolean;
      created_by: number | null;
      approved_by: number | null;
      approved_at: string | null;
      status_reason: string | null;
    }
  >();

  let nextId = 100;

  try {
    const adminHash = await hashPassword('Admin@12345');
    users.set(1, {
      id: 1,
      full_name: 'Super Admin',
      email: 'admin@edusphere.com',
      password: adminHash,
      role: 'admin',
      account_status: 'ACTIVE',
      token_version: 1,
      avatar_url: null,
      is_email_verified: true,
      created_by: null,
      approved_by: null,
      approved_at: null,
      status_reason: null,
    });
    users.set(20, {
      id: 20,
      full_name: 'Active Teacher',
      email: 'teacher.active@edusphere.com',
      password: adminHash,
      role: 'teacher',
      account_status: 'ACTIVE',
      token_version: 1,
      avatar_url: null,
      is_email_verified: true,
      created_by: 1,
      approved_by: 1,
      approved_at: new Date().toISOString(),
      status_reason: 'Approved',
    });

    authRepository.findByEmail = async (email) => {
      const normalized = email.toLowerCase().trim();
      for (const u of users.values()) {
        if (u.email === normalized) return u;
      }
      return null;
    };
    authRepository.findById = async (id) => users.get(id) ?? null;
    authRepository.create = async (data) => {
      const id = nextId++;
      const created = {
        id,
        full_name: data.full_name,
        email: data.email.toLowerCase().trim(),
        password: data.password,
        role: (data.role ?? 'student') as UserRole,
        account_status: (data.account_status ?? 'ACTIVE') as AccountStatus,
        token_version: 1,
        avatar_url: null,
        is_email_verified: Boolean(data.is_email_verified),
        created_by: null,
        approved_by: null,
        approved_at: null,
        status_reason: null,
      };
      users.set(id, created);
      return created;
    };
    authRepository.updateProfile = async (id, data) => {
      const u = users.get(id)!;
      if (data.full_name !== undefined) u.full_name = data.full_name;
      if (data.avatar_url !== undefined) u.avatar_url = data.avatar_url;
      return u;
    };

    courseRepository.findById = async (id) =>
      id === 7 || id === 12
        ? {
            id,
            title: id === 7 ? 'Mobile Computing' : 'Advanced Computing',
            description: null,
            course_code: id === 7 ? 'PGCP-MC' : 'PGCP-AC',
            category: 'Software Development',
            thumbnail_url: null,
            teacher_id: 20,
          }
        : null;
    courseRepository.findAll = async () => [];
    courseRepository.isTeacherAssigned = async (courseId, teacherId) =>
      courseId === 7 && teacherId === 20;
    dashboardRepository.getTeacherCourseDashboardData = async () => ({
      stats: {
        total_courses: 1,
        total_students: 5,
        total_assignments: 2,
        pending_submissions: 1,
        evaluated_submissions: 4,
        upcoming_quizzes: 1,
        total_quizzes: 2,
        total_modules: 6,
        total_materials: 2,
        attendance_rate: 90,
        attendance_records: 10,
        course_progress: 50,
      },
      attendance_stats: { total: 10, present: 9, late: 0, absent: 1, rate: 90 },
      attendance_chart: [
        { name: 'Present', value: 9 },
        { name: 'Late', value: 0 },
        { name: 'Absent', value: 1 },
      ],
      course_progress: {
        total_modules: 6,
        total_assignments: 2,
        evaluated_submissions: 4,
        total_submitted: 5,
        total_expected_submissions: 10,
        completion_percentage: 50,
      },
      enrollment_stats: [],
      submission_stats: [],
      course_performance: [],
      recent_activities: [],
      upcoming_events: [],
    });

    adminTeachersRepository.listTeachers = async () =>
      Array.from(users.values())
        .filter((u) => u.role === 'teacher')
        .map((u) => ({
          id: u.id,
          full_name: u.full_name,
          email: u.email,
          role: 'teacher' as const,
          account_status: u.account_status,
          is_email_verified: u.is_email_verified,
          created_by: u.created_by,
          created_by_name: 'Super Admin',
          approved_by: u.approved_by,
          approved_by_name: 'Super Admin',
          approved_at: u.approved_at,
          status_reason: u.status_reason,
          created_at: new Date().toISOString(),
          assigned_courses: [],
        }));
    adminTeachersRepository.findTeacherById = async (id) => {
      const list = await adminTeachersRepository.listTeachers('ALL');
      return list.find((t) => t.id === id) ?? null;
    };
    adminTeachersRepository.createTeacher = async (input) => {
      const id = nextId++;
      const created = {
        id,
        full_name: input.full_name,
        email: input.email.toLowerCase().trim(),
        password: input.hashedPassword,
        role: 'teacher' as const,
        account_status: input.account_status,
        token_version: 1,
        avatar_url: null,
        is_email_verified: input.account_status === 'ACTIVE',
        created_by: input.adminId,
        approved_by: input.account_status === 'ACTIVE' ? input.adminId : null,
        approved_at: input.account_status === 'ACTIVE' ? new Date().toISOString() : null,
        status_reason: null,
      };
      users.set(id, created);
      return (await adminTeachersRepository.findTeacherById(id))!;
    };
    adminTeachersRepository.updateTeacherStatus = async ({
      teacherId,
      status,
      actorId,
      reason,
      invalidateSessions,
    }) => {
      const u = users.get(teacherId)!;
      u.account_status = status;
      u.status_reason = reason ?? null;
      if (status === 'ACTIVE') {
        u.approved_by = actorId;
        u.approved_at = new Date().toISOString();
      }
      if (invalidateSessions) {
        u.token_version += 1;
      }
      return (await adminTeachersRepository.findTeacherById(teacherId))!;
    };

    const vToken1 = signShortLivedToken(
      { email: 'new.student@edusphere.com', purpose: 'register', otpId: 1 },
      '10m'
    );
    const vToken2 = signShortLivedToken(
      { email: 'escalate@edusphere.com', purpose: 'register', otpId: 2 },
      '10m'
    );
    otpRepository.findVerifiedByToken = async (email, purpose, token) => {
      if (purpose !== 'register') return null;
      if (email === 'new.student@edusphere.com' && token === vToken1) {
        return {
          id: 1,
          email,
          purpose,
          otp_hash: 'mock',
          expires_at: new Date(Date.now() + 60000),
          attempts: 0,
          verified_at: new Date(),
          used_at: null,
          verification_token: vToken1,
          created_at: new Date(),
        };
      }
      if (email === 'escalate@edusphere.com' && token === vToken2) {
        return {
          id: 2,
          email,
          purpose,
          otp_hash: 'mock',
          expires_at: new Date(Date.now() + 60000),
          attempts: 0,
          verified_at: new Date(),
          used_at: null,
          verification_token: vToken2,
          created_at: new Date(),
        };
      }
      return null;
    };
    otpRepository.markUsed = async () => {};

    // TEST 1: Register a new student -> role is automatically 'student' & status 'ACTIVE'
    const regRes1 = await registerRoute(
      new NextRequest('http://localhost:3000/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.0.0.1' },
        body: JSON.stringify({
          full_name: 'New Student',
          email: 'new.student@edusphere.com',
          password: 'Password@123',
          confirm_password: 'Password@123',
          verification_token: vToken1,
        }),
      })
    );
    assert.equal(regRes1.status, 201);
    const regBody1 = (await regRes1.json()) as {
      data: { user: { id: number; role: string; account_status: string } };
    };
    assert.equal(regBody1.data.user.role, 'student');
    assert.equal(regBody1.data.user.account_status, 'ACTIVE');

    // TEST 2: Send a registration request containing role='teacher' or role='admin' -> user MUST still be created as 'student'
    const regRes2 = await registerRoute(
      new NextRequest('http://localhost:3000/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.0.0.2' },
        body: JSON.stringify({
          full_name: 'Attacker Student',
          email: 'escalate@edusphere.com',
          password: 'Password@123',
          confirm_password: 'Password@123',
          role: 'teacher',
          verification_token: vToken2,
        }),
      })
    );
    assert.equal(regRes2.status, 201);
    const regBody2 = (await regRes2.json()) as { data: { user: { id: number; role: string } } };
    assert.equal(regBody2.data.user.role, 'student');
    const studentId = regBody2.data.user.id;
    const studentJwt = generateToken({
      id: studentId,
      email: 'escalate@edusphere.com',
      role: 'student',
      token_version: 1,
    });

    // TEST 3: Student trying to open /teacher/dashboard or /admin/teachers in Next.js middleware -> redirected away
    const mwTeacherRes = await middleware(
      new NextRequest('http://localhost:3000/teacher/dashboard', {
        headers: { cookie: `edusphere_token=${studentJwt}` },
      })
    );
    assert.equal(mwTeacherRes.status, 307);
    assert.ok(mwTeacherRes.headers.get('location')?.endsWith('/student/select-course'));

    const mwAdminRes = await middleware(
      new NextRequest('http://localhost:3000/admin/teachers', {
        headers: { cookie: `edusphere_token=${studentJwt}` },
      })
    );
    assert.equal(mwAdminRes.status, 307);
    assert.ok(mwAdminRes.headers.get('location')?.endsWith('/student/select-course'));

    // TEST 4: Student calling Teacher API (/api/teacher/courses) -> HTTP 403 Forbidden
    const teacherApiAsStudent = await getTeacherAssignedCourses(
      new NextRequest('http://localhost:3000/api/teacher/courses', {
        headers: { cookie: `edusphere_token=${studentJwt}` },
      })
    );
    assert.equal(teacherApiAsStudent.status, 403);

    // TEST 5: Trying to modify role or account_status through PUT /api/auth/me -> strictly rejected (400) & DB role unchanged
    assert.throws(() => updateProfileSchema.parse({ full_name: 'Hack', role: 'teacher' }));
    const roleTamperRes = await updateProfileRoute(
      new NextRequest('http://localhost:3000/api/auth/me', {
        method: 'PUT',
        headers: {
          cookie: `edusphere_token=${studentJwt}`,
          host: 'localhost:3000',
          Origin: 'http://localhost:3000',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ full_name: 'Hack', role: 'teacher' }),
      })
    );
    assert.equal(roleTamperRes.status, 400);
    assert.equal(users.get(studentId)?.role, 'student');

    // Also spoofed JWT claiming teacher while DB says student -> blocked 403 by requireTeacher!
    const spoofedTeacherJwt = generateToken({
      id: studentId,
      email: 'escalate@edusphere.com',
      role: 'teacher',
      token_version: 1,
    });
    const spoofedTeacherRes = await getTeacherAssignedCourses(
      new NextRequest('http://localhost:3000/api/teacher/courses', {
        headers: { cookie: `edusphere_token=${spoofedTeacherJwt}` },
      })
    );
    assert.equal(spoofedTeacherRes.status, 403);

    // TEST 6: Teacher trying to access Admin API (/api/admin/teachers) -> HTTP 403 Forbidden
    const activeTeacherJwt = generateToken({
      id: 20,
      email: 'teacher.active@edusphere.com',
      role: 'teacher',
      token_version: 1,
    });
    const adminApiAsTeacher = await getAdminTeachersRoute(
      new NextRequest('http://localhost:3000/api/admin/teachers', {
        headers: { cookie: `edusphere_token=${activeTeacherJwt}` },
      })
    );
    assert.equal(adminApiAsTeacher.status, 403);

    // TEST 7: Valid active Teacher trying to access an unassigned course dashboard (course 12 vs assigned 7) -> HTTP 403
    const okCourseRes = await getTeacherCourseDashboard(
      new NextRequest('http://localhost:3000/api/teacher/courses/7/dashboard', {
        headers: { cookie: `edusphere_token=${activeTeacherJwt}` },
      }),
      { params: Promise.resolve({ courseId: '7' }) }
    );
    assert.equal(okCourseRes.status, 200);

    const unassignedCourseRes = await getTeacherCourseDashboard(
      new NextRequest('http://localhost:3000/api/teacher/courses/12/dashboard', {
        headers: { cookie: `edusphere_token=${activeTeacherJwt}` },
      }),
      { params: Promise.resolve({ courseId: '12' }) }
    );
    assert.equal(unassignedCourseRes.status, 403);

    // TEST 8 & TEST 9: Admin creates a Teacher, approves if pending, and suspends teacher (revoking existing JWT immediately)
    const adminJwt = generateToken({
      id: 1,
      email: 'admin@edusphere.com',
      role: 'admin',
      token_version: 1,
    });

    const createTeacherRes = await postAdminTeachersRoute(
      new NextRequest('http://localhost:3000/api/admin/teachers', {
        method: 'POST',
        headers: {
          cookie: `edusphere_token=${adminJwt}`,
          host: 'localhost:3000',
          Origin: 'http://localhost:3000',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          full_name: 'Prof. Invited',
          email: 'invited.prof@edusphere.com',
          mode: 'invite',
          course_ids: [7],
        }),
      })
    );
    assert.equal(createTeacherRes.status, 201);
    const createdTeacherBody = (await createTeacherRes.json()) as {
      data: { teacher: { id: number; role: string; account_status: string } };
    };
    assert.equal(createdTeacherBody.data.teacher.role, 'teacher');
    assert.equal(createdTeacherBody.data.teacher.account_status, 'PENDING');
    const createdTeacherId = createdTeacherBody.data.teacher.id;

    // Pending teacher JWT cannot access Teacher API or /api/auth/me
    const pendingTeacherJwt = generateToken({
      id: createdTeacherId,
      email: 'invited.prof@edusphere.com',
      role: 'teacher',
      token_version: 1,
    });
    const pendingMeRes = await getProfileRoute(
      new NextRequest('http://localhost:3000/api/auth/me', {
        headers: { cookie: `edusphere_token=${pendingTeacherJwt}` },
      })
    );
    assert.equal(pendingMeRes.status, 403);

    // Admin approves teacher -> ACTIVE -> Teacher API works
    const approveRes = await approveAdminTeacherRoute(
      new NextRequest(`http://localhost:3000/api/admin/teachers/${createdTeacherId}/approve`, {
        method: 'POST',
        headers: {
          cookie: `edusphere_token=${adminJwt}`,
          host: 'localhost:3000',
          Origin: 'http://localhost:3000',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ reason: 'Verified faculty' }),
      }),
      { params: Promise.resolve({ teacherId: String(createdTeacherId) }) }
    );
    assert.equal(approveRes.status, 200);
    const activeInvitedMeRes = await getProfileRoute(
      new NextRequest('http://localhost:3000/api/auth/me', {
        headers: { cookie: `edusphere_token=${pendingTeacherJwt}` },
      })
    );
    assert.equal(activeInvitedMeRes.status, 200);

    // Admin suspends teacher 20 -> activeTeacherJwt is immediately revoked (403 SUSPENDED / session invalidated)
    const suspendRes = await suspendAdminTeacherRoute(
      new NextRequest('http://localhost:3000/api/admin/teachers/20/suspend', {
        method: 'POST',
        headers: {
          cookie: `edusphere_token=${adminJwt}`,
          host: 'localhost:3000',
          Origin: 'http://localhost:3000',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ reason: 'Policy violation' }),
      }),
      { params: Promise.resolve({ teacherId: '20' }) }
    );
    assert.equal(suspendRes.status, 200);

    const revokedTeacherRes = await getTeacherAssignedCourses(
      new NextRequest('http://localhost:3000/api/teacher/courses', {
        headers: { cookie: `edusphere_token=${activeTeacherJwt}` },
      })
    );
    assert.equal(revokedTeacherRes.status, 403);
  } finally {
    authRepository.findByEmail = origFindByEmail;
    authRepository.findById = origFindById;
    authRepository.create = origCreateUser;
    authRepository.updateProfile = origUpdateProfile;
    adminTeachersRepository.listTeachers = origListTeachers;
    adminTeachersRepository.findTeacherById = origFindTeacherById;
    adminTeachersRepository.createTeacher = origCreateTeacher;
    adminTeachersRepository.updateTeacherStatus = origUpdateTeacherStatus;
    courseRepository.isTeacherAssigned = origIsAssigned;
    courseRepository.findById = origFindCourse;
    courseRepository.findAll = origFindAllCourses;
    dashboardRepository.getTeacherCourseDashboardData = origCourseDash;
    otpRepository.findVerifiedByToken = origFindVerifiedByToken;
    otpRepository.markUsed = origMarkOtpUsed;
  }
});
