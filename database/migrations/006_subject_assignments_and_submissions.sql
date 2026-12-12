-- ============================================================================
-- Migration 006: Subject-wise Assignments, Attachments, Submission Versions & Evaluation History
-- Safe additive migration preserving all existing data in EduSphere MySQL DB.
-- Reuses existing courses, course_modules (subjects), assignments, and assignment_submissions tables.
-- ============================================================================

USE edusphere;

-- 1. Extend assignments table with subject link, lifecycle status, and submission rules
ALTER TABLE assignments
  ADD COLUMN module_id INT DEFAULT NULL AFTER course_id,
  ADD COLUMN created_by INT DEFAULT NULL AFTER attachment_url,
  ADD COLUMN allowed_file_types JSON DEFAULT NULL AFTER max_marks,
  ADD COLUMN max_file_size_mb INT NOT NULL DEFAULT 10 AFTER allowed_file_types,
  ADD COLUMN allow_resubmission BOOLEAN NOT NULL DEFAULT TRUE AFTER allow_late_submission,
  ADD COLUMN status ENUM('draft', 'published', 'closed', 'archived') NOT NULL DEFAULT 'published' AFTER allow_resubmission,
  ADD COLUMN published_at DATETIME DEFAULT NULL AFTER status,
  ADD INDEX idx_assignments_module (module_id),
  ADD INDEX idx_assignments_status (status),
  ADD INDEX idx_assignments_created_by (created_by),
  ADD CONSTRAINT fk_assignments_module
    FOREIGN KEY (module_id) REFERENCES course_modules (id)
    ON DELETE SET NULL,
  ADD CONSTRAINT fk_assignments_created_by
    FOREIGN KEY (created_by) REFERENCES users (id)
    ON DELETE SET NULL;

-- Backfill published_at for any pre-existing published assignments
UPDATE assignments
SET published_at = COALESCE(published_at, created_at)
WHERE status = 'published' AND published_at IS NULL;

-- 2. Support multiple teacher attachments per assignment
CREATE TABLE IF NOT EXISTS assignment_attachments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  assignment_id INT NOT NULL,
  file_url VARCHAR(500) NOT NULL,
  original_filename VARCHAR(255) NOT NULL,
  mime_type VARCHAR(150) DEFAULT NULL,
  file_size INT DEFAULT NULL,
  uploaded_by INT DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  INDEX idx_assign_attach_assignment (assignment_id),

  CONSTRAINT fk_assign_attach_assignment
    FOREIGN KEY (assignment_id) REFERENCES assignments (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_assign_attach_uploader
    FOREIGN KEY (uploaded_by) REFERENCES users (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Extend assignment_submissions with file metadata, versioning, late flag, and evaluation workflow
ALTER TABLE assignment_submissions
  ADD COLUMN original_filename VARCHAR(255) DEFAULT NULL AFTER file_url,
  ADD COLUMN mime_type VARCHAR(150) DEFAULT NULL AFTER original_filename,
  ADD COLUMN file_size INT DEFAULT NULL AFTER mime_type,
  ADD COLUMN incomplete_reason TEXT DEFAULT NULL AFTER feedback,
  ADD COLUMN evaluated_by INT DEFAULT NULL AFTER evaluated_at,
  MODIFY COLUMN status ENUM(
    'submitted',
    'under_evaluation',
    'evaluated',
    'incomplete',
    'needs_resubmission'
  ) NOT NULL DEFAULT 'submitted',
  ADD COLUMN current_version INT NOT NULL DEFAULT 1 AFTER status,
  ADD COLUMN is_late BOOLEAN NOT NULL DEFAULT FALSE AFTER current_version,
  ADD COLUMN allow_resubmit BOOLEAN NOT NULL DEFAULT FALSE AFTER is_late,
  ADD INDEX idx_submissions_evaluated_by (evaluated_by),
  ADD CONSTRAINT fk_submissions_evaluator
    FOREIGN KEY (evaluated_by) REFERENCES users (id)
    ON DELETE SET NULL;

-- 4. Track submission version history so resubmissions never overwrite academic records
CREATE TABLE IF NOT EXISTS assignment_submission_versions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  submission_id INT NOT NULL,
  version_number INT NOT NULL,
  file_url VARCHAR(500) DEFAULT NULL,
  original_filename VARCHAR(255) DEFAULT NULL,
  mime_type VARCHAR(150) DEFAULT NULL,
  file_size INT DEFAULT NULL,
  submission_text TEXT DEFAULT NULL,
  is_late BOOLEAN NOT NULL DEFAULT FALSE,
  submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  UNIQUE INDEX idx_sub_ver_unique (submission_id, version_number),
  INDEX idx_sub_ver_submission (submission_id),

  CONSTRAINT fk_sub_ver_submission
    FOREIGN KEY (submission_id) REFERENCES assignment_submissions (id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Track teacher evaluation audit history per submission
CREATE TABLE IF NOT EXISTS assignment_evaluation_history (
  id INT AUTO_INCREMENT PRIMARY KEY,
  submission_id INT NOT NULL,
  version_number INT NOT NULL DEFAULT 1,
  evaluator_id INT DEFAULT NULL,
  marks INT DEFAULT NULL,
  max_marks INT NOT NULL DEFAULT 100,
  status ENUM('evaluated', 'incomplete', 'needs_resubmission') NOT NULL,
  feedback TEXT DEFAULT NULL,
  incomplete_reason TEXT DEFAULT NULL,
  evaluated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  INDEX idx_eval_hist_submission (submission_id, evaluated_at),
  INDEX idx_eval_hist_evaluator (evaluator_id),

  CONSTRAINT fk_eval_hist_submission
    FOREIGN KEY (submission_id) REFERENCES assignment_submissions (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_eval_hist_evaluator
    FOREIGN KEY (evaluator_id) REFERENCES users (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
