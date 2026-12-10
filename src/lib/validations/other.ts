import { z } from 'zod';

export const markAttendanceSchema = z.object({
  course_id: z.coerce.number().int('Course ID is required'),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format'),
  records: z
    .array(
      z.object({
        student_id: z.coerce.number().int(),
        status: z.enum(['present', 'absent', 'late']),
      })
    )
    .min(1, 'Non-empty records array is required'),
});

export const updateAttendanceSchema = z.object({
  status: z.enum(['present', 'absent', 'late'], {
    message: 'Valid status is required (present, absent, late)',
  }),
});

export const createMaterialSchema = z.object({
  course_id: z.coerce.number().int('Course ID is required'),
  title: z
    .string()
    .trim()
    .min(1, 'Title is required')
    .max(200, 'Title must not exceed 200 characters'),
  description: z.string().trim().optional().nullable(),
  topic: z.string().trim().max(100).optional().nullable(),
  material_type: z
    .enum(['pdf', 'document', 'video', 'link', 'other'])
    .optional(),
  external_link: z
    .string()
    .trim()
    .max(500)
    .optional()
    .nullable()
    .refine(
      (v) => !v || /^https?:\/\//i.test(v),
      'External link must be a valid http/https URL'
    ),
});

export const updateMaterialSchema = createMaterialSchema.partial();

export const aiChatSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, 'Message is required')
    .max(5000, 'Message too long. Maximum 5000 characters.'),
  conversation_id: z.coerce.number().int().nullable().optional(),
});
