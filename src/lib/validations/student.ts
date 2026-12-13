import { z } from 'zod';

const optionalPositiveInt = z
  .union([z.string(), z.number(), z.undefined(), z.null()])
  .transform((val) => {
    if (val === undefined || val === null || val === '') return undefined;
    const num = Number(val);
    return num;
  })
  .refine(
    (num) => num === undefined || (Number.isInteger(num) && num > 0),
    'Course ID must be a positive integer'
  );

export const teacherStudentsQuerySchema = z.object({
  course_id: optionalPositiveInt,
  search: z
    .string()
    .trim()
    .max(100, 'Search query must not exceed 100 characters')
    .optional()
    .default(''),
  account_status: z
    .enum(['all', 'verified', 'unverified'])
    .optional()
    .default('all'),
  enrollment_status: z.enum(['all', 'active']).optional().default('all'),
  sort: z
    .enum(['newest', 'name_asc', 'name_desc', 'id_asc'])
    .optional()
    .default('newest'),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(12),
});

export const teacherStudentCourseScopeSchema = z.object({
  course_id: optionalPositiveInt,
});

export type TeacherStudentsQuery = z.infer<typeof teacherStudentsQuerySchema>;
