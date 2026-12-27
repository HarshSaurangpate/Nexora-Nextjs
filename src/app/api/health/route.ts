import { NextRequest, NextResponse } from 'next/server';
import { getPerfMetricsSnapshot } from '@/lib/observability/perf';

export async function GET(req?: NextRequest) {
  const includeMetrics = req?.nextUrl?.searchParams.get('metrics') === '1';
  return NextResponse.json({
    success: true,
    message: 'NEXORA API is running',
    timestamp: new Date().toISOString(),
    ...(includeMetrics ? { metrics: getPerfMetricsSnapshot() } : {}),
  });
}
