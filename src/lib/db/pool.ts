import mysql, { Pool, PoolConnection } from 'mysql2/promise';

declare global {
  var __edusphereMysqlPool: Pool | undefined;
}

function createPool(): Pool {
  return mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'edusphere',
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
