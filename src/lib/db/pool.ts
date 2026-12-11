import mysql, { Pool, PoolConnection } from 'mysql2/promise';

declare global {
  var __edusphereMysqlPool: Pool | undefined;
}

function createPool(): Pool {
  const host = process.env.DB_HOST || 'localhost';
  const isLocalHost =
    host === 'localhost' || host === '127.0.0.1' || host === '::1';
  const useSsl = process.env.DB_SSL === 'true';

  return mysql.createPool({
    host,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'edusphere',
    ...(useSsl
      ? {
          ssl: {
            rejectUnauthorized:
              process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false',
          },
        }
      : {}),
    allowPublicKeyRetrieval:
      process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === 'true' || isLocalHost,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 0,
  });
}

export const pool: Pool =
  globalThis.__edusphereMysqlPool ?? (globalThis.__edusphereMysqlPool = createPool());

export async function testDatabaseConnection(): Promise<boolean> {
  const connection: PoolConnection = await pool.getConnection();
  try {
    await connection.ping();
    return true;
  } finally {
    connection.release();
  }
}
