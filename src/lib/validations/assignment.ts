import { z } from 'zod';

export const ALLOWED_ASSIGNMENT_EXTENSIONS = [
  'pdf',
  'doc',
  'docx',
  'ppt',
  'pptx',
  'zip',
  'txt',
  'java',
  'py',
  'c',
  'cpp',
  'sql',
  'png',
  'jpg',
  'jpeg',
] as const;

export const ALLOWED_ASSIGNMENT_EXTENSION_SET = new Set<string>(
  ALLOWED_ASSIGNMENT_EXTENSIONS
);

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

const allowedFileTypesSchema = z
  .union([z.array(z.string()), z.string()])
  .optional()
  .nullable()
  .transform((val) => {
    if (val === undefined || val === null || val === '') return undefined;
    const rawList = Array.isArray(val)
      ? val
      : (() => {
          const trimmed = val.trim();
          if (trimmed.startsWith('[')) {
            try {
              const parsed = JSON.parse(trimmed);
              if (Array.isArray(parsed)) return parsed.map(String);
            } catch {
              // fall through to comma split
            }
          }
          return trimmed.split(',');
        })();
    const cleaned = Array.from(
      new Set(
        rawList
          .map((item) => item.trim().toLowerCase().replace(/^\./, ''))
          .filter(Boolean)
      )
    );
    return cleaned.length > 0 ? cleaned : undefined;
  })
  .refine(
    (list) =>
      !list ||
      list.every((ext) => ALLOWED_ASSIGNMENT_EXTENSION_SET.has(ext)),
    'Allowed file types must only include supported academic formats (pdf, doc, docx, ppt, pptx, zip, txt, java, py, c, cpp, sql, png, jpg, jpeg)'
  );

export const assignmentStatusSchema = z.enum([
  'draft',
  'published',
  'closed',
  'archived',
]);

export const createAssignmentSchema = z.object({
  course_id: z.coerce.number().int('Course ID must be an integer'),
  module_id: z.coerce
    .number()
    .int('Subject ID must be a positive integer')
    .positive('Subject ID must be a positive integer')
    .optional()
    .nullable(),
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
    .max(1000, 'Max marks cannot exceed 1000')
    .optional(),
  allowed_file_types: allowedFileTypesSchema,
  max_file_size_mb: z.coerce
    .number()
    .int('Max upload size must be a whole number in MB')
    .min(1, 'Max upload size must be at least 1 MB')
    .max(50, 'Max upload size cannot exceed 50 MB')
    .optional(),
  allow_late_submission: booleanLike,
  allow_resubmission: booleanLike,
  status: z.enum(['draft', 'published', 'closed']).optional(),
});

export const updateAssignmentSchema = z.object({
  module_id: z.coerce
    .number()
    .int('Subject ID must be a positive integer')
    .positive('Subject ID must be a positive integer')
    .optional()
    .nullable(),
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
    .max(1000, 'Max marks cannot exceed 1000')
    .optional(),
  allowed_file_types: allowedFileTypesSchema,
  max_file_size_mb: z.coerce
    .number()
    .int('Max upload size must be a whole number in MB')
    .min(1, 'Max upload size must be at least 1 MB')
    .max(50, 'Max upload size cannot exceed 50 MB')
    .optional(),
  allow_late_submission: booleanLike,
  allow_resubmission: booleanLike,
  status: assignmentStatusSchema.optional(),
});

export const evaluateSubmissionSchema = z
  .object({
    marks: z.coerce
      .number()
      .int('Marks must be a non-negative integer')
      .min(0, 'Marks must be a non-negative integer')
      .optional()
      .nullable(),
    feedback: z.string().trim().optional().nullable(),
    evaluation_status: z
      .enum(['evaluated', 'incomplete', 'needs_resubmission'])
      .optional()
      .default('evaluated'),
    incomplete_reason: z.string().trim().optional().nullable(),
    allow_resubmit: booleanLike,
  })
  .superRefine((data, ctx) => {
    if (
      data.evaluation_status === 'evaluated' &&
      (data.marks === undefined || data.marks === null)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['marks'],
        message: 'Obtained marks are required when marking an assignment as Evaluated',
      });
    }
    if (
      (data.evaluation_status === 'incomplete' ||
        data.evaluation_status === 'needs_resubmission') &&
      !data.incomplete_reason?.trim() &&
      !data.feedback?.trim()
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['incomplete_reason'],
        message:
          'Please provide a reason or feedback explaining what needs completion or resubmission',
      });
    }
  });

export const requestResubmissionSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, 'Please provide a brief reason for requesting resubmission')
    .max(1000, 'Reason must not exceed 1000 characters'),
});
