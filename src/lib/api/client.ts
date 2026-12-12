'use client';

import { ApiResponse } from '@/types';

export class ClientApiError extends Error {
  status: number;
  data?: ApiResponse;

  constructor(message: string, status: number, data?: ApiResponse) {
    super(message);
    this.name = 'ClientApiError';
    this.status = status;
    this.data = data;
  }
}

export function getFileUrl(path?: string | null): string | null {
  if (!path) return null;
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  return path.startsWith('/') ? path : `/${path}`;
}

export function extractErrorMessage(
  error: unknown,
  fallback = 'Something went wrong'
): string {
  if (error instanceof ClientApiError && error.data) {
    if (Array.isArray(error.data.errors) && error.data.errors.length > 0) {
      return error.data.errors.map((e) => e.msg || e.message).join(', ');
    }
    return error.data.message || error.message || fallback;
  }
  if (error instanceof Error) {
    return error.message || fallback;
  }
  return fallback;
}

const PUBLIC_PATHS = new Set(['/login', '/register', '/forgot-password', '/offline']);

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const isFormData = options.body instanceof FormData;
  const headers = new Headers(options.headers);
  if (!isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`/api${path.startsWith('/') ? path : `/${path}`}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  const data = (await res.json().catch(() => ({
    success: false,
    message: res.statusText || 'Request failed',
  }))) as ApiResponse<T>;

  if (res.status === 401 && typeof window !== 'undefined') {
    const currentPath = window.location.pathname;
    if (!PUBLIC_PATHS.has(currentPath) && path !== '/auth/me') {
      window.location.href = '/login';
    }
  }

  if (!res.ok) {
    throw new ClientApiError(
      data?.message || 'Request failed',
      res.status,
      data
    );
  }

  return data;
}

export const apiClient = {
  get<T>(path: string) {
    return request<T>(path, { method: 'GET' });
  },
  post<T>(path: string, body?: unknown) {
    const isFormData = body instanceof FormData;
    return request<T>(path, {
      method: 'POST',
      body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
    });
  },
  put<T>(path: string, body?: unknown) {
    const isFormData = body instanceof FormData;
    return request<T>(path, {
      method: 'PUT',
      body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
    });
  },
  patch<T>(path: string, body?: unknown) {
    const isFormData = body instanceof FormData;
    return request<T>(path, {
      method: 'PATCH',
      body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
    });
  },
  delete<T>(path: string) {
    return request<T>(path, { method: 'DELETE' });
  },
};

export async function streamAiChat(
  message: string,
  conversationId: number | null,
  callbacks: {
    onChunk?: (chunk: string) => void;
    onDone?: (event: { conversation_id?: number; message?: unknown }) => void;
    onError?: (err: Error) => void;
  }
) {
  try {
    const response = await fetch('/api/ai/chat/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        message,
        conversation_id: conversationId,
      }),
    });

    if (!response.ok || !response.body) {
      const errData = (await response.json().catch(() => ({}))) as {
        message?: string;
      };
      throw new Error(errData.message || 'Failed to get AI response');
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (!line.startsWith('data: ')) continue;
        const payload = line.slice(6).trim();
        if (!payload) continue;
        try {
          const event = JSON.parse(payload) as {
            type: 'chunk' | 'done' | 'error';
            content?: string;
            conversation_id?: number;
            message?: unknown;
          };
          if (event.type === 'chunk' && callbacks.onChunk && event.content) {
            callbacks.onChunk(event.content);
          } else if (event.type === 'done' && callbacks.onDone) {
            callbacks.onDone(event);
          } else if (event.type === 'error' && callbacks.onError) {
            callbacks.onError(
              new Error(
                typeof event.message === 'string'
                  ? event.message
                  : 'AI response error'
              )
            );
          }
        } catch {
          // ignore partial JSON frame
        }
      }
    }
  } catch (err) {
    if (callbacks.onError) {
      callbacks.onError(
        err instanceof Error ? err : new Error('Failed to get AI response')
      );
    }
  }
}
