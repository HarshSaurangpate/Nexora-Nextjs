import { Pool, PoolClient, PoolConfig, types } from 'pg';
import { recordPoolWait, recordSqlQuery } from '@/lib/observability/perf';

// Parse PostgreSQL BIGINT counts/sums and NUMERIC percentages into JS numbers
// while keeping DATE columns as YYYY-MM-DD strings.
types.setTypeParser(types.builtins.INT8, (val: string) => Number(val));
types.setTypeParser(types.builtins.NUMERIC, (val: string) => parseFloat(val));
types.setTypeParser(types.builtins.DATE, (val: string) => val);

export type DbRow = Record<string, unknown>;
export type DbExecutor = Pool | PoolClient;

declare global {
  var __eduspherePgPool: Pool | undefined;
}

function isLocalConnectionString(conn?: string): boolean {
  if (!conn) return true;
  return (
    conn.includes('localhost') ||
    conn.includes('127.0.0.1') ||
    conn.includes('::1')
  );
}

export function resolvePoolMax(
  env: Record<string, string | undefined> = process.env
): number {
  const isProduction =
    env.NODE_ENV === 'production' || Boolean(env.VERCEL);
  const raw = env.DB_POOL_MAX?.trim();
  if (!raw) {
    return isProduction ? 1 : 5;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 1 || !Number.isInteger(parsed)) {
    throw new Error(
      'Invalid DB_POOL_MAX environment variable: expected a positive integer.'
    );
  }
  return parsed;
}

function parseValidatedDatabaseUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(
      'Invalid DATABASE_URL environment variable: malformed connection string.'
    );
  }
  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    throw new Error(
      'Invalid DATABASE_URL environment variable: protocol must be postgresql:// or postgres://.'
    );
  }
  if (!parsed.hostname) {
    throw new Error(
      'Invalid DATABASE_URL environment variable: missing database host.'
    );
  }
  return parsed;
}

export function buildPoolConfig(
  env: Record<string, string | undefined> = process.env
): PoolConfig {
  const isProduction =
    env.NODE_ENV === 'production' || Boolean(env.VERCEL);
  const isBuildPhase = env.NEXT_PHASE === 'phase-production-build';
  const max = resolvePoolMax(env);

  const rawDatabaseUrl = env.DATABASE_URL?.trim();
  if (rawDatabaseUrl) {
    const parsed = parseValidatedDatabaseUrl(rawDatabaseUrl);

    if (
      isProduction &&
      !isBuildPhase &&
      parsed.hostname.endsWith('pooler.supabase.com') &&
      (parsed.port === '5432' || parsed.port === '')
    ) {
      console.warn(
        '[db] Warning: DATABASE_URL is configured for Supabase Session Pooler (port 5432). Use Transaction Pooler (port 6543) in production.'
      );
    }

    const useSsl =
      env.DB_SSL === 'true'
        ? true
        : env.DB_SSL === 'false'
          ? false
          : !isLocalConnectionString(parsed.hostname);

    return {
      // Preserve the original connection string and query parameters verbatim.
      connectionString: rawDatabaseUrl,
      ...(useSsl
        ? {
            ssl: {
              rejectUnauthorized: env.DB_SSL_REJECT_UNAUTHORIZED === 'true',
            },
          }
        : {}),
      max,
      idleTimeoutMillis: 15000,
      connectionTimeoutMillis: 10000,
      allowExitOnIdle: true,
    };
  }

  if (isProduction && !isBuildPhase) {
    throw new Error(
      'Missing required DATABASE_URL environment variable in production. Configure the Supabase Transaction Pooler URL (port 6543); production will not fall back to DIRECT_URL.'
    );
  }

  // Non-production / build-time fallback only
  const devConnectionString = env.DIRECT_URL?.trim();
  if (devConnectionString) {
    const parsed = parseValidatedDatabaseUrl(devConnectionString);
    const useSsl =
      env.DB_SSL === 'true'
        ? true
        : env.DB_SSL === 'false'
          ? false
          : !isLocalConnectionString(parsed.hostname);

    return {
      connectionString: devConnectionString,
      ...(useSsl
        ? {
            ssl: {
              rejectUnauthorized: env.DB_SSL_REJECT_UNAUTHORIZED === 'true',
            },
          }
        : {}),
      max,
      idleTimeoutMillis: 15000,
      connectionTimeoutMillis: 10000,
      allowExitOnIdle: true,
    };
  }

  const host = env.DB_HOST || 'localhost';
  const useSsl =
    env.DB_SSL === 'true'
      ? true
      : env.DB_SSL === 'false'
        ? false
        : !isLocalConnectionString(host);

  return {
    host,
    port: Number(env.DB_PORT || 5432),
    user: env.DB_USER || 'postgres',
    password: env.DB_PASSWORD || '',
    database: env.DB_NAME || 'postgres',
    ...(useSsl
      ? {
          ssl: {
            rejectUnauthorized: env.DB_SSL_REJECT_UNAUTHORIZED === 'true',
          },
        }
      : {}),
    max,
    idleTimeoutMillis: 15000,
    connectionTimeoutMillis: 10000,
    allowExitOnIdle: true,
  };
}

function createPool(): Pool {
  const createdPool = new Pool(buildPoolConfig(process.env));
  createdPool.on('error', (err) => {
    console.error('PostgreSQL pool idle client error:', err.message);
  });
  return createdPool;
}

export const pool: Pool =
  globalThis.__eduspherePgPool ?? (globalThis.__eduspherePgPool = createPool());

export async function queryRows<T = DbRow>(
  sql: string,
  params: unknown[] = [],
  executor: DbExecutor = pool
): Promise<T[]> {
  const start = performance.now();
  const result = await executor.query(sql, params);
  recordSqlQuery(performance.now() - start);
  return result.rows as T[];
}

export async function queryOne<T = DbRow>(
  sql: string,
  params: unknown[] = [],
  executor: DbExecutor = pool
): Promise<T | null> {
  const start = performance.now();
  const result = await executor.query(sql, params);
  recordSqlQuery(performance.now() - start);
  return (result.rows[0] as T | undefined) ?? null;
}

export async function execute(
  sql: string,
  params: unknown[] = [],
  executor: DbExecutor = pool
): Promise<{ rowCount: number; rows: DbRow[] }> {
  const start = performance.now();
  const result = await executor.query(sql, params);
  recordSqlQuery(performance.now() - start);
  return {
    rowCount: result.rowCount ?? 0,
    rows: result.rows as DbRow[],
  };
}

export async function testDatabaseConnection(): Promise<boolean> {
  const waitStart = performance.now();
  const client = await pool.connect();
  recordPoolWait(performance.now() - waitStart);
  try {
    const queryStart = performance.now();
    await client.query('SELECT 1');
    recordSqlQuery(performance.now() - queryStart);
    return true;
  } finally {
    client.release();
  }
}
