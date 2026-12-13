import { createClient, SupabaseClient } from '@supabase/supabase-js';

declare global {
  var __edusphereSupabaseAdmin: SupabaseClient | undefined;
}

export function getSupabaseUrl(): string | null {
  const raw =
    process.env.SUPABASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    '';
  return raw || null;
}

export function getSupabaseServiceRoleKey(): string | null {
  const raw =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.SUPABASE_SECRET_KEY?.trim() ||
    '';
  return raw || null;
}

export function getUploadBucketName(): string {
  return process.env.SUPABASE_STORAGE_BUCKET?.trim() || 'edusphere-uploads';
}

export function isSupabaseStorageConfigured(): boolean {
  const url = getSupabaseUrl();
  const key = getSupabaseServiceRoleKey();
  if (!url || !key) return false;
  if (
    url.includes('<project-ref>') ||
    key.includes('your_supabase_service_role_key')
  ) {
    return false;
  }
  return true;
}

export function getSupabaseAdminClient(): SupabaseClient {
  if (globalThis.__edusphereSupabaseAdmin) {
    return globalThis.__edusphereSupabaseAdmin;
  }

  const url = getSupabaseUrl();
  const key = getSupabaseServiceRoleKey();
  if (!url || !key) {
    throw new Error(
      'Supabase Storage is not configured. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in your environment.'
    );
  }

  const client = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  globalThis.__edusphereSupabaseAdmin = client;
  return client;
}
