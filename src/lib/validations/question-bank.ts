import { z } from 'zod';

const optionEnum = z.enum(['A', 'B', 'C', 'D']);

export const confirmUploadQuestionSchema = z.object({
  question_number: z.coerce.number().int().min(1).max(4).optional(),
  question_text: z.string().trim().min(1, 'Question text is required').max(2000),
  option_a: z.string().trim().min(1, 'Option A is required').max(500),
  option_b: z.string().trim().min(1, 'Option B is required').max(500),
  option_c: z.string().trim().min(1, 'Option C is required').max(500),
  option_d: z.string().trim().min(1, 'Option D is required').max(500),
  correct_option: optionEnum,
  explanation: z.string().trim().min(1, 'Reason/explanation is required').max(2000),
  topic: z.string().trim().max(100).optional().nullable(),
});

export const confirmUploadSetSchema = z.object({
  courseId: z.coerce.number().int().positive('Valid courseId is required'),
  moduleId: z.coerce.number().int().positive().optional().nullable(),
  title: z.string().trim().min(1).max(200).optional(),
  originalFileName: z.string().trim().min(1).max(255).optional(),
  topic: z.string().trim().max(100).optional().nullable(),
  questions: z
    .array(confirmUploadQuestionSchema)
    .length(4, 'Exactly 4 questions must be submitted in a question set'),
});

export const startQbQuizSchema = z.object({
  courseId: z.coerce.number().int().positive('Valid courseId is required'),
  moduleId: z.coerce.number().int().positive().optional().nullable(),
  mode: z.enum(['practice', 'quick', 'random']),
  questionCount: z.coerce.number().int().min(1).max(50).optional(),
  questionSetId: z.coerce.number().int().positive().optional(),
  topic: z.string().trim().max(100).optional().nullable(),
});

export const checkPracticeAnswerSchema = z.object({
  questionId: z.coerce.number().int().positive(),
  selectedOption: optionEnum,
});

export const submitQbQuizSchema = z.object({
  answers: z
    .array(
      z.object({
        questionId: z.coerce.number().int().positive(),
        selectedOption: optionEnum.nullable().optional(),
      })
    )
    .default([]),
  timeTaken: z.coerce.number().int().min(0).max(86400).optional(),
});
