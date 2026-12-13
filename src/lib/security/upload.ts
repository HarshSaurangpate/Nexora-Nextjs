import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { AppError } from '@/lib/api/error-handler';
import {
  getSupabaseAdminClient,
  getUploadBucketName,
  isSupabaseStorageConfigured,
} from '@/lib/db/supabase';

export type UploadFolder = 'assignments' | 'materials' | 'thumbnails' | 'avatars';

export interface SaveUploadOptions {
  allowedExtensions?: string[];
  maxSizeBytes?: number;
}

export interface SavedUploadResult {
  url: string;
  filename: string;
  originalFilename: string;
  mimetype: string;
  size: number;
}

declare global {
  var __edusphereStorageBucketReady: Promise<void> | undefined;
}

const ALLOWED_DOCUMENT_MIMES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'text/plain',
  'text/markdown',
  'text/x-java-source',
  'text/x-java',
  'text/x-python',
  'text/x-python-script',
  'application/x-python-code',
  'text/x-c',
  'text/x-csrc',
  'text/x-c++src',
  'text/x-c++',
  'application/sql',
  'text/x-sql',
  'application/zip',
  'application/x-zip-compressed',
  'multipart/x-zip',
  'application/octet-stream',
  'video/mp4',
]);

const EXTENSION_MIME_ALLOWLIST: Record<string, Set<string>> = {
  pdf: new Set(['application/pdf', 'application/octet-stream', '']),
  doc: new Set(['application/msword', 'application/octet-stream', '']),
  docx: new Set([
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/zip',
    'application/x-zip-compressed',
    'application/octet-stream',
    '',
  ]),
  ppt: new Set(['application/vnd.ms-powerpoint', 'application/octet-stream', '']),
  pptx: new Set([
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/zip',
    'application/x-zip-compressed',
    'application/octet-stream',
    '',
  ]),
  zip: new Set([
    'application/zip',
    'application/x-zip-compressed',
    'multipart/x-zip',
    'application/octet-stream',
    '',
  ]),
  txt: new Set(['text/plain', 'text/markdown', 'application/octet-stream', '']),
  java: new Set([
    'text/x-java-source',
    'text/x-java',
    'text/plain',
    'application/octet-stream',
    '',
  ]),
  py: new Set([
    'text/x-python',
    'text/x-python-script',
    'application/x-python-code',
    'text/plain',
    'application/octet-stream',
    '',
  ]),
  c: new Set([
    'text/x-c',
    'text/x-csrc',
    'text/plain',
    'application/octet-stream',
    '',
  ]),
  cpp: new Set([
    'text/x-c++src',
    'text/x-c++',
    'text/x-c',
    'text/plain',
    'application/octet-stream',
    '',
  ]),
  sql: new Set([
    'application/sql',
    'text/x-sql',
    'text/plain',
    'application/octet-stream',
    '',
  ]),
  jpg: new Set(['image/jpeg']),
  jpeg: new Set(['image/jpeg']),
  png: new Set(['image/png']),
  gif: new Set(['image/gif']),
  webp: new Set(['image/webp']),
  mp4: new Set(['video/mp4']),
};

const TEXT_CODE_EXTENSIONS = new Set(['txt', 'java', 'py', 'c', 'cpp', 'sql']);

const DEFAULT_MAX_FILE_SIZE =
  Number(process.env.MAX_FILE_SIZE) || 10 * 1024 * 1024;
const THUMBNAIL_MAX_SIZE = 5 * 1024 * 1024;

export function getUploadRootDir(): string {
  const configured = process.env.UPLOAD_DIR || 'uploads';
  return path.isAbsolute(configured)
    ? configured
    : path.join(/*turbopackIgnore: true*/ process.cwd(), configured);
}

const MIME_TO_EXT: Record<string, string> = {
  'application/pdf': '.pdf',
  'application/msword': '.doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'application/vnd.ms-powerpoint': '.ppt',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': '.pptx',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'text/plain': '.txt',
  'text/x-java-source': '.java',
  'text/x-python': '.py',
  'text/x-c': '.c',
  'text/x-c++src': '.cpp',
  'application/sql': '.sql',
  'application/zip': '.zip',
  'application/x-zip-compressed': '.zip',
  'video/mp4': '.mp4',
};

export const UPLOAD_CONTENT_TYPES: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx':
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx':
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.txt': 'text/plain; charset=utf-8',
  '.java': 'text/plain; charset=utf-8',
  '.py': 'text/plain; charset=utf-8',
  '.c': 'text/plain; charset=utf-8',
  '.cpp': 'text/plain; charset=utf-8',
  '.sql': 'text/plain; charset=utf-8',
  '.zip': 'application/zip',
  '.mp4': 'video/mp4',
};

