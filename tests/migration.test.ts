import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { NextRequest } from 'next/server';

process.env.JWT_SECRET = 'test_jwt_secret_key_for_edusphere_next_tests';
process.env.AI_PROVIDER = 'fallback';

import { generateToken, verifyToken, verifyTokenEdge } from '@/lib/auth/jwt';
import {
  comparePassword,
  hashPassword,
  validatePasswordStrength,
} from '@/lib/auth/password';
import { authenticateRequest, requireRole } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { registerSchema } from '@/lib/validations/auth';
import { pool } from '@/lib/db/pool';
import { courseRepository } from '@/features/courses/course.repository';
import { courseService } from '@/features/courses/course.service';
import { assignmentRepository } from '@/features/assignments/assignment.repository';
import { assignmentService } from '@/features/assignments/assignment.service';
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
import { GET as getCourses, POST as postCourses } from '@/app/api/courses/route';
import { GET as getTeacherDashboard } from '@/app/api/dashboard/teacher/route';
import { GET as getStudentDashboard } from '@/app/api/dashboard/student/route';
import { POST as uploadQbTxt } from '@/app/api/question-bank/upload/route';
import { GET as getQbCourse } from '@/app/api/question-bank/[courseId]/route';
import { POST as startQbQuiz } from '@/app/api/question-bank/quizzes/start/route';
import { POST as checkPracticeAns } from '@/app/api/question-bank/quizzes/[attemptId]/check-answer/route';
import { POST as submitQbQuiz } from '@/app/api/question-bank/quizzes/[attemptId]/submit/route';
import { GET as getQbResult } from '@/app/api/question-bank/quizzes/[attemptId]/result/route';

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
      title: 'DB Systems',
      description: null,
      course_code: 'CS201',
      category: null,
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
  const origGetConn = pool.getConnection;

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
    pool.getConnection = (async () => ({
      beginTransaction: async () => {},
      query: async (sql: string, params: unknown) => {
        queries.push({ sql, params });
        return [{}];
      },
      commit: async () => {
        committed = true;
      },
      rollback: async () => {},
      release: () => {},
    })) as unknown as typeof pool.getConnection;

    const result = await quizService.submitQuiz(7, 3, [
      { question_id: 101, selected_answer: 'B' },
      { question_id: 102, selected_answer: 'C' },
    ]);

    assert.equal(committed, true);
    assert.equal(result.total_marks, 5);
    assert.equal(result.passed, true);
    assert.equal(queries.length, 3);
  } finally {
    quizRepository.findById = origFindQuiz;
    quizRepository.getAttempt = origGetAttempt;
    quizRepository.getQuizQuestions = origGetQuizQuestions;
    pool.getConnection = origGetConn;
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
      role: 'student' | 'teacher';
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
        role: data.role,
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

  assert.equal(manifest.name, 'EduSphere');
  assert.equal(manifest.short_name, 'EduSphere');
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
