-- ============================================================================
-- Migration 009: Performance Composite Indexes for NEXORA PostgreSQL
-- ============================================================================
-- Verified against existing 138 indexes in Supabase to eliminate redundant
-- index creation while accelerating dashboard aggregates, sorted feeds,
-- Question Bank filtering/counts, and quiz attempt rollups.
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_assignments_course_created
  ON assignments (course_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_quizzes_course_created
  ON quizzes (course_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_quiz_attempts_quiz_completed
  ON quiz_attempts (quiz_id, is_completed);

CREATE INDEX IF NOT EXISTS idx_materials_course_created
  ON study_materials (course_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_qb_course_status_created
  ON question_bank_questions (course_id, status, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_qb_questions_module_status
  ON question_bank_questions (module_id, status);

CREATE INDEX IF NOT EXISTS idx_qsets_course_status_created
  ON question_sets (course_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_qb_attempts_set_status
  ON qb_quiz_attempts (question_set_id, status);
