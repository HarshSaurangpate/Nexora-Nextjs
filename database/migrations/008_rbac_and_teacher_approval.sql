-- ============================================================================
-- Migration 008: Secure RBAC, Admin Role, Teacher Approval Workflow & Session Revocation
-- Safe additive migration preserving all existing user accounts and data.
-- Existing teachers and students remain ACTIVE.
-- ============================================================================

USE edusphere;

-- 1. Extend users table for Admin role, account approval status, and token revocation
ALTER TABLE users
  MODIFY COLUMN role ENUM('teacher', 'student', 'admin') NOT NULL DEFAULT 'student',
  ADD COLUMN account_status ENUM('PENDING', 'ACTIVE', 'REJECTED', 'SUSPENDED') NOT NULL DEFAULT 'ACTIVE' AFTER is_email_verified,
  ADD COLUMN token_version INT NOT NULL DEFAULT 1 AFTER account_status,
  ADD COLUMN created_by INT DEFAULT NULL AFTER token_version,
  ADD COLUMN approved_by INT DEFAULT NULL AFTER created_by,
  ADD COLUMN approved_at DATETIME DEFAULT NULL AFTER approved_by,
  ADD COLUMN status_reason VARCHAR(500) DEFAULT NULL AFTER approved_at,
  ADD INDEX idx_users_role_status (role, account_status),
  ADD CONSTRAINT fk_users_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_users_approved_by FOREIGN KEY (approved_by) REFERENCES users (id) ON DELETE SET NULL;

-- 2. Audit log for admin teacher creation, approval, rejection, suspension, and activation
CREATE TABLE IF NOT EXISTS teacher_approval_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  teacher_id INT NOT NULL,
  action ENUM('CREATED', 'INVITED', 'APPROVED', 'REJECTED', 'ACTIVATED', 'SUSPENDED', 'COURSES_UPDATED') NOT NULL,
  actor_id INT DEFAULT NULL,
  reason VARCHAR(500) DEFAULT NULL,
  details TEXT DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  INDEX idx_teacher_logs_teacher (teacher_id, created_at),
  INDEX idx_teacher_logs_actor (actor_id),

  CONSTRAINT fk_teacher_logs_teacher
    FOREIGN KEY (teacher_id) REFERENCES users (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_teacher_logs_actor
    FOREIGN KEY (actor_id) REFERENCES users (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
