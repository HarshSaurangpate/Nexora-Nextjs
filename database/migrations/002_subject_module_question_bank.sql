-- ============================================================================
-- Migration 002: Subject-wise (Module Syllabus) Question Bank Support
-- Adds optional module_id foreign keys linking Question Bank sets, questions,
-- and quiz attempts to subjects stored in course_modules.
-- ============================================================================

ALTER TABLE question_sets
    ADD COLUMN module_id INT DEFAULT NULL AFTER course_id,
    ADD INDEX idx_qsets_module (module_id),
    ADD CONSTRAINT fk_qsets_module
        FOREIGN KEY (module_id) REFERENCES course_modules (id)
        ON DELETE SET NULL;

ALTER TABLE question_bank_questions
    ADD COLUMN module_id INT DEFAULT NULL AFTER course_id,
    ADD INDEX idx_qb_module (module_id),
    ADD CONSTRAINT fk_qb_module
        FOREIGN KEY (module_id) REFERENCES course_modules (id)
        ON DELETE SET NULL;

ALTER TABLE qb_quiz_attempts
    ADD COLUMN module_id INT DEFAULT NULL AFTER course_id,
    ADD INDEX idx_qb_attempts_module (module_id),
    ADD CONSTRAINT fk_qb_attempts_module
        FOREIGN KEY (module_id) REFERENCES course_modules (id)
        ON DELETE SET NULL;
