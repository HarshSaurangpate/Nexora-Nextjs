import { pool } from '@/lib/db/pool';
import {
  OFFICIAL_COURSE_CODES,
  OFFICIAL_COURSES,
} from '@/lib/courses/official-courses';

declare global {
  var __edusphereCourseStandardsReady: Promise<void> | undefined;
}

const CREATE_COURSE_TEACHERS_SQL = `
  CREATE TABLE IF NOT EXISTS course_teachers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    course_id INT NOT NULL,
    teacher_id INT NOT NULL,
    assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE INDEX idx_course_teacher_unique (course_id, teacher_id),
    INDEX idx_course_teachers_teacher (teacher_id),
    CONSTRAINT fk_course_teachers_course FOREIGN KEY (course_id) REFERENCES courses (id) ON DELETE CASCADE,
    CONSTRAINT fk_course_teachers_teacher FOREIGN KEY (teacher_id) REFERENCES users (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
`;

/**
 * Ensures `course_teachers`, canonical 8 PGCP course metadata, and shared `chat_rooms`
 * exist cleanly without altering existing course IDs or deleting historical records.
 */
export async function ensureCourseStandardsSchema(): Promise<void> {
  if (!globalThis.__edusphereCourseStandardsReady) {
    globalThis.__edusphereCourseStandardsReady = (async () => {
      await pool.query(CREATE_COURSE_TEACHERS_SQL);

      // Keep primary course owners mapped in course_teachers
      await pool.query(
        `INSERT IGNORE INTO course_teachers (course_id, teacher_id)
         SELECT c.id, c.teacher_id
         FROM courses c
         JOIN users u ON u.id = c.teacher_id
         WHERE u.role = 'teacher'`
      );

      // Preserve seeded teacher assignment for Prof. James Anderson if present
      await pool.query(
        `INSERT IGNORE INTO course_teachers (course_id, teacher_id)
         SELECT c.id, u.id
         FROM courses c
         JOIN users u ON u.email = 'james.anderson@edusphere.com' AND u.role = 'teacher'
         WHERE c.course_code IN ('PGCP-VLSI', 'PGCP-ESD', 'PGCP-BDA', 'PGCP-CSF')`
      );

      // Map instructor Harsh to the 8 official PGCP courses if present
      const codePlaceholders = OFFICIAL_COURSE_CODES.map(() => '?').join(', ');
      await pool.query(
        `INSERT IGNORE INTO course_teachers (course_id, teacher_id)
         SELECT c.id, u.id
         FROM courses c
         JOIN users u ON u.email = 'saurangpateharsh@gmail.com' AND u.role = 'teacher'
         WHERE c.course_code IN (${codePlaceholders})`,
        [...OFFICIAL_COURSE_CODES]
      );

      // Synchronize canonical title/category/thumbnail for the 8 official PGCP rows
      for (const spec of OFFICIAL_COURSES) {
        await pool.query(
          `UPDATE courses
           SET title = ?, category = ?, thumbnail_url = COALESCE(thumbnail_url, ?)
           WHERE course_code = ? AND (title <> ? OR COALESCE(category, '') <> ? OR thumbnail_url IS NULL)`,
          [
            spec.title,
            spec.category,
            spec.thumbnailUrl,
            spec.code,
            spec.title,
            spec.category,
          ]
        );
      }

      // Ensure 1 shared chat room exists for every official PGCP course
      await pool.query(
        `INSERT IGNORE INTO chat_rooms (course_id)
         SELECT c.id FROM courses c WHERE c.course_code IN (${codePlaceholders})`,
        [...OFFICIAL_COURSE_CODES]
      );
    })().catch((err) => {
      globalThis.__edusphereCourseStandardsReady = undefined;
      throw err;
    });
  }
  return globalThis.__edusphereCourseStandardsReady;
}
