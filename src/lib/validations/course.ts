import { z } from 'zod';

const courseCodeRegex = /^[A-Za-z0-9-_]+$/;

export const createCourseSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Course title is required')
    .max(200, 'Title must not exceed 200 characters'),
  description: z.string().trim().optional().nullable(),
  course_code: z
    .string()
    .trim()
    .min(1, 'Course code is required')
    .max(20, 'Course code must not exceed 20 characters')
    .regex(
      courseCodeRegex,
      'Course code can only contain letters, numbers, hyphens and underscores'
    ),
  category: z
    .string()
    .trim()
    .max(100, 'Category must not exceed 100 characters')
    .optional()
    .nullable(),
});

export const updateCourseSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Course title cannot be empty')
    .max(200, 'Title must not exceed 200 characters')
    .optional(),
  description: z.string().trim().optional().nullable(),
  course_code: z
    .string()
    .trim()
    .max(20, 'Course code must not exceed 20 characters')
    .regex(
      courseCodeRegex,
      'Course code can only contain letters, numbers, hyphens and underscores'
    )
    .optional(),
  category: z
    .string()
    .trim()
    .max(100, 'Category must not exceed 100 characters')
    .optional()
    .nullable(),
});

export const addStudentSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Student email is required')
    .email('Please provide a valid email'),
});

export const createModuleSchema = z.object({
  module_number: z.coerce
    .number()
    .int('Module number must be a positive integer')
    .min(1, 'Module number must be a positive integer')
    .optional(),
  title: z
    .string()
    .trim()
    .min(1, 'Module title is required')
    .max(200, 'Module title must not exceed 200 characters'),
  duration_hours: z
    .string()
    .trim()
    .max(100, 'Duration must not exceed 100 characters')
    .optional()
    .nullable(),
  syllabus_content: z
    .string()
    .trim()
    .min(1, 'Syllabus content is required'),
});

export const updateModuleSchema = z.object({
  module_number: z.coerce
    .number()
    .int('Module number must be a positive integer')
    .min(1, 'Module number must be a positive integer')
    .optional(),
  title: z
    .string()
    .trim()
    .min(1, 'Module title cannot be empty')
    .max(200, 'Module title must not exceed 200 characters')
    .optional(),
  duration_hours: z
    .string()
    .trim()
    .max(100, 'Duration must not exceed 100 characters')
    .optional()
    .nullable(),
  syllabus_content: z
    .string()
    .trim()
    .min(1, 'Syllabus content cannot be empty')
    .optional(),
});
