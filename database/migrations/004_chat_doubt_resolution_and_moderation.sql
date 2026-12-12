-- ============================================================================
-- Migration 004: Doubt Resolution & Moderation Enhancements
-- Safe additive migration preserving all existing data in EduSphere MySQL DB.
-- ============================================================================

USE edusphere;

ALTER TABLE chat_messages
  ADD COLUMN IF NOT EXISTS is_accepted_solution BOOLEAN NOT NULL DEFAULT FALSE AFTER pinned_at,
  ADD COLUMN IF NOT EXISTS accepted_by INT DEFAULT NULL AFTER is_accepted_solution,
  ADD COLUMN IF NOT EXISTS accepted_at DATETIME DEFAULT NULL AFTER accepted_by,
  ADD COLUMN IF NOT EXISTS is_verified_solution BOOLEAN NOT NULL DEFAULT FALSE AFTER accepted_at,
  ADD COLUMN IF NOT EXISTS verified_by INT DEFAULT NULL AFTER is_verified_solution,
  ADD COLUMN IF NOT EXISTS verified_at DATETIME DEFAULT NULL AFTER verified_by;

ALTER TABLE chat_message_reports
  MODIFY COLUMN reason ENUM(
    'abusive_language',
    'harassment',
    'spam',
    'inappropriate_content',
    'misinformation',
    'other'
  ) NOT NULL;
