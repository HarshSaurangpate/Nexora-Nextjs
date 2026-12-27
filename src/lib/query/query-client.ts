import { QueryClient } from '@tanstack/react-query';
import { ClientApiError } from '@/lib/api/client';

const NON_RETRYABLE_STATUSES = new Set([400, 401, 403, 404, 409, 422]);

export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (error instanceof ClientApiError && NON_RETRYABLE_STATUSES.has(error.status)) {
    return false;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  return failureCount < 1;
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        gcTime: 30 * 60 * 1000,
        retry: shouldRetryQuery,
        refetchOnWindowFocus: false,
        refetchOnReconnect: true,
        networkMode: 'offlineFirst',
      },
      mutations: {
        retry: 0,
        networkMode: 'online',
      },
    },
  });
}
