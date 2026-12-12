import { z } from 'zod';

export function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

const safeResourceUrlSchema = z
  .string()
  .trim()
  .max(500, 'Resource URL must not exceed 500 characters')
  .refine((val) => isSafeHttpUrl(val), {
    message: 'Only valid http:// or https:// URLs are allowed',
  });

export const chatMessageTypeSchema = z.enum([
  'text',
  'code',
  'question',
  'solution',
  'resource',
  'announcement',
]);

export const sendMessageSchema = z
  .object({
    message_type: chatMessageTypeSchema.optional().default('text'),
    content: z
      .string()
      .trim()
      .max(4000, 'Message cannot exceed 4000 characters')
      .optional()
      .default(''),
    parent_message_id: z.coerce
      .number()
      .int()
      .positive()
      .optional()
      .nullable(),
    code_language: z
      .string()
      .trim()
      .max(40, 'Code language label must not exceed 40 characters')
      .optional()
      .nullable(),
    code_snippet: z
      .string()
      .max(8000, 'Code snippet cannot exceed 8000 characters')
      .optional()
      .nullable(),
    resource_url: safeResourceUrlSchema.optional().nullable(),
  })
  .superRefine((val, ctx) => {
    const hasContent = Boolean(val.content && val.content.trim().length > 0);
    const hasCode = Boolean(
      val.code_snippet && val.code_snippet.trim().length > 0
    );
    const hasResource = Boolean(
      val.resource_url && val.resource_url.trim().length > 0
    );
    if (!hasContent && !hasCode && !hasResource) {
      ctx.addIssue({
        code: 'custom',
        path: ['content'],
        message: 'Message content, code snippet, or resource link is required',
      });
    }
    if (val.message_type === 'code' && !hasCode && !hasContent) {
      ctx.addIssue({
        code: 'custom',
        path: ['code_snippet'],
        message: 'Code snippet is required for code messages',
      });
    }
    if (val.message_type === 'resource' && !hasResource && !hasContent) {
      ctx.addIssue({
        code: 'custom',
        path: ['resource_url'],
        message: 'A valid http/https URL is required for resource messages',
      });
    }
  });

export const editMessageSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Message content cannot be empty')
    .max(4000, 'Message cannot exceed 4000 characters'),
  code_language: z.string().trim().max(40).optional().nullable(),
  code_snippet: z.string().max(8000).optional().nullable(),
  resource_url: safeResourceUrlSchema.optional().nullable(),
});

export const reactionSchema = z.object({
  emoji: z
    .string()
    .trim()
    .min(1, 'Emoji is required')
    .max(16, 'Invalid reaction emoji'),
});

export const reportMessageSchema = z.object({
  reason: z.enum([
    'abusive_language',
    'harassment',
    'spam',
    'inappropriate_content',
    'misinformation',
    'other',
  ]),
  description: z
    .string()
    .trim()
    .max(1000, 'Description cannot exceed 1000 characters')
    .optional()
    .nullable(),
});

export const reviewReportSchema = z.object({
  status: z.enum(['under_review', 'resolved', 'rejected']),
  resolution_note: z
    .string()
    .trim()
    .max(1000, 'Resolution note cannot exceed 1000 characters')
    .optional()
    .nullable(),
  delete_message: z.boolean().optional().default(false),
  block_student: z.boolean().optional().default(false),
  block_reason: z
    .string()
    .trim()
    .max(1000, 'Block reason cannot exceed 1000 characters')
    .optional()
    .nullable(),
});

export const blockStudentSchema = z.object({
  courseId: z.coerce.number().int().positive('Valid courseId is required'),
  studentId: z.coerce.number().int().positive('Valid studentId is required'),
  reason: z
    .string()
    .trim()
    .min(3, 'Please provide a clear reason (minimum 3 characters)')
    .max(1000, 'Reason cannot exceed 1000 characters'),
});

export const markReadSchema = z.object({
  lastReadMessageId: z.coerce.number().int().positive().optional().nullable(),
});
