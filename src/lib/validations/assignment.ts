import { z } from 'zod';

const optionalIsoDate = z
  .string()
  .optional()
  .nullable()
  .refine(
    (v) => !v || !Number.isNaN(Date.parse(v)),
    'Due date must be a valid date'
  );

const booleanLike = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0']), z.number()])
  .optional()
  .transform((v) => {
    if (v === undefined) return undefined;
    return v === true || v === 'true' || v === '1' || v === 1;
  });

export const createAssignmentSchema = z.object({
  course_id: z.coerce.number().int('Course ID must be an integer'),
  title: z
    .string()
    .trim()
    .min(1, 'Assignment title is required')
    .max(200, 'Title must not exceed 200 characters'),
  description: z.string().trim().optional().nullable(),
  instructions: z.string().trim().optional().nullable(),
  due_date: optionalIsoDate,
  max_marks: z.coerce
    .number()
    .int('Max marks must be a positive integer')
    .min(1, 'Max marks must be a positive integer')
    .optional(),
  allow_late_submission: booleanLike,
});

export const updateAssignmentSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Assignment title cannot be empty')
    .max(200, 'Title must not exceed 200 characters')
    .optional(),
  description: z.string().trim().optional().nullable(),
  instructions: z.string().trim().optional().nullable(),
  due_date: optionalIsoDate,
  max_marks: z.coerce
    .number()
    .int('Max marks must be a positive integer')
    .min(1, 'Max marks must be a positive integer')
    .optional(),
  allow_late_submission: booleanLike,
});

export const evaluateSubmissionSchema = z.object({
  marks: z.coerce
    .number()
    .int('Marks must be a non-negative integer')
    .min(0, 'Marks must be a non-negative integer'),
  feedback: z.string().trim().optional().nullable(),
});
