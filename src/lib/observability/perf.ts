import { AsyncLocalStorage } from 'node:async_hooks';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';

export interface RequestPerfContext {
  traceId: string;
  spanId: string;
  route: string;
  method: string;
  startedAt: number;
  sqlCount: number;
  sqlDurationMs: number;
  poolWaitMs: number;
  authDurationMs: number;
  authCacheHit: boolean | null;
  cacheHits: number;
  cacheMisses: number;
}

export interface GlobalPerfMetrics {
  requestsTotal: number;
  failedRequestsTotal: number;
  sqlQueriesTotal: number;
  cacheHitsTotal: number;
  cacheMissesTotal: number;
}

declare global {
  var __eduspherePerfStorage: AsyncLocalStorage<RequestPerfContext> | undefined;
  var __eduspherePerfMetrics: GlobalPerfMetrics | undefined;
}

const storage =
  globalThis.__eduspherePerfStorage ??
  (globalThis.__eduspherePerfStorage = new AsyncLocalStorage<RequestPerfContext>());

export const perfMetrics: GlobalPerfMetrics =
  globalThis.__eduspherePerfMetrics ??
  (globalThis.__eduspherePerfMetrics = {
    requestsTotal: 0,
    failedRequestsTotal: 0,
    sqlQueriesTotal: 0,
    cacheHitsTotal: 0,
    cacheMissesTotal: 0,
  });

export function getPerfContext(): RequestPerfContext | undefined {
  return storage.getStore();
}

export function runWithPerfContext<T>(
  route: string,
  method: string,
  fn: () => Promise<T>
): Promise<T> {
  const ctx: RequestPerfContext = {
    traceId: crypto.randomBytes(16).toString('hex'),
    spanId: crypto.randomBytes(8).toString('hex'),
    route,
    method,
    startedAt: performance.now(),
    sqlCount: 0,
    sqlDurationMs: 0,
    poolWaitMs: 0,
    authDurationMs: 0,
    authCacheHit: null,
    cacheHits: 0,
    cacheMisses: 0,
  };
  return storage.run(ctx, fn);
}

export function recordSqlQuery(durationMs: number, poolWaitMs = 0): void {
  perfMetrics.sqlQueriesTotal += 1;
  const ctx = storage.getStore();
  if (!ctx) return;
  ctx.sqlCount += 1;
  ctx.sqlDurationMs += durationMs;
  ctx.poolWaitMs += poolWaitMs;
}

export function recordPoolWait(waitMs: number): void {
  const ctx = storage.getStore();
  if (!ctx) return;
  ctx.poolWaitMs += waitMs;
}

export function recordAuthTiming(durationMs: number, cacheHit: boolean): void {
  if (cacheHit) perfMetrics.cacheHitsTotal += 1;
  else perfMetrics.cacheMissesTotal += 1;

  const ctx = storage.getStore();
  if (!ctx) return;
  ctx.authDurationMs += durationMs;
  ctx.authCacheHit = cacheHit;
  if (cacheHit) ctx.cacheHits += 1;
  else ctx.cacheMisses += 1;
}

export function recordCacheEvent(hit: boolean): void {
  if (hit) perfMetrics.cacheHitsTotal += 1;
  else perfMetrics.cacheMissesTotal += 1;

  const ctx = storage.getStore();
  if (!ctx) return;
  if (hit) ctx.cacheHits += 1;
  else ctx.cacheMisses += 1;
}

export function formatServerTiming(ctx: RequestPerfContext): string {
  const totalMs = Math.max(0, performance.now() - ctx.startedAt);
  const parts = [
    `total;dur=${totalMs.toFixed(1)}`,
    `db;dur=${ctx.sqlDurationMs.toFixed(1)};desc="queries=${ctx.sqlCount}"`,
  ];
  if (ctx.authDurationMs > 0 || ctx.authCacheHit !== null) {
    parts.push(
      `auth;dur=${ctx.authDurationMs.toFixed(1)};desc="${
        ctx.authCacheHit ? 'hit' : 'miss'
      }"`
    );
  }
  if (ctx.poolWaitMs > 0) {
    parts.push(`pool;dur=${ctx.poolWaitMs.toFixed(1)}`);
  }
  return parts.join(', ');
}

/**
 * Wraps a Next.js Route Handler to record OpenTelemetry-compatible performance
 * attributes, Server-Timing headers, SQL counts, and slow-query structured logs.
 * Never logs credentials, tokens, emails, or student data.
 */
export async function observeApiRoute<T extends Response>(
  req: NextRequest,
  routePattern: string,
  handler: () => Promise<T>
): Promise<T> {
  return runWithPerfContext(routePattern, req.method, async () => {
    perfMetrics.requestsTotal += 1;
    let res: T;
    try {
      res = await handler();
    } catch (err) {
      perfMetrics.failedRequestsTotal += 1;
      throw err;
    }

    const ctx = getPerfContext();
    if (!ctx) return res;

    if (res.status >= 400) {
      perfMetrics.failedRequestsTotal += 1;
    }

    const totalMs = Number((performance.now() - ctx.startedAt).toFixed(2));
    const contentLengthHeader = res.headers.get('content-length');
    const payloadBytes = contentLengthHeader
      ? Number(contentLengthHeader)
      : undefined;

    if (res instanceof NextResponse || typeof res.headers?.set === 'function') {
      try {
        res.headers.set('Server-Timing', formatServerTiming(ctx));
        res.headers.set('X-SQL-Count', String(ctx.sqlCount));
      } catch {
        // Ignore immutable headers on static/stream responses
      }
    }

    const shouldLog =
      process.env.PERF_LOGGING === 'true' || totalMs >= 500;
    if (shouldLog) {
      console.info(
        JSON.stringify({
          type: 'http.server.span',
          traceId: ctx.traceId,
          spanId: ctx.spanId,
          attributes: {
            'http.method': ctx.method,
            'http.route': ctx.route,
            'http.status_code': res.status,
            'http.duration_ms': totalMs,
            'http.response_content_length': payloadBytes ?? null,
            'db.system': 'postgresql',
            'db.statement_count': ctx.sqlCount,
            'db.duration_ms': Number(ctx.sqlDurationMs.toFixed(2)),
            'db.pool.wait_ms': Number(ctx.poolWaitMs.toFixed(2)),
            'auth.duration_ms': Number(ctx.authDurationMs.toFixed(2)),
            'auth.cache_hit': ctx.authCacheHit,
            'cache.hits': ctx.cacheHits,
            'cache.misses': ctx.cacheMisses,
          },
        })
      );
    }

    return res;
  });
}

export function getPerfMetricsSnapshot() {
  const totalLookups =
    perfMetrics.cacheHitsTotal + perfMetrics.cacheMissesTotal;
  return {
    ...perfMetrics,
    cacheHitRatio:
      totalLookups > 0
        ? Number((perfMetrics.cacheHitsTotal / totalLookups).toFixed(3))
        : 0,
  };
}
