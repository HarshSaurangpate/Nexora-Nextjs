import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { AppError } from '@/lib/api/error-handler';

export type UploadFolder = 'assignments' | 'materials' | 'thumbnails' | 'avatars';

const ALLOWED_DOCUMENT_TYPES = new Set([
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
  'application/zip',
  'application/x-zip-compressed',
  'video/mp4',
]);

const DEFAULT_MAX_FILE_SIZE = Number(process.env.MAX_FILE_SIZE) || 10 * 1024 * 1024; // 10MB
const THUMBNAIL_MAX_SIZE = 5 * 1024 * 1024; // 5MB

export function getUploadRootDir(): string {
  const configured = process.env.UPLOAD_DIR || 'uploads';
  return path.isAbsolute(configured)
    ? configured
    : path.join(process.cwd(), configured);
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
  'application/zip': '.zip',
  'application/x-zip-compressed': '.zip',
  'video/mp4': '.mp4',
};

export async function saveUploadedFile(
  file: File,
  folder: UploadFolder
): Promise<{ url: string; filename: string; mimetype: string }> {
  if (!file || typeof file.arrayBuffer !== 'function' || file.size === 0) {
    throw new AppError('Invalid or empty file uploaded', 400);
  }

  const isThumbnail = folder === 'thumbnails' || folder === 'avatars';
  const maxSize = isThumbnail ? THUMBNAIL_MAX_SIZE : DEFAULT_MAX_FILE_SIZE;

  if (file.size > maxSize) {
    const maxMb = Math.round(maxSize / (1024 * 1024));
    throw new AppError(`File too large. Maximum size is ${maxMb}MB.`, 400);
  }

  if (isThumbnail) {
    if (!file.type || !file.type.startsWith('image/')) {
      throw new AppError('Only image files are allowed for thumbnails', 400);
    }
  } else if (!ALLOWED_DOCUMENT_TYPES.has(file.type)) {
    throw new AppError(`File type ${file.type || 'unknown'} is not allowed`, 400);
  }

  const originalExt = path.extname(file.name || '').toLowerCase();
  const safeExt =
    /^\.[a-z0-9]{1,8}$/.test(originalExt)
      ? originalExt
      : MIME_TO_EXT[file.type] || '';

  const uniqueName = `${Date.now()}-${crypto.randomInt(100000000, 999999999)}${safeExt}`;
  const targetDir = path.join(getUploadRootDir(), folder);
  await fs.mkdir(targetDir, { recursive: true });

  const buffer = Buffer.from(await file.arrayBuffer());
  await fs.writeFile(path.join(targetDir, uniqueName), buffer);

  return {
    url: `/uploads/${folder}/${uniqueName}`,
    filename: uniqueName,
    mimetype: file.type,
  };
}
