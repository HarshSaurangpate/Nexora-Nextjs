import { z } from 'zod';

const optionalIsoDate = z
  .string()
  .optional()
  .nullable()
  .refine(
    (v) => !v || v === '' || !Number.isNaN(Date.parse(v)),
    'Must be a valid date'
  );

export const createQuizSchema = z.object({
  course_id: z.coerce.number().int('Course ID is required'),
  title: z
    .string()
    .trim()
    .min(1, 'Quiz title is required')
    .max(200, 'Title must not exceed 200 characters'),
  description: z.string().trim().optional().nullable(),
  duration_minutes: z.coerce
    .number()
    .int()
    .min(1, 'Duration must be at least 1 minute'),
  max_marks: z.coerce.number().int().min(1, 'Max marks must be at least 1'),
  passing_marks: z.coerce
    .number()
    .int()
    .min(0, 'Passing marks cannot be negative'),
  start_time: optionalIsoDate,
  end_time: optionalIsoDate,
  is_published: z.boolean().optional(),
  show_results: z.boolean().optional(),
});

export const updateQuizSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().optional().nullable(),
  duration_minutes: z.coerce.number().int().min(1).optional(),
  max_marks: z.coerce.number().int().min(1).optional(),
  passing_marks: z.coerce.number().int().min(0).optional(),
  start_time: optionalIsoDate,
  end_time: optionalIsoDate,
  is_published: z.boolean().optional(),
  show_results: z.boolean().optional(),
});

export const createQuestionSchema = z.object({
  course_id: z.coerce.number().int('Course ID is required'),
  question_text: z.string().trim().min(1, 'Question text is required'),
  option_a: z.string().trim().min(1, 'Option A is required').max(500),
  option_b: z.string().trim().min(1, 'Option B is required').max(500),
  option_c: z.string().trim().max(500).optional().nullable(),
  option_d: z.string().trim().max(500).optional().nullable(),
  correct_answer: z.enum(['A', 'B', 'C', 'D']),
  difficulty: z.enum(['easy', 'medium', 'hard']).optional(),
  topic: z.string().trim().max(100).optional().nullable(),
  explanation: z.string().trim().optional().nullable(),
});

export const updateQuestionSchema = createQuestionSchema.partial();

export const addQuestionsToQuizSchema = z.object({
  question_ids: z
    .array(z.coerce.number().int())
    .min(1, 'At least one question ID is required'),
  marks: z.coerce.number().int().min(1).optional(),
});

export const submitQuizSchema = z.object({
  answers: z.array(
    z.object({
      question_id: z.coerce.number().int(),
      selected_answer: z.enum(['A', 'B', 'C', 'D']).nullable().optional(),
    })
  ),
});
