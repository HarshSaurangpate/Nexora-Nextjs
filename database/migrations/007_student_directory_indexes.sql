-- ============================================================================
-- Migration 007: Student Management Directory Query Performance Index
-- Safe additive index on existing users table (no new student tables needed).
-- ============================================================================

USE edusphere;

ALTER TABLE users
  ADD INDEX idx_users_role_name (role, full_name);
