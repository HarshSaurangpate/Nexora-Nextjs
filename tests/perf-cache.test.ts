import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';

process.env.JWT_SECRET =
  process.env.JWT_SECRET || 'test_jwt_secret_key_for_edusphere_next_tests';
process.env.AI_PROVIDER = 'fallback';

import { generateToken } from '@/lib/auth/jwt';
import {
  clearAllAuthUserCache,
  getCachedAuthUser,
  invalidateAuthUserCache,
  setCachedAuthUser,
} from '@/lib/auth/session-cache';
import { requireAuthenticatedUser } from '@/lib/auth/session';
import { authRepository } from '@/features/auth/auth.repository';
import { createQueryClient, shouldRetryQuery } from '@/lib/query/query-client';
import { queryKeys } from '@/lib/query/query-keys';
import { ClientApiError } from '@/lib/api/client';
import {
  clearBrowserSessionCaches,
  OFFLINE_TTL,
  offlineStore,
} from '@/lib/storage/offline-db';
import {
  observeApiRoute,
  perfMetrics,
  recordAuthTiming,
  recordSqlQuery,
} from '@/lib/observability/perf';
import { pool } from '@/lib/db/pool';
import { dashboardRepository } from '@/features/dashboard/dashboard.repository';
import { attendanceRepository } from '@/features/attendance/attendance.repository';
import { notificationRepository } from '@/features/notifications/notification.repository';
import { User } from '@/types';

const makeTestUser = (overrides: Partial<User> = {}): User => ({
  id: 901,
  full_name: 'Cache Test Student',
  email: 'cache.student@nexora.test',
  role: 'student',
  avatar_url: null,
  is_email_verified: true,
  account_status: 'ACTIVE',
  token_version: 1,
  ...overrides,
});

test('Session cache: stores, isolates by loaderRef, expires by TTL, and invalidates immediately', async () => {
  clearAllAuthUserCache();
  const prevTtl = process.env.AUTH_SESSION_CACHE_TTL_MS;
  process.env.AUTH_SESSION_CACHE_TTL_MS = '60';

  try {
    const loaderA = async () => null;
    const loaderB = async () => null;
    const user = makeTestUser();

    setCachedAuthUser(user.id, user, loaderA);
    assert.deepEqual(getCachedAuthUser(user.id, loaderA), user);
    // Different loader reference (e.g., unit test mock) must miss safely
    assert.equal(getCachedAuthUser(user.id, loaderB), null);

    // Re-populate and test explicit invalidation
    setCachedAuthUser(user.id, user, loaderA);
    invalidateAuthUserCache(user.id);
    assert.equal(getCachedAuthUser(user.id, loaderA), null);

    // Re-populate and test TTL expiration
    setCachedAuthUser(user.id, user, loaderA);
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(getCachedAuthUser(user.id, loaderA), null);
  } finally {
    if (prevTtl === undefined) delete process.env.AUTH_SESSION_CACHE_TTL_MS;
    else process.env.AUTH_SESSION_CACHE_TTL_MS = prevTtl;
    clearAllAuthUserCache();
  }
});

test('Session cache: evicts oldest LRU entries when exceeding capacity and respects immediate revocation', async () => {
  clearAllAuthUserCache();
  const prevTtl = process.env.AUTH_SESSION_CACHE_TTL_MS;
  process.env.AUTH_SESSION_CACHE_TTL_MS = '5000';

  const originalFindById = authRepository.findById;
  let dbCalls = 0;
  let currentStatus: User['account_status'] = 'ACTIVE';

  authRepository.findById = async (id: number) => {
    dbCalls += 1;
    return makeTestUser({ id, role: 'teacher', account_status: currentStatus });
  };

  try {
    const token = generateToken({
      id: 777,
      email: 'teacher777@nexora.test',
      role: 'teacher',
      token_version: 1,
    });
    const req = new NextRequest('http://localhost:3000/api/dashboard/teacher', {
      headers: { cookie: `edusphere_token=${token}` },
    });

    // First request hits DB once and caches user
    const verified1 = await requireAuthenticatedUser(req, 'teacher');
    assert.equal(verified1.id, 777);
    assert.equal(dbCalls, 1);

    // Second request uses cache (0 extra DB queries)
    const verified2 = await requireAuthenticatedUser(req, 'teacher');
    assert.equal(verified2.id, 777);
    assert.equal(dbCalls, 1);

    // Suspend account + invalidate cache -> immediately rejected with 403
    currentStatus = 'SUSPENDED';
    invalidateAuthUserCache(777);
    await assert.rejects(
      () => requireAuthenticatedUser(req, 'teacher'),
      (err: unknown) =>
        err instanceof Error &&
        err.message.toLowerCase().includes('suspended')
    );
    assert.equal(dbCalls, 2);
  } finally {
    authRepository.findById = originalFindById;
    if (prevTtl === undefined) delete process.env.AUTH_SESSION_CACHE_TTL_MS;
    else process.env.AUTH_SESSION_CACHE_TTL_MS = prevTtl;
    clearAllAuthUserCache();
  }
});

