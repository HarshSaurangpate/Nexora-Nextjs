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
import { GET as getHealth } from '@/app/api/health/route';
import { GET as getCourses, POST as postCourses } from '@/app/api/courses/route';
import { GET as getTeacherDashboard } from '@/app/api/dashboard/teacher/route';
import { GET as getStudentDashboard } from '@/app/api/dashboard/student/route';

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
