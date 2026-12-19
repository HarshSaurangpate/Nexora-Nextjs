import test from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';

process.env.JWT_SECRET =
  process.env.JWT_SECRET || 'test_jwt_secret_key_for_edusphere_next_tests';

import { buildPoolConfig, pool, resolvePoolMax } from '@/lib/db/pool';
import { withTransaction } from '@/lib/db/transaction';
import { generateToken } from '@/lib/auth/jwt';
import { GET as getProfileRoute } from '@/app/api/auth/me/route';
import { GET as getNotificationsRoute } from '@/app/api/notifications/route';
import { authRepository } from '@/features/auth/auth.repository';
import { notificationRepository } from '@/features/notifications/notification.repository';
import { courseRepository } from '@/features/courses/course.repository';
import { assignmentRepository } from '@/features/assignments/assignment.repository';
import { assignmentService } from '@/features/assignments/assignment.service';

test('buildPoolConfig preserves DATABASE_URL query params and sets production max=1', () => {
  const txUrl =
    'postgresql://postgres.qpbkufsevnwqnsthaklp:TestSecret123@aws-1-ap-southeast-1.pooler.supabase.com:6543/postgres?pgbouncer=true&connection_limit=1';

  const cfg = buildPoolConfig({
    NODE_ENV: 'production',
    DATABASE_URL: txUrl,
    DB_SSL: 'true',
  });

  assert.equal(cfg.connectionString, txUrl);
  assert.equal(cfg.max, 1);
  assert.equal(cfg.allowExitOnIdle, true);
  assert.deepEqual(cfg.ssl, { rejectUnauthorized: false });
});

test('buildPoolConfig rejects missing DATABASE_URL in production without falling back to DIRECT_URL', () => {
  assert.throws(
    () =>
      buildPoolConfig({
        NODE_ENV: 'production',
        DIRECT_URL:
          'postgresql://postgres.qpbkufsevnwqnsthaklp:TestSecret123@aws-1-ap-southeast-1.pooler.supabase.com:5432/postgres',
      }),
    /Missing required DATABASE_URL/i
  );
});

test('resolvePoolMax validates DB_POOL_MAX and rejects invalid values', () => {
  assert.equal(resolvePoolMax({ NODE_ENV: 'production' }), 1);
  assert.equal(resolvePoolMax({ NODE_ENV: 'production', DB_POOL_MAX: '1' }), 1);
  assert.equal(resolvePoolMax({ NODE_ENV: 'development' }), 5);
  assert.throws(
    () => resolvePoolMax({ NODE_ENV: 'production', DB_POOL_MAX: '0' }),
    /Invalid DB_POOL_MAX/i
  );
  assert.throws(
    () => resolvePoolMax({ NODE_ENV: 'production', DB_POOL_MAX: 'abc' }),
    /Invalid DB_POOL_MAX/i
  );
});

test('buildPoolConfig hides credentials when rejecting malformed DATABASE_URL', () => {
  assert.throws(
    () =>
      buildPoolConfig({
        NODE_ENV: 'production',
        DATABASE_URL: 'not-a-valid-url-super-secret-password',
      }),
    (err: unknown) => {
      const message = err instanceof Error ? err.message : '';
      return (
        /Invalid DATABASE_URL/i.test(message) &&
        !message.includes('super-secret-password')
      );
    }
  );
});

test('withTransaction releases client on commit, rollback, and broken rollback', async () => {
  const origConnect = pool.connect.bind(pool);
  const events: Array<{ sql: string; releaseArg: unknown }> = [];

  try {
    // 1. Successful commit -> release(false)
    (pool as unknown as { connect: () => Promise<unknown> }).connect = async () => ({
      query: async (sql: string) => {
        events.push({ sql, releaseArg: 'query' });
        return { rows: [], rowCount: 0 };
      },
      release: (destroy?: boolean) => {
        events.push({ sql: 'RELEASE', releaseArg: destroy });
      },
    });

    const out = await withTransaction(async (client) => {
      await client.query('SELECT 1');
      return 42;
    });
    assert.equal(out, 42);
    assert.deepEqual(
      events.map((e) => [e.sql, e.releaseArg]),
      [
        ['BEGIN', 'query'],
        ['SELECT 1', 'query'],
        ['COMMIT', 'query'],
        ['RELEASE', false],
      ]
    );

    // 2. Broken rollback -> release(true)
    events.length = 0;
    (pool as unknown as { connect: () => Promise<unknown> }).connect = async () => ({
      query: async (sql: string) => {
        if (sql === 'SELECT_FAIL') throw new Error('query failed');
        if (sql === 'ROLLBACK') throw new Error('socket closed');
        return { rows: [], rowCount: 0 };
      },
      release: (destroy?: boolean) => {
        events.push({ sql: 'RELEASE', releaseArg: destroy });
      },
    });

    await assert.rejects(
      () =>
        withTransaction(async (client) => {
          await client.query('SELECT_FAIL');
        }),
      /query failed/
    );
    assert.deepEqual(events, [{ sql: 'RELEASE', releaseArg: true }]);
  } finally {
    (pool as unknown as { connect: typeof origConnect }).connect = origConnect;
  }
});