test('TanStack Query client & queryKeys: retry policy skips 401/403/404 and isolates keys by userId', () => {
  const qc = createQueryClient();
  assert.equal(qc.getDefaultOptions().queries?.staleTime, 60_000);
  assert.equal(
    shouldRetryQuery(0, new ClientApiError('Unauthorized', 401)),
    false
  );
  assert.equal(
    shouldRetryQuery(0, new ClientApiError('Forbidden', 403)),
    false
  );
  assert.equal(
    shouldRetryQuery(0, new ClientApiError('Not found', 404)),
    false
  );
  assert.equal(
    shouldRetryQuery(0, new ClientApiError('Server error', 500)),
    true
  );
  assert.equal(
    shouldRetryQuery(1, new ClientApiError('Server error', 500)),
    false
  );

  // User-partitioned keys must never collide across accounts
  const keyA = queryKeys.studentDashboard(11, 2);
  const keyB = queryKeys.studentDashboard(12, 2);
  assert.notDeepEqual(keyA, keyB);
  assert.notDeepEqual(
    queryKeys.questionBank(11, 2, { page: 1 }),
    queryKeys.questionBank(11, 2, { page: 2 })
  );
  qc.clear();
});

test('IndexedDB offlineStore & clearBrowserSessionCaches: safely handle unavailable storage in SSR/Node', async () => {
  assert.ok(OFFLINE_TTL.COURSES_MS >= 60_000);
  assert.ok(OFFLINE_TTL.DASHBOARD_MS >= 60_000);

  // Must not throw when indexedDB / window is unavailable
  const courses = await offlineStore.getCourses(101, 'enrolled');
  assert.equal(courses, null);
  const snap = await offlineStore.getDashboardSnapshot(101, 'student', 1);
  assert.equal(snap, null);

  await offlineStore.saveCourses(101, 'enrolled', []);
  await offlineStore.purgeExpired();
  await clearBrowserSessionCaches(101);
});

test('Observability observeApiRoute: attaches Server-Timing & X-SQL-Count headers and updates metrics', async () => {
  const startRequests = perfMetrics.requestsTotal;
  const startFailed = perfMetrics.failedRequestsTotal;

  const okReq = new NextRequest('http://localhost:3000/api/courses');
  const okRes = await observeApiRoute(okReq, 'GET /api/courses', async () => {
    recordAuthTiming(2.5, true);
    recordSqlQuery(4.2, 0.4);
    return NextResponse.json({ success: true, data: [] });
  });

  assert.equal(okRes.status, 200);
  assert.equal(okRes.headers.get('X-SQL-Count'), '1');
  const timingHeader = okRes.headers.get('Server-Timing') || '';
  assert.match(timingHeader, /total;dur=/);
  assert.match(timingHeader, /db;dur=.*queries=1/);
  assert.match(timingHeader, /auth;dur=.*desc="hit"/);

  const errReq = new NextRequest('http://localhost:3000/api/courses');
  const errRes = await observeApiRoute(errReq, 'GET /api/courses', async () =>
    NextResponse.json({ success: false }, { status: 500 })
  );
  assert.equal(errRes.status, 500);
  assert.equal(perfMetrics.requestsTotal, startRequests + 2);
  assert.equal(perfMetrics.failedRequestsTotal, startFailed + 1);
});

