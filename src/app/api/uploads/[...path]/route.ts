import fs from 'node:fs/promises';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { AppError, handleApiError } from '@/lib/api/error-handler';
import { authenticateRequest } from '@/lib/auth/session';
import { getUploadRootDir } from '@/lib/security/upload';

const ALLOWED_FOLDERS = new Set(['assignments', 'materials', 'thumbnails', 'avatars']);
const PROTECTED_FOLDERS = new Set(['assignments', 'materials']);

const CONTENT_TYPES: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.txt': 'text/plain; charset=utf-8',
  '.zip': 'application/zip',
  '.mp4': 'video/mp4',
};

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  try {
    const { path: segments } = await context.params;
    if (!segments || segments.length < 2) {
      throw new AppError('File not found', 404);
    }

    const [folder, ...rest] = segments;
    if (!ALLOWED_FOLDERS.has(folder) || rest.some((s) => s.includes('..'))) {
      throw new AppError('Invalid file path', 400);
    }

    if (PROTECTED_FOLDERS.has(folder)) {
      authenticateRequest(req);
    }

    const uploadRoot = path.resolve(getUploadRootDir());
    const folderRoot = path.resolve(uploadRoot, folder);
    const resolvedFile = path.resolve(folderRoot, ...rest);

    if (!resolvedFile.startsWith(folderRoot + path.sep)) {
      throw new AppError('Invalid file path', 403);
    }

    let fileBuffer: Buffer;
    try {
      fileBuffer = await fs.readFile(resolvedFile);
    } catch {
      throw new AppError('File not found', 404);
    }

    const ext = path.extname(resolvedFile).toLowerCase();
    const contentType = CONTENT_TYPES[ext] || 'application/octet-stream';

    return new NextResponse(new Uint8Array(fileBuffer), {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': PROTECTED_FOLDERS.has(folder)
          ? 'private, no-store'
          : 'public, max-age=86400',
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
