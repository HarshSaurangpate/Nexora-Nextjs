import { Pool, PoolClient, types } from 'pg';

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

function createPool(): Pool {
  const connectionString =
    process.env.DATABASE_URL?.trim() || process.env.DIRECT_URL?.trim();

  if (connectionString) {
    const useSsl =
      process.env.DB_SSL === 'true' || !isLocalConnectionString(connectionString);

    return new Pool({
      connectionString,
      ...(useSsl
        ? {
            ssl: {
              rejectUnauthorized:
                process.env.DB_SSL_REJECT_UNAUTHORIZED === 'true',
            },
          }
        : {}),
      max: Number(process.env.DB_POOL_MAX || 10),
      idleTimeoutMillis: 20000,
      connectionTimeoutMillis: 10000,
    });
  }

  const host = process.env.DB_HOST || 'localhost';
  const useSsl =
    process.env.DB_SSL === 'true' || !isLocalConnectionString(host);

  return new Pool({
    host,
    port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'postgres',
    ...(useSsl
      ? {
          ssl: {
            rejectUnauthorized:
              process.env.DB_SSL_REJECT_UNAUTHORIZED === 'true',
          },
        }
      : {}),
    max: Number(process.env.DB_POOL_MAX || 10),
    idleTimeoutMillis: 20000,
    connectionTimeoutMillis: 10000,
  });
}

export const pool: Pool =
  globalThis.__eduspherePgPool ?? (globalThis.__eduspherePgPool = createPool());

export async function queryRows<T = DbRow>(
  sql: string,
  params: unknown[] = [],
  executor: DbExecutor = pool
): Promise<T[]> {
  const result = await executor.query(sql, params);
  return result.rows as T[];
}

export async function queryOne<T = DbRow>(
  sql: string,
  params: unknown[] = [],
  executor: DbExecutor = pool
): Promise<T | null> {
  const result = await executor.query(sql, params);
  return (result.rows[0] as T | undefined) ?? null;
}

export async function execute(
  sql: string,
  params: unknown[] = [],
  executor: DbExecutor = pool
): Promise<{ rowCount: number; rows: DbRow[] }> {
  const result = await executor.query(sql, params);
  return {
    rowCount: result.rowCount ?? 0,
    rows: result.rows as DbRow[],
  };
}

export async function testDatabaseConnection(): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query('SELECT 1');
    return true;
  } finally {
    client.release();
  }
}
