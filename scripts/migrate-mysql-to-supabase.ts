import fs from 'node:fs/promises';
import path from 'node:path';
import mysql, { RowDataPacket } from 'mysql2/promise';
import { Pool } from 'pg';
import {
  getSupabaseAdminClient,
  getUploadBucketName,
  isSupabaseStorageConfigured,
} from '../src/lib/db/supabase';
import { UPLOAD_CONTENT_TYPES } from '../src/lib/security/upload';

/**
 * One-time migration utility:
 * Copies all tables from local MySQL (`DB_*`) into Supabase PostgreSQL (`DIRECT_URL` or `DATABASE_URL`)
 * and uploads local `./uploads/*` files into Supabase Storage (`SUPABASE_STORAGE_BUCKET`).
 *
 * Usage:
 *   npx tsx --env-file=.env scripts/migrate-mysql-to-supabase.ts
 */

const TABLES_IN_ORDER: Array<{
  table: string;
  booleanColumns?: string[];
  jsonColumns?: string[];
  hasIdentityId?: boolean;
}> = [
  { table: 'users', booleanColumns: ['is_email_verified'], hasIdentityId: true },
  { table: 'courses', hasIdentityId: true },
  { table: 'course_modules', hasIdentityId: true },
  { table: 'course_enrollments', hasIdentityId: true },
  { table: 'course_teachers', hasIdentityId: true },
  {
    table: 'assignments',
    booleanColumns: ['allow_late_submission', 'allow_resubmission'],
    jsonColumns: ['allowed_file_types'],
    hasIdentityId: true,
  },
  {
    table: 'assignment_submissions',
    booleanColumns: ['is_late', 'allow_resubmit'],
    hasIdentityId: true,
  },
  { table: 'assignment_attachments', hasIdentityId: true },
  {
    table: 'assignment_submission_versions',
    booleanColumns: ['is_late'],
    hasIdentityId: true,
  },
  { table: 'assignment_evaluation_history', hasIdentityId: true },
  {
    table: 'quizzes',
    booleanColumns: ['is_published', 'show_results'],
    hasIdentityId: true,
  },
  { table: 'questions', hasIdentityId: true },
  { table: 'quiz_questions', hasIdentityId: true },
  {
    table: 'quiz_attempts',
    booleanColumns: ['is_completed'],
    hasIdentityId: true,
  },
  {
    table: 'quiz_answers',
    booleanColumns: ['is_correct'],
    hasIdentityId: true,
  },
  { table: 'attendance', hasIdentityId: true },
  { table: 'study_materials', hasIdentityId: true },
  { table: 'ai_conversations', hasIdentityId: true },
  { table: 'ai_messages', hasIdentityId: true },
  { table: 'notifications', booleanColumns: ['is_read'], hasIdentityId: true },
  { table: 'email_otps', hasIdentityId: true },
  { table: 'question_sets', hasIdentityId: true },
  { table: 'question_bank_questions', hasIdentityId: true },
  { table: 'qb_quiz_attempts', hasIdentityId: true },
  {
    table: 'qb_quiz_attempt_answers',
    booleanColumns: ['is_correct'],
    hasIdentityId: true,
  },
  { table: 'chat_rooms', hasIdentityId: true },
  {
    table: 'chat_messages',
    booleanColumns: [
      'is_edited',
      'is_deleted',
      'is_pinned',
      'is_accepted_solution',
      'is_verified_solution',
    ],
    hasIdentityId: true,
  },
  { table: 'chat_message_reactions', hasIdentityId: true },
  { table: 'chat_message_reports', hasIdentityId: true },
  {
    table: 'chat_blocked_users',
    booleanColumns: ['is_active'],
    hasIdentityId: true,
  },
  { table: 'chat_message_reads', hasIdentityId: true },
  { table: 'chat_moderation_logs', hasIdentityId: true },
  { table: 'teacher_approval_logs', hasIdentityId: true },
];

async function listFilesRecursive(dir: string): Promise<string[]> {
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    const files: string[] = [];
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        files.push(...(await listFilesRecursive(fullPath)));
      } else if (entry.isFile() && entry.name !== '.gitkeep') {
        files.push(fullPath);
      }
    }
    return files;
  } catch {
    return [];
  }
}

