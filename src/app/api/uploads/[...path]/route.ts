import fs from 'node:fs/promises';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { RowDataPacket } from 'mysql2/promise';
import { AppError, handleApiError } from '@/lib/api/error-handler';
import { authenticateRequest } from '@/lib/auth/session';
import { pool } from '@/lib/db/pool';
import { courseRepository } from '@/features/courses/course.repository';
import { ensureAssignmentSchema } from '@/features/assignments/assignment.schema';
import {
  buildDownloadHeaders,
  getUploadRootDir,
  UPLOAD_CONTENT_TYPES,
} from '@/lib/security/upload';

const ALLOWED_FOLDERS = new Set(['assignments', 'materials', 'thumbnails', 'avatars']);
const PROTECTED_FOLDERS = new Set(['assignments', 'materials']);

async function authorizeAssignmentFileAccess(
  fileUrl: string,
  user: { id: number; role: string }
): Promise<string | null> {
  await ensureAssignmentSchema();

  // Check teacher assignment attachments (legacy single column + multi-attachment table)
  const [attachRows] = await pool.query<RowDataPacket[]>(
    `SELECT a.course_id, a.status, NULL AS original_filename
     FROM assignments a
     WHERE a.attachment_url = ?
     UNION ALL
     SELECT a.course_id, a.status, aa.original_filename
     FROM assignment_attachments aa
     JOIN assignments a ON aa.assignment_id = a.id
     WHERE aa.file_url = ?
     LIMIT 1`,
    [fileUrl, fileUrl]
  );

  if (attachRows.length > 0) {
    const row = attachRows[0];
    const courseId = Number(row.course_id);
    if (user.role === 'teacher') {
      const assigned = await courseRepository.isTeacherAssigned(courseId, user.id);
      if (!assigned) {
        throw new AppError('You are not authorized to access this course file', 403);
      }
      return row.original_filename ? String(row.original_filename) : null;
    }

    if (row.status === 'draft' || row.status === 'archived') {
      throw new AppError('This assignment file is not available', 403);
    }
    const enrolled = await courseRepository.isEnrolled(courseId, user.id);
    if (!enrolled) {
      throw new AppError('Enroll in this course to access assignment files', 403);
    }
    return row.original_filename ? String(row.original_filename) : null;
  }

  // Check student submission files (latest or historical versions)
  const [subRows] = await pool.query<RowDataPacket[]>(
    `SELECT s.student_id, a.course_id, s.original_filename
     FROM assignment_submissions s
     JOIN assignments a ON s.assignment_id = a.id
     WHERE s.file_url = ?
     UNION ALL
     SELECT s.student_id, a.course_id, v.original_filename
     FROM assignment_submission_versions v
     JOIN assignment_submissions s ON v.submission_id = s.id
     JOIN assignments a ON s.assignment_id = a.id
     WHERE v.file_url = ?
     LIMIT 1`,
    [fileUrl, fileUrl]
  );

  if (subRows.length > 0) {
    const row = subRows[0];
    const courseId = Number(row.course_id);
    const ownerId = Number(row.student_id);

    if (user.role === 'teacher') {
      const assigned = await courseRepository.isTeacherAssigned(courseId, user.id);
      if (!assigned) {
        throw new AppError('You are not authorized to access this submission file', 403);
      }
      return row.original_filename ? String(row.original_filename) : null;
    }

    if (user.id !== ownerId) {
      throw new AppError('You can only access your own assignment submissions', 403);
    }
    const enrolled = await courseRepository.isEnrolled(courseId, user.id);
    if (!enrolled) {
      throw new AppError('Access denied', 403);
    }
    return row.original_filename ? String(row.original_filename) : null;
  }

  // Unlinked/orphaned assignment files cannot be fetched arbitrarily
  throw new AppError('Assignment file record not found', 404);
}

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

    let originalFilename: string | null = null;
    if (PROTECTED_FOLDERS.has(folder)) {
      const { user } = authenticateRequest(req);
      if (folder === 'assignments') {
        const canonicalUrl = `/uploads/${folder}/${rest.join('/')}`;
        originalFilename = await authorizeAssignmentFileAccess(canonicalUrl, user);
      }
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
    const contentType =
      UPLOAD_CONTENT_TYPES[ext] || 'application/octet-stream';
    const wantDownload = req.nextUrl.searchParams.get('download') === '1';

    const headers: Record<string, string> = wantDownload
      ? buildDownloadHeaders(
          originalFilename || path.basename(resolvedFile),
          contentType,
          true
        )
      : {
          'Content-Type': contentType,
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': PROTECTED_FOLDERS.has(folder)
            ? 'private, no-store'
            : 'public, max-age=86400',
        };

    return new NextResponse(new Uint8Array(fileBuffer), {
      status: 200,
      headers,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
