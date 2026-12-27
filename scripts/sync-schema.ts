import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';
import { ensureAuthRbacSchema } from '../src/features/auth/rbac.schema';
import { ensureCourseStandardsSchema } from '../src/features/courses/course.schema';
import { ensureAssignmentSchema } from '../src/features/assignments/assignment.schema';
import { ensureChatSchema } from '../src/features/chat/chat.schema';
import { ensureQuestionBankSchema } from '../src/features/question-bank/question-bank.schema';
import { ensureStudentManagementSchema } from '../src/features/students/student-management.schema';
import { pool as runtimePool } from '../src/lib/db/pool';

async function main() {
  process.env.ENABLE_RUNTIME_SCHEMA_SYNC = 'true';

  const conn = process.env.DIRECT_URL?.trim() || process.env.DATABASE_URL?.trim();
  if (!conn) {
    throw new Error('Missing DIRECT_URL or DATABASE_URL for schema synchronization.');
  }

  const migrationPool = new Pool({
    connectionString: conn,
    ssl: conn.includes('localhost') ? undefined : { rejectUnauthorized: false },
    max: 1,
  });

  try {
    await ensureAuthRbacSchema();
    await ensureCourseStandardsSchema();
    await ensureAssignmentSchema();
    await ensureChatSchema();
    await ensureQuestionBankSchema();
    await ensureStudentManagementSchema();

    const idxSqlPath = path.join(
      process.cwd(),
      'database',
      'migrations',
      '009_performance_composite_indexes.sql'
    );
    const idxSql = fs.readFileSync(idxSqlPath, 'utf8');
    await migrationPool.query(idxSql);

    console.log('Schema sync and migration 009_performance_composite_indexes.sql applied cleanly.');
  } finally {
    await migrationPool.end();
    await runtimePool.end();
  }
}

main().catch((err) => {
  console.error('Schema sync failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