export function sanitizeOriginalFilename(
  rawName: string | undefined | null,
  fallback = 'file'
): string {
  const base = path.basename(rawName || fallback).trim() || fallback;
  const cleaned = base.replace(/[\r\n"<>|:*?\\/]+/g, '_');
  return cleaned.slice(0, 200) || fallback;
}

function validateMagicBytes(ext: string, buffer: Buffer): void {
  if (ext === 'pdf') {
    const header = buffer.subarray(0, 5).toString('ascii');
    if (header !== '%PDF-') {
      throw new AppError('Invalid PDF file content.', 400);
    }
  } else if (ext === 'zip' || ext === 'docx' || ext === 'pptx') {
    if (
      buffer.length < 4 ||
      buffer[0] !== 0x50 ||
      buffer[1] !== 0x4b
    ) {
      throw new AppError(`Invalid .${ext} archive structure.`, 400);
    }
  } else if (ext === 'png') {
    if (
      buffer.length < 8 ||
      buffer[0] !== 0x89 ||
      buffer[1] !== 0x50 ||
      buffer[2] !== 0x4e ||
      buffer[3] !== 0x47
    ) {
      throw new AppError('Invalid PNG image content.', 400);
    }
  } else if (ext === 'jpg' || ext === 'jpeg') {
    if (
      buffer.length < 3 ||
      buffer[0] !== 0xff ||
      buffer[1] !== 0xd8 ||
      buffer[2] !== 0xff
    ) {
      throw new AppError('Invalid JPEG image content.', 400);
    }
  } else if (TEXT_CODE_EXTENSIONS.has(ext)) {
    if (buffer.includes(0x00)) {
      throw new AppError(
        `Invalid .${ext} text/source file: binary content is not permitted.`,
        400
      );
    }
  }
}

export async function ensureSupabaseUploadBucket(): Promise<void> {
  if (!isSupabaseStorageConfigured()) return;
  if (!globalThis.__edusphereStorageBucketReady) {
    globalThis.__edusphereStorageBucketReady = (async () => {
      const supabase = getSupabaseAdminClient();
      const bucket = getUploadBucketName();
      const { data: existing, error: getErr } =
        await supabase.storage.getBucket(bucket);
      if (!existing && getErr) {
        const { error: createErr } = await supabase.storage.createBucket(
          bucket,
          {
            public: false,
            fileSizeLimit: DEFAULT_MAX_FILE_SIZE,
          }
        );
        if (createErr && !createErr.message.toLowerCase().includes('already')) {
          throw new Error(
            `Failed to initialize Supabase Storage bucket "${bucket}": ${createErr.message}`
          );
        }
      }
    })().catch((err) => {
      globalThis.__edusphereStorageBucketReady = undefined;
      throw err;
    });
  }
  return globalThis.__edusphereStorageBucketReady;
}

export async function saveUploadedFile(
  file: File,
  folder: UploadFolder,
  options?: SaveUploadOptions
): Promise<SavedUploadResult> {
  if (!file || typeof file.arrayBuffer !== 'function' || file.size === 0) {
    throw new AppError('Invalid or empty file uploaded', 400);
  }

  const isThumbnail = folder === 'thumbnails' || folder === 'avatars';
  const maxSize =
    options?.maxSizeBytes ??
    (isThumbnail ? THUMBNAIL_MAX_SIZE : DEFAULT_MAX_FILE_SIZE);

  if (file.size > maxSize) {
    const maxMb = Math.max(1, Math.round(maxSize / (1024 * 1024)));
    throw new AppError(`File too large. Maximum size is ${maxMb}MB.`, 400);
  }

  const rawExt = path.extname(file.name || '').toLowerCase().replace(/^\./, '');
  const mimeExt = (MIME_TO_EXT[file.type] || '').replace(/^\./, '');
  const ext = rawExt || mimeExt;

  if (isThumbnail) {
    if (!file.type || !file.type.startsWith('image/')) {
      throw new AppError('Only image files are allowed for thumbnails', 400);
    }
  } else {
    if (!ext || !EXTENSION_MIME_ALLOWLIST[ext]) {
      throw new AppError(
        `File extension .${ext || 'unknown'} is not permitted.`,
        400
      );
    }

    if (options?.allowedExtensions && options.allowedExtensions.length > 0) {
      const normalizedAllowed = new Set(
        options.allowedExtensions.map((e) => e.trim().toLowerCase().replace(/^\./, ''))
      );
      if (!normalizedAllowed.has(ext)) {
        throw new AppError(
          `File type .${ext} is not allowed for this assignment. Allowed types: ${Array.from(normalizedAllowed)
            .map((e) => `.${e}`)
            .join(', ')}`,
          400
        );
      }
    }

    const mimeNormalized = (file.type || '').toLowerCase();
    const allowedMimesForExt = EXTENSION_MIME_ALLOWLIST[ext];
    if (
      !allowedMimesForExt.has(mimeNormalized) &&
      !ALLOWED_DOCUMENT_MIMES.has(mimeNormalized)
    ) {
      throw new AppError(
        `File MIME type ${file.type || 'unknown'} does not match .${ext}`,
        400
      );
    }
  }

  const safeExt =
    ext && /^[a-z0-9]{1,8}$/.test(ext) ? `.${ext}` : MIME_TO_EXT[file.type] || '';
  const uniqueName = `${Date.now()}-${crypto.randomInt(100000000, 999999999)}${safeExt}`;
  const originalFilename = sanitizeOriginalFilename(file.name, uniqueName);
  const resolvedMime =
    file.type ||
    UPLOAD_CONTENT_TYPES[safeExt] ||
    'application/octet-stream';

  const buffer = Buffer.from(await file.arrayBuffer());
  if (!isThumbnail) {
    validateMagicBytes(ext, buffer);
  }

  if (isSupabaseStorageConfigured()) {
    await ensureSupabaseUploadBucket();
    const supabase = getSupabaseAdminClient();
    const bucket = getUploadBucketName();
    const storageKey = `${folder}/${uniqueName}`;
    const { error } = await supabase.storage
      .from(bucket)
      .upload(storageKey, buffer, {
        contentType: resolvedMime,
        upsert: false,
      });
    if (error) {
      throw new AppError(`Failed to store uploaded file: ${error.message}`, 500);
    }
  } else {
    const targetDir = path.join(/*turbopackIgnore: true*/ getUploadRootDir(), folder);
    await fs.mkdir(targetDir, { recursive: true });
    await fs.writeFile(
      path.join(/*turbopackIgnore: true*/ targetDir, uniqueName),
      buffer
    );
  }

  return {
    url: `/uploads/${folder}/${uniqueName}`,
    filename: uniqueName,
    originalFilename,
    mimetype: resolvedMime,
    size: buffer.length,
  };
}

export async function readStoredUploadFile(fileUrl: string): Promise<{
  buffer: Buffer;
  resolvedFile: string;
  ext: string;
  contentType: string;
}> {
  const normalizedUrl = fileUrl.trim();
  const prefix = '/uploads/';
  const stripped = normalizedUrl.startsWith(prefix)
    ? normalizedUrl.slice(prefix.length)
    : normalizedUrl.startsWith('/api/uploads/')
      ? normalizedUrl.slice('/api/uploads/'.length)
      : normalizedUrl.replace(/^\/+/, '');

  const segments = stripped.split('/').filter(Boolean);
  if (segments.length < 2 || segments.some((s) => s.includes('..'))) {
    throw new AppError('Invalid file path', 400);
  }

  const [folder, ...rest] = segments;
  const storageKey = `${folder}/${rest.join('/')}`;
  const ext = path.extname(storageKey).toLowerCase();
  const contentType = UPLOAD_CONTENT_TYPES[ext] || 'application/octet-stream';

  if (isSupabaseStorageConfigured()) {
    const supabase = getSupabaseAdminClient();
    const bucket = getUploadBucketName();
    const { data, error } = await supabase.storage
      .from(bucket)
      .download(storageKey);
    if (data && !error) {
      const arrayBuf = await data.arrayBuffer();
      return {
        buffer: Buffer.from(arrayBuf),
        resolvedFile: storageKey,
        ext,
        contentType,
      };
    }
    if (process.env.VERCEL) {
      throw new AppError('File not found', 404);
    }
  }

  const uploadRoot = path.resolve(getUploadRootDir());
  const folderRoot = path.resolve(/*turbopackIgnore: true*/ uploadRoot, folder);
  const resolvedFile = path.resolve(/*turbopackIgnore: true*/ folderRoot, ...rest);

  if (!resolvedFile.startsWith(folderRoot + path.sep)) {
    throw new AppError('Invalid file path', 403);
  }

  let buffer: Buffer;
  try {
    buffer = await fs.readFile(resolvedFile);
  } catch {
    throw new AppError('File not found', 404);
  }

  return { buffer, resolvedFile, ext, contentType };
}

export function buildDownloadHeaders(
  filename: string,
  contentType: string,
  asAttachment = true
): Record<string, string> {
  const safeName = sanitizeOriginalFilename(filename, 'download');
  return {
    'Content-Type': contentType,
    'Content-Disposition': `${asAttachment ? 'attachment' : 'inline'}; filename="${safeName}"`,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'private, no-store',
  };
}
