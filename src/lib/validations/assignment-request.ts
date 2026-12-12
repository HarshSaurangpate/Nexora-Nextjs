import { NextRequest } from 'next/server';
import {
  assignmentService,
  SubmissionFileMeta,
  UploadedAttachmentInput,
} from '@/features/assignments/assignment.service';
import { AppError } from '@/lib/api/error-handler';
import { saveUploadedFile } from '@/lib/security/upload';
import { JwtUserPayload } from '@/types';

export interface ParsedAssignmentPayload {
  rawBody: Record<string, unknown>;
  attachments: UploadedAttachmentInput[];
  removeAttachmentIds: number[];
}

const ASSIGNMENT_FORM_FIELDS = [
  'course_id',
  'module_id',
  'title',
  'description',
  'instructions',
  'due_date',
  'max_marks',
  'allowed_file_types',
  'max_file_size_mb',
  'allow_late_submission',
  'allow_resubmission',
  'status',
] as const;

/**
 * Extracts assignment JSON or multipart/form-data fields and stores valid uploaded teacher attachments.
 */
export async function extractAssignmentRequest(
  req: NextRequest,
  uploaderId: number
): Promise<ParsedAssignmentPayload> {
  const contentType = req.headers.get('content-type') || '';

  if (!contentType.includes('multipart/form-data')) {
    const json = (await req.json()) as Record<string, unknown>;
    const removeIds = Array.isArray(json.remove_attachment_ids)
      ? json.remove_attachment_ids
          .map((v) => Number(v))
          .filter((n) => Number.isInteger(n) && n > 0)
      : [];
    return {
      rawBody: json,
      attachments: [],
      removeAttachmentIds: removeIds,
    };
  }

  const formData = await req.formData();
  const rawBody: Record<string, unknown> = {};

  for (const field of ASSIGNMENT_FORM_FIELDS) {
    if (formData.has(field)) {
      const val = formData.get(field);
      if (typeof val === 'string') {
        if (val === '' && (field === 'due_date' || field === 'module_id')) {
          rawBody[field] = null;
        } else {
          rawBody[field] = val;
        }
      }
    }
  }

  const removeAttachmentIds: number[] = [];
  if (formData.has('remove_attachment_ids')) {
    const rawRemove = formData.get('remove_attachment_ids');
    if (typeof rawRemove === 'string' && rawRemove.trim()) {
      try {
        const parsed = JSON.parse(rawRemove);
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            const num = Number(item);
            if (Number.isInteger(num) && num > 0) removeAttachmentIds.push(num);
          }
        }
      } catch {
        for (const piece of rawRemove.split(',')) {
          const num = Number(piece.trim());
          if (Number.isInteger(num) && num > 0) removeAttachmentIds.push(num);
        }
      }
    }
  }

  const uploadedFiles: File[] = [];
  const multiFiles = formData.getAll('files');
  for (const entry of multiFiles) {
    if (entry instanceof File && entry.size > 0) {
      uploadedFiles.push(entry);
    }
  }
  const singleFile = formData.get('file');
  if (singleFile instanceof File && singleFile.size > 0) {
    uploadedFiles.push(singleFile);
  }

  const attachments: UploadedAttachmentInput[] = [];
  for (const file of uploadedFiles) {
    const saved = await saveUploadedFile(file, 'assignments');
    attachments.push({
      file_url: saved.url,
      original_filename: saved.originalFilename,
      mime_type: saved.mimetype,
      file_size: saved.size,
      uploaded_by: uploaderId,
    });
  }

  return { rawBody, attachments, removeAttachmentIds };
}

/**
 * Shared handler for student assignment submissions and resubmissions.
 * Enforces assignment visibility, enrollment, per-assignment allowed file types, and max size before saving files.
 */
export async function handleStudentSubmissionRequest(
  req: NextRequest,
  assignmentId: number,
  user: Pick<JwtUserPayload, 'id' | 'role'>
) {
  const assignment = await assignmentService.getAssignmentById(assignmentId, user);
  if (assignment.status === 'closed') {
    throw new AppError('This assignment has been closed by your teacher', 400);
  }
  if (
    assignment.due_date &&
    new Date() > new Date(assignment.due_date) &&
    !assignment.allow_late_submission
  ) {
    throw new AppError('Submission deadline has passed', 400);
  }

  const contentType = req.headers.get('content-type') || '';
  let fileUrl: string | null = null;
  let submissionText: string | null = null;
  let fileMeta: SubmissionFileMeta | undefined;

  if (contentType.includes('multipart/form-data')) {
    const formData = await req.formData();
    const textVal = formData.get('submission_text') ?? formData.get('comments');
    if (typeof textVal === 'string') {
      submissionText = textVal;
    }

    const file = formData.get('file');
    if (file instanceof File && file.size > 0) {
      const maxMb = assignment.max_file_size_mb ?? 10;
      const saved = await saveUploadedFile(file, 'assignments', {
        allowedExtensions: assignment.allowed_file_types ?? undefined,
        maxSizeBytes: maxMb * 1024 * 1024,
      });
      fileUrl = saved.url;
      fileMeta = {
        original_filename: saved.originalFilename,
        mime_type: saved.mimetype,
        file_size: saved.size,
      };
    }
  } else {
    const body = (await req.json()) as {
      submission_text?: string;
      comments?: string;
    };
    submissionText = body.submission_text ?? body.comments ?? null;
  }

  return assignmentService.submitAssignment(
    assignmentId,
    user.id,
    fileUrl,
    submissionText,
    fileMeta
  );
}