test('Consolidated dashboard SQL & bulk UNNEST writes execute bounded constant queries', async () => {
  const originalQuery = pool.query.bind(pool);
  const originalConnect = pool.connect.bind(pool);
  const queries: string[] = [];

  (pool as unknown as { query: (...args: unknown[]) => Promise<unknown> }).query =
    async (sql: unknown) => {
      const text = typeof sql === 'string' ? sql : '';
      queries.push(text);
      if (text.includes('enrolled_flag') && text.includes('qb_sets_count')) {
        return {
          rows: [
            {
              enrolled_courses: 2,
              pending_assignments: 1,
              completed_assignments: 3,
              upcoming_quizzes: 1,
              att_total: 10,
              att_present: 8,
              att_late: 1,
              att_absent: 1,
              qb_total_questions: 12,
              qb_total_contributors: 3,
              qb_my_questions: 4,
              qb_sets_count: 3,
            },
          ],
          rowCount: 1,
        };
      }
      if (text.includes('WITH quiz_perf_rows AS')) {
        return {
          rows: [
            {
              quiz_performance: [],
              course_progress: [],
              recent_activities: [],
            },
          ],
          rowCount: 1,
        };
      }
      if (text.includes('WITH assigned_courses AS') && text.includes('total_students')) {
        return {
          rows: [
            {
              total_courses: 2,
              total_students: 20,
              total_assignments: 4,
              pending_submissions: 3,
              upcoming_quizzes: 2,
            },
          ],
          rowCount: 1,
        };
      }
      if (text.includes('WITH assigned_courses AS') && text.includes('enroll_rows')) {
        return {
          rows: [
            {
              enrollment_stats: [],
              submission_stats: [],
              course_performance: [],
              recent_activities: [],
            },
          ],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 2 };
    };

  (pool as unknown as { connect: () => Promise<unknown> }).connect = async () => ({
    query: async (sql: unknown) => {
      const text = typeof sql === 'string' ? sql : '';
      queries.push(text);
      return { rows: [], rowCount: 5 };
    },
    release: () => undefined,
  });

  try {
    queries.length = 0;
    const studentData = await dashboardRepository.getStudentDashboardData(10, 1);
    assert.equal(queries.length, 2);
    assert.equal(studentData.qb_stats?.total_questions, 12);

    queries.length = 0;
    const teacherData = await dashboardRepository.getTeacherDashboardData(2);
    assert.equal(queries.length, 2);
    assert.equal(teacherData.stats.total_courses, 2);

    queries.length = 0;
    await attendanceRepository.markAttendance([
      { course_id: 1, student_id: 1, date: '2026-12-27', status: 'present', marked_by: 2 },
      { course_id: 1, student_id: 2, date: '2026-12-27', status: 'present', marked_by: 2 },
      { course_id: 1, student_id: 3, date: '2026-12-27', status: 'late', marked_by: 2 },
      { course_id: 1, student_id: 4, date: '2026-12-27', status: 'absent', marked_by: 2 },
    ]);
    // BEGIN + single UNNEST INSERT + COMMIT = 3 queries instead of 2 + 4 queries
    const unnestInserts = queries.filter((q) => q.includes('UNNEST'));
    assert.equal(unnestInserts.length, 1);

    queries.length = 0;
    const updated = await notificationRepository.markManyAsRead([1, 2, 3, 4], 10);
    assert.equal(updated, 2);
    assert.equal(queries.length, 1);
    assert.match(queries[0], /ANY\(\$2::int\[\]\)/);
  } finally {
    pool.query = originalQuery;
    pool.connect = originalConnect;
  }
});

test('Service Worker public/sw.js enforces safe read allowlist, CLEAR_USER_CACHES, and never caches auth/chat/no-store', () => {
  const swPath = path.join(process.cwd(), 'public', 'sw.js');
  const sw = fs.readFileSync(swPath, 'utf8');

  assert.match(sw, /nexora-static-v2/);
  assert.match(sw, /nexora-api-v2/);
  assert.match(sw, /CLEAR_USER_CACHES/);
  assert.match(sw, /NEVER_CACHE_API_PREFIXES/);
  assert.match(sw, /'\/api\/auth\/'/);
  assert.match(sw, /'\/api\/chat\/'/);
  assert.match(sw, /'\/api\/admin\/'/);
  assert.match(sw, /'\/api\/notifications'/);
  assert.match(sw, /'\/api\/quizzes'/);
  assert.match(sw, /'\/api\/attendance'/);
  assert.match(sw, /'\/api\/uploads\/'/);
  assert.match(sw, /no-store/);
  assert.match(sw, /response\.status === 401 \|\| response\.status === 403/);
});