async function main() {
  const pgUrl = process.env.DIRECT_URL?.trim() || process.env.DATABASE_URL?.trim();
  if (!pgUrl || pgUrl.includes('<project-ref>')) {
    console.error(
      'Missing valid Supabase PostgreSQL connection string (DIRECT_URL or DATABASE_URL) in .env.'
    );
    process.exit(1);
  }

  const mysqlConn = await mysql.createConnection({
    host: process.env.MYSQL_HOST || 'localhost',
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER || 'root',
    password: process.env.MYSQL_PASSWORD || '',
    database: process.env.MYSQL_DATABASE || 'edusphere',
  });

  let cleanPgUrl = pgUrl;
  try {
    const parsed = new URL(pgUrl);
    parsed.searchParams.delete('pgbouncer');
    cleanPgUrl = parsed.toString();
  } catch {
    // keep raw string
  }

  const pgPool = new Pool({
    connectionString: cleanPgUrl,
    ssl: cleanPgUrl.includes('localhost') ? undefined : { rejectUnauthorized: false },
  });

  try {
    // Ensure base Supabase schema exists before transferring rows
    const schemaPath = path.join(
      process.cwd(),
      'database',
      'supabase',
      'schema.sql'
    );
    const schemaSql = await fs.readFile(schemaPath, 'utf8');
    await pgPool.query(schemaSql);
    console.log('Verified Supabase PostgreSQL schema.');

    for (const cfg of TABLES_IN_ORDER) {
      const [existsRows] = await mysqlConn.query<RowDataPacket[]>(
        'SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?',
        [cfg.table]
      );
      if (Number(existsRows[0]?.cnt ?? 0) === 0) {
        console.log(`Skipping ${cfg.table} (not found in source MySQL).`);
        continue;
      }

      const [rows] = await mysqlConn.query<RowDataPacket[]>(
        `SELECT * FROM ${cfg.table}`
      );
      if (rows.length === 0) {
        console.log(`${cfg.table}: 0 rows`);
        continue;
      }

      const cols = Object.keys(rows[0]);
      const boolSet = new Set(cfg.booleanColumns ?? []);
      const jsonSet = new Set(cfg.jsonColumns ?? []);

      const colSql = cols.map((c) => `"${c}"`).join(', ');
      const placeholders = cols
        .map((c, idx) => (jsonSet.has(c) ? `$${idx + 1}::jsonb` : `$${idx + 1}`))
        .join(', ');

      const insertSql = `INSERT INTO "${cfg.table}" (${colSql}) VALUES (${placeholders}) ON CONFLICT DO NOTHING`;

      let inserted = 0;
      for (const row of rows) {
        const vals = cols.map((c) => {
          const val = row[c];
          if (val === null || val === undefined) return null;
          if (boolSet.has(c)) return Boolean(val);
          if (jsonSet.has(c)) {
            return typeof val === 'string' ? val : JSON.stringify(val);
          }
          return val;
        });
        const res = await pgPool.query(insertSql, vals);
        inserted += res.rowCount ?? 0;
      }

      if (cfg.hasIdentityId) {
        await pgPool.query(
          `SELECT setval(pg_get_serial_sequence('${cfg.table}', 'id'), COALESCE((SELECT MAX(id) FROM "${cfg.table}"), 1))`
        );
      }

      console.log(
        `${cfg.table}: migrated ${inserted}/${rows.length} row(s).`
      );
    }

    if (isSupabaseStorageConfigured()) {
      const supabase = getSupabaseAdminClient();
      const bucket = getUploadBucketName();
      const { data: existingBucket } = await supabase.storage.getBucket(bucket);
      if (!existingBucket) {
        await supabase.storage.createBucket(bucket, { public: false });
      }

      const uploadRoot = path.resolve(
        process.cwd(),
        process.env.UPLOAD_DIR || 'uploads'
      );
      const localFiles = await listFilesRecursive(uploadRoot);
      let uploadedCount = 0;

      for (const absPath of localFiles) {
        const relKey = path.relative(uploadRoot, absPath).split(path.sep).join('/');
        const ext = path.extname(absPath).toLowerCase();
        const contentType =
          UPLOAD_CONTENT_TYPES[ext] || 'application/octet-stream';
        const buffer = await fs.readFile(absPath);

        const { error } = await supabase.storage
          .from(bucket)
          .upload(relKey, buffer, { contentType, upsert: true });
        if (error) {
          console.error(`Failed upload ${relKey}:`, error.message);
        } else {
          uploadedCount += 1;
        }
      }
      console.log(
        `Supabase Storage (${bucket}): uploaded ${uploadedCount}/${localFiles.length} local file(s).`
      );
    } else {
      console.warn(
        'Skipped Supabase Storage file upload: NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not configured.'
      );
    }
  } finally {
    await mysqlConn.end();
    await pgPool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
