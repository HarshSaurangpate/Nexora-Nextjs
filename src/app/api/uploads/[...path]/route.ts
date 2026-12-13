import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { AppError, handleApiError } from '@/lib/api/error-handler';
import { authenticateRequest } from '@/lib/auth/session';
import { queryOne } from '@/lib/db/pool';
import { courseRepository } from '@/features/courses/course.repository';
import { ensureAssignmentSchema } from '@/features/assignments/assignment.schema';
import {
  buildDownloadHeaders,
  readStoredUploadFile,
} from '@/lib/security/upload';

const ALLOWED_FOLDERS = new Set([
  'assignments',
  'materials',
  'thumbnails',
  'avatars',
]);
const PROTECTED_FOLDERS = new Set(['assignments', 'materials']);

async function authorizeAssignmentFileAccess(
  fileUrl: string,
  user: { id: number; role: string }
): Promise<string | null> {
  await ensureAssignmentSchema();

  const attachRow = await queryOne<{
    course_id: number;
    status: string;
    original_filename: string | null;
  }>(
    `SELECT a.course_id, a.status, NULL::text AS original_filename
     FROM assignments a
     WHERE a.attachment_url = $1
     UNION ALL
     SELECT a.course_id, a.status, aa.original_filename
     FROM assignment_attachments aa
     JOIN assignments a ON aa.assignment_id = a.id
     WHERE aa.file_url = $1
     LIMIT 1`,
    [fileUrl]
  );

  if (attachRow) {
    const courseId = Number(attachRow.course_id);
    if (user.role === 'teacher') {
      const assigned = await courseRepository.isTeacherAssigned(courseId, user.id);
      if (!assigned) {
        throw new AppError(
          'You are not authorized to access this course file',
          403
        );
      }
      return attachRow.original_filename
        ? String(attachRow.original_filename)
        : null;
    }

    if (attachRow.status === 'draft' || attachRow.status === 'archived') {
      throw new AppError('This assignment file is not available', 403);
    }
    const enrolled = await courseRepository.isEnrolled(courseId, user.id);
    if (!enrolled) {
      throw new AppError(
        'Enroll in this course to access assignment files',
        403
      );
    }
    return attachRow.original_filename
      ? String(attachRow.original_filename)
      : null;
  }

  const subRow = await queryOne<{
    student_id: number;
    course_id: number;
    original_filename: string | null;
  }>(
    `SELECT s.student_id, a.course_id, s.original_filename
     FROM assignment_submissions s
     JOIN assignments a ON s.assignment_id = a.id
     WHERE s.file_url = $1
     UNION ALL
     SELECT s.student_id, a.course_id, v.original_filename
     FROM assignment_submission_versions v
     JOIN assignment_submissions s ON v.submission_id = s.id
     JOIN assignments a ON s.assignment_id = a.id
     WHERE v.file_url = $1
     LIMIT 1`,
    [fileUrl]
  );

  if (subRow) {
    const courseId = Number(subRow.course_id);
    const ownerId = Number(subRow.student_id);

    if (user.role === 'teacher') {
      const assigned = await courseRepository.isTeacherAssigned(courseId, user.id);
      if (!assigned) {
        throw new AppError(
          'You are not authorized to access this submission file',
          403
        );
      }
      return subRow.original_filename
        ? String(subRow.original_filename)
        : null;
    }

    if (user.id !== ownerId) {
      throw new AppError(
        'You can only access your own assignment submissions',
        403
      );
    }
    const enrolled = await courseRepository.isEnrolled(courseId, user.id);
    if (!enrolled) {
      throw new AppError('Access denied', 403);
    }
    return subRow.original_filename ? String(subRow.original_filename) : null;
  }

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

    const canonicalUrl = `/uploads/${folder}/${rest.join('/')}`;
    let originalFilename: string | null = null;
    if (PROTECTED_FOLDERS.has(folder)) {
      const { user } = authenticateRequest(req);
      if (folder === 'assignments') {
        originalFilename = await authorizeAssignmentFileAccess(canonicalUrl, user);
      }
    }

    const { buffer, contentType } = await readStoredUploadFile(canonicalUrl);
    const wantDownload = req.nextUrl.searchParams.get('download') === '1';

    const headers: Record<string, string> = wantDownload
      ? buildDownloadHeaders(
          originalFilename || path.basename(canonicalUrl),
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

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