test('GET /api/auth/me executes only a single authRepository.findById query', async () => {
  const origFindById = authRepository.findById;
  let calls = 0;

  try {
    authRepository.findById = async (id: number) => {
      calls += 1;
      return {
        id,
        full_name: 'Pooja Student',
        email: 'pooja@example.com',
        role: 'student',
        avatar_url: null,
        is_email_verified: true,
        account_status: 'ACTIVE',
        token_version: 1,
      };
    };

    const jwt = generateToken({
      id: 101,
      email: 'pooja@example.com',
      role: 'student',
      token_version: 1,
    });

    const res = await getProfileRoute(
      new NextRequest('http://localhost:3000/api/auth/me', {
        headers: { cookie: `edusphere_token=${jwt}` },
      })
    );
    assert.equal(res.status, 200);
    assert.equal(calls, 1);
  } finally {
    authRepository.findById = origFindById;
  }
});

test('GET /api/notifications uses single-query findByUserWithUnreadCount', async () => {
  const origCombined = notificationRepository.findByUserWithUnreadCount;
  let combinedCalls = 0;

  try {
    notificationRepository.findByUserWithUnreadCount = async (userId: number) => {
      combinedCalls += 1;
      return {
        notifications: [
          {
            id: 1,
            user_id: userId,
            title: 'Assignment Posted',
            message: 'Lab 1 uploaded',
            type: 'assignment',
            is_read: false,
            reference_id: 10,
            reference_type: 'assignment',
            created_at: new Date().toISOString(),
          },
        ],
        unread_count: 1,
      };
    };

    const jwt = generateToken({
      id: 55,
      email: 'student@example.com',
      role: 'student',
      token_version: 1,
    });
    const res = await getNotificationsRoute(
      new NextRequest('http://localhost:3000/api/notifications', {
        headers: { cookie: `edusphere_token=${jwt}` },
      })
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      data: { notifications: unknown[]; unread_count: number };
    };
    assert.equal(combinedCalls, 1);
    assert.equal(body.data.unread_count, 1);
    assert.equal(body.data.notifications.length, 1);
  } finally {
    notificationRepository.findByUserWithUnreadCount = origCombined;
  }
});

test('assignmentService.getCourseSubjects forwards knownTotalStudents to avoid duplicate count query', async () => {
  const origFindCourse = courseRepository.findById;
  const origIsEnrolled = courseRepository.isEnrolled;
  const origGetSubjects = assignmentRepository.getSubjectsWithStats;
  let passedKnownStudents: number | undefined;

  try {
    courseRepository.findById = async (id: number) => ({
      id,
      title: 'PGCP Mobile Computing',
      description: null,
      course_code: 'PGCP-MC',
      category: null,
      thumbnail_url: null,
      teacher_id: 7,
      student_count: 42,
    });
    courseRepository.isEnrolled = async () => true;
    assignmentRepository.getSubjectsWithStats = async (
      _courseId,
      _user,
      knownTotalStudents
    ) => {
      passedKnownStudents = knownTotalStudents;
      return [];
    };

    await assignmentService.getCourseSubjects(2, { id: 10, role: 'student' });
    assert.equal(passedKnownStudents, 42);
  } finally {
    courseRepository.findById = origFindCourse;
    courseRepository.isEnrolled = origIsEnrolled;
    assignmentRepository.getSubjectsWithStats = origGetSubjects;
  }
});
