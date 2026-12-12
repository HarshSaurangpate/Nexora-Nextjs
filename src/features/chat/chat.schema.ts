import { RowDataPacket } from 'mysql2/promise';
import { pool } from '@/lib/db/pool';

declare global {
  var __edusphereChatSchemaReady: Promise<void> | undefined;
}

const CREATE_CHAT_TABLES_SQL: string[] = [
  `CREATE TABLE IF NOT EXISTS chat_rooms (
    id INT AUTO_INCREMENT PRIMARY KEY,
    course_id INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE INDEX idx_chat_rooms_course (course_id),
    CONSTRAINT fk_chat_rooms_course FOREIGN KEY (course_id) REFERENCES courses (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS chat_messages (
    id INT AUTO_INCREMENT PRIMARY KEY,
    room_id INT NOT NULL,
    course_id INT NOT NULL,
    sender_id INT NOT NULL,
    parent_message_id INT DEFAULT NULL,
    message_type ENUM('text', 'code', 'question', 'solution', 'resource', 'announcement') NOT NULL DEFAULT 'text',
    content TEXT NOT NULL,
    code_language VARCHAR(40) DEFAULT NULL,
    code_snippet TEXT DEFAULT NULL,
    resource_url VARCHAR(500) DEFAULT NULL,
    is_edited BOOLEAN NOT NULL DEFAULT FALSE,
    edited_at DATETIME DEFAULT NULL,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_by INT DEFAULT NULL,
    deleted_at DATETIME DEFAULT NULL,
    is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
    pinned_by INT DEFAULT NULL,
    pinned_at DATETIME DEFAULT NULL,
    is_accepted_solution BOOLEAN NOT NULL DEFAULT FALSE,
    accepted_by INT DEFAULT NULL,
    accepted_at DATETIME DEFAULT NULL,
    is_verified_solution BOOLEAN NOT NULL DEFAULT FALSE,
    verified_by INT DEFAULT NULL,
    verified_at DATETIME DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_chat_msg_room_id (room_id, id),
    INDEX idx_chat_msg_course_created (course_id, created_at),
    INDEX idx_chat_msg_sender (sender_id),
    INDEX idx_chat_msg_parent (parent_message_id),
    INDEX idx_chat_msg_pinned (room_id, is_pinned),
    CONSTRAINT fk_chat_msg_room FOREIGN KEY (room_id) REFERENCES chat_rooms (id) ON DELETE CASCADE,
    CONSTRAINT fk_chat_msg_course FOREIGN KEY (course_id) REFERENCES courses (id) ON DELETE CASCADE,
    CONSTRAINT fk_chat_msg_sender FOREIGN KEY (sender_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT fk_chat_msg_parent FOREIGN KEY (parent_message_id) REFERENCES chat_messages (id) ON DELETE SET NULL,
    CONSTRAINT fk_chat_msg_deleted_by FOREIGN KEY (deleted_by) REFERENCES users (id) ON DELETE SET NULL,
    CONSTRAINT fk_chat_msg_pinned_by FOREIGN KEY (pinned_by) REFERENCES users (id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS chat_message_reactions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    message_id INT NOT NULL,
    user_id INT NOT NULL,
    emoji VARCHAR(16) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE INDEX idx_chat_reaction_unique (message_id, user_id, emoji),
    INDEX idx_chat_reaction_user (user_id),
    CONSTRAINT fk_chat_reaction_message FOREIGN KEY (message_id) REFERENCES chat_messages (id) ON DELETE CASCADE,
    CONSTRAINT fk_chat_reaction_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS chat_message_reports (
    id INT AUTO_INCREMENT PRIMARY KEY,
    message_id INT NOT NULL,
    course_id INT NOT NULL,
    reporter_id INT NOT NULL,
    reason ENUM('abusive_language', 'harassment', 'spam', 'inappropriate_content', 'misinformation', 'other') NOT NULL,
    description TEXT DEFAULT NULL,
    status ENUM('pending', 'under_review', 'resolved', 'rejected') NOT NULL DEFAULT 'pending',
    reviewed_by INT DEFAULT NULL,
    resolution_note TEXT DEFAULT NULL,
    reviewed_at DATETIME DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE INDEX idx_chat_report_unique (message_id, reporter_id),
    INDEX idx_chat_report_course_status (course_id, status),
    INDEX idx_chat_report_reporter (reporter_id),
    CONSTRAINT fk_chat_report_message FOREIGN KEY (message_id) REFERENCES chat_messages (id) ON DELETE CASCADE,
    CONSTRAINT fk_chat_report_course FOREIGN KEY (course_id) REFERENCES courses (id) ON DELETE CASCADE,
    CONSTRAINT fk_chat_report_reporter FOREIGN KEY (reporter_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT fk_chat_report_reviewer FOREIGN KEY (reviewed_by) REFERENCES users (id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS chat_blocked_users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    course_id INT NOT NULL,
    student_id INT NOT NULL,
    teacher_id INT DEFAULT NULL,
    reason TEXT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    blocked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    unblocked_at DATETIME DEFAULT NULL,
    unblocked_by INT DEFAULT NULL,
    INDEX idx_chat_block_lookup (course_id, student_id, is_active),
    INDEX idx_chat_block_student (student_id),
    CONSTRAINT fk_chat_block_course FOREIGN KEY (course_id) REFERENCES courses (id) ON DELETE CASCADE,
    CONSTRAINT fk_chat_block_student FOREIGN KEY (student_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT fk_chat_block_teacher FOREIGN KEY (teacher_id) REFERENCES users (id) ON DELETE SET NULL,
    CONSTRAINT fk_chat_block_unblocker FOREIGN KEY (unblocked_by) REFERENCES users (id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS chat_message_reads (
    id INT AUTO_INCREMENT PRIMARY KEY,
    room_id INT NOT NULL,
    user_id INT NOT NULL,
    last_read_message_id INT DEFAULT NULL,
    last_seen_at DATETIME DEFAULT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE INDEX idx_chat_read_unique (room_id, user_id),
    INDEX idx_chat_read_seen (room_id, last_seen_at),
    CONSTRAINT fk_chat_read_room FOREIGN KEY (room_id) REFERENCES chat_rooms (id) ON DELETE CASCADE,
    CONSTRAINT fk_chat_read_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT fk_chat_read_msg FOREIGN KEY (last_read_message_id) REFERENCES chat_messages (id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS chat_moderation_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    course_id INT NOT NULL,
    actor_id INT DEFAULT NULL,
    target_user_id INT DEFAULT NULL,
    message_id INT DEFAULT NULL,
    action VARCHAR(60) NOT NULL,
    details TEXT DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_chat_modlog_course (course_id, created_at),
    INDEX idx_chat_modlog_target (target_user_id),
    CONSTRAINT fk_chat_modlog_course FOREIGN KEY (course_id) REFERENCES courses (id) ON DELETE CASCADE,
    CONSTRAINT fk_chat_modlog_actor FOREIGN KEY (actor_id) REFERENCES users (id) ON DELETE SET NULL,
    CONSTRAINT fk_chat_modlog_target FOREIGN KEY (target_user_id) REFERENCES users (id) ON DELETE SET NULL,
    CONSTRAINT fk_chat_modlog_message FOREIGN KEY (message_id) REFERENCES chat_messages (id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

/**
 * Ensures Course Community Chat tables exist idempotently without modifying existing data.
 */
export async function ensureChatSchema(): Promise<void> {
  if (!globalThis.__edusphereChatSchemaReady) {
    globalThis.__edusphereChatSchemaReady = (async () => {
      for (const sql of CREATE_CHAT_TABLES_SQL) {
        await pool.query(sql);
      }

      // Additive column/enum upgrades for pre-existing installations
      const [colRows] = await pool.query<RowDataPacket[]>(
        `SELECT COLUMN_NAME, COLUMN_TYPE
         FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE()
           AND (
             (TABLE_NAME = 'chat_messages' AND COLUMN_NAME IN ('is_accepted_solution', 'is_verified_solution'))
             OR (TABLE_NAME = 'chat_message_reports' AND COLUMN_NAME = 'reason')
           )`
      );
      const colNames = new Set(
        colRows.map((r) => String(r.COLUMN_NAME))
      );
      if (!colNames.has('is_accepted_solution')) {
        await pool.query(
          `ALTER TABLE chat_messages
           ADD COLUMN is_accepted_solution BOOLEAN NOT NULL DEFAULT FALSE AFTER pinned_at,
           ADD COLUMN accepted_by INT DEFAULT NULL AFTER is_accepted_solution,
           ADD COLUMN accepted_at DATETIME DEFAULT NULL AFTER accepted_by,
           ADD COLUMN is_verified_solution BOOLEAN NOT NULL DEFAULT FALSE AFTER accepted_at,
           ADD COLUMN verified_by INT DEFAULT NULL AFTER is_verified_solution,
           ADD COLUMN verified_at DATETIME DEFAULT NULL AFTER verified_by`
        );
      }
      const reasonCol = colRows.find(
        (r) => String(r.COLUMN_NAME) === 'reason'
      );
      if (
        reasonCol &&
        !String(reasonCol.COLUMN_TYPE || '').includes('misinformation')
      ) {
        await pool.query(
          `ALTER TABLE chat_message_reports
           MODIFY COLUMN reason ENUM('abusive_language', 'harassment', 'spam', 'inappropriate_content', 'misinformation', 'other') NOT NULL`
        );
      }
    })().catch((err) => {
      globalThis.__edusphereChatSchemaReady = undefined;
      throw err;
    });
  }
  return globalThis.__edusphereChatSchemaReady;
}
