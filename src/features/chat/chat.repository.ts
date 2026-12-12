import { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '@/lib/db/pool';
import { withTransaction } from '@/lib/db/transaction';
import { ensureCourseStandardsSchema } from '@/features/courses/course.schema';
import { OFFICIAL_COURSE_CODES } from '@/lib/courses/official-courses';
import {
  ChatBlockedUserItem,
  ChatCourseSummary,
  ChatMessageItem,
  ChatMessageType,
  ChatModerationLogItem,
  ChatReactionSummary,
  ChatReportItem,
  ChatReportReason,
  ChatReportStatus,
  ChatRoom,
  UserRole,
} from '@/types';
import { ensureChatSchema } from './chat.schema';

interface RawMessageRow extends RowDataPacket {
  id: number;
  room_id: number;
  course_id: number;
  sender_id: number;
  sender_name: string;
  sender_role: UserRole;
  sender_avatar_url: string | null;
  parent_message_id: number | null;
  parent_sender_id: number | null;
  parent_sender_name: string | null;
  parent_content: string | null;
  parent_is_deleted: number | boolean | null;
  message_type: ChatMessageType;
  content: string;
  code_language: string | null;
  code_snippet: string | null;
  resource_url: string | null;
  is_edited: number | boolean;
  edited_at: string | null;
  is_deleted: number | boolean;
  is_pinned: number | boolean;
  pinned_by: number | null;
  pinned_at: string | null;
  is_accepted_solution: number | boolean;
  accepted_by: number | null;
  accepted_by_name: string | null;
  accepted_at: string | null;
  is_verified_solution: number | boolean;
  verified_by: number | null;
  verified_by_name: string | null;
  verified_at: string | null;
  created_at: string;
  updated_at: string;
}

const MESSAGE_SELECT_SQL = `
  SELECT
    m.id, m.room_id, m.course_id, m.sender_id,
    u.full_name AS sender_name, u.role AS sender_role, u.avatar_url AS sender_avatar_url,
    m.parent_message_id,
    pm.sender_id AS parent_sender_id,
    pu.full_name AS parent_sender_name,
    pm.content AS parent_content,
    pm.is_deleted AS parent_is_deleted,
    m.message_type, m.content, m.code_language, m.code_snippet, m.resource_url,
    m.is_edited, m.edited_at, m.is_deleted, m.is_pinned, m.pinned_by, m.pinned_at,
    m.is_accepted_solution, m.accepted_by, acc.full_name AS accepted_by_name, m.accepted_at,
    m.is_verified_solution, m.verified_by, ver.full_name AS verified_by_name, m.verified_at,
    m.created_at, m.updated_at
  FROM chat_messages m
  JOIN users u ON m.sender_id = u.id
  LEFT JOIN chat_messages pm ON m.parent_message_id = pm.id
  LEFT JOIN users pu ON pm.sender_id = pu.id
  LEFT JOIN users acc ON m.accepted_by = acc.id
  LEFT JOIN users ver ON m.verified_by = ver.id
`;

async function hydrateMessages(
  rawRows: RawMessageRow[],
  currentUserId: number
): Promise<ChatMessageItem[]> {
  if (rawRows.length === 0) return [];

  const msgIds = rawRows.map((r) => r.id);
  const placeholders = msgIds.map(() => '?').join(', ');

  const [reactionRows] = await pool.query<RowDataPacket[]>(
    `SELECT message_id, emoji,
       COUNT(*) AS cnt,
       MAX(CASE WHEN user_id = ? THEN 1 ELSE 0 END) AS reacted_by_me
     FROM chat_message_reactions
     WHERE message_id IN (${placeholders})
     GROUP BY message_id, emoji
     ORDER BY MIN(id) ASC`,
    [currentUserId, ...msgIds]
  );

  const reactionMap = new Map<number, ChatReactionSummary[]>();
  for (const rr of reactionRows as Array<{
    message_id: number;
    emoji: string;
    cnt: number;
    reacted_by_me: number;
  }>) {
    const list = reactionMap.get(rr.message_id) || [];
    list.push({
      emoji: rr.emoji,
      count: Number(rr.cnt),
      reacted_by_me: Boolean(rr.reacted_by_me),
    });
    reactionMap.set(rr.message_id, list);
  }

  return rawRows.map((row) => {
    const isDeleted = Boolean(row.is_deleted);
    return {
      id: row.id,
      room_id: row.room_id,
      course_id: row.course_id,
      sender_id: row.sender_id,
      sender_name: row.sender_name,
      sender_role: row.sender_role,
      sender_avatar_url: row.sender_avatar_url,
      parent_message_id: row.parent_message_id,
      parent_sender_id: row.parent_sender_id,
      reply_preview: row.parent_message_id
        ? {
            id: row.parent_message_id,
            sender_name: row.parent_sender_name || 'Member',
            content: Boolean(row.parent_is_deleted)
              ? 'Original message was deleted'
              : (row.parent_content || '').slice(0, 140),
            is_deleted: Boolean(row.parent_is_deleted),
          }
        : null,
      message_type: row.message_type,
      content: isDeleted ? 'This message was deleted.' : row.content,
      code_language: isDeleted ? null : row.code_language,
      code_snippet: isDeleted ? null : row.code_snippet,
      resource_url: isDeleted ? null : row.resource_url,
      is_edited: Boolean(row.is_edited),
      edited_at: row.edited_at,
      is_deleted: isDeleted,
      is_pinned: isDeleted ? false : Boolean(row.is_pinned),
      pinned_by: isDeleted ? null : row.pinned_by,
      pinned_at: isDeleted ? null : row.pinned_at,
      is_accepted_solution: isDeleted
        ? false
        : Boolean(row.is_accepted_solution),
      accepted_by: isDeleted ? null : row.accepted_by,
      accepted_by_name: isDeleted ? null : row.accepted_by_name,
      accepted_at: isDeleted ? null : row.accepted_at,
      is_verified_solution: isDeleted
        ? false
        : Boolean(row.is_verified_solution),
      verified_by: isDeleted ? null : row.verified_by,
      verified_by_name: isDeleted ? null : row.verified_by_name,
      verified_at: isDeleted ? null : row.verified_at,
      reactions: isDeleted ? [] : reactionMap.get(row.id) || [],
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  });
}

export const chatRepository = {
  async getOrCreateRoom(courseId: number): Promise<ChatRoom> {
    await ensureChatSchema();
    await pool.query('INSERT IGNORE INTO chat_rooms (course_id) VALUES (?)', [
      courseId,
    ]);
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT * FROM chat_rooms WHERE course_id = ?',
      [courseId]
    );
    return rows[0] as ChatRoom;
  },

  async getCoursesSummary(
    userId: number,
    role: UserRole
  ): Promise<ChatCourseSummary[]> {
    await ensureChatSchema();
    await ensureCourseStandardsSchema();

    const codePlaceholders = OFFICIAL_COURSE_CODES.map(() => '?').join(', ');
    const teacherPredicate =
      '(c.teacher_id = ? OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = ?))';

    const whereClause =
      role === 'teacher'
        ? `WHERE c.course_code IN (${codePlaceholders}) AND ${teacherPredicate}`
        : `WHERE c.course_code IN (${codePlaceholders})`;

    const membershipJoin =
      role === 'student'
        ? 'JOIN course_enrollments ce ON ce.course_id = c.id AND ce.student_id = ?'
        : '';

    const params: unknown[] = [userId, userId, userId, userId];
    if (role === 'student') {
      params.push(userId, ...OFFICIAL_COURSE_CODES);
    } else {
      params.push(...OFFICIAL_COURSE_CODES, userId, userId);
    }

    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT
        c.id AS course_id,
        cr.id AS room_id,
        c.title,
        c.course_code,
        c.category,
        c.thumbnail_url,
        c.teacher_id,
        tu.full_name AS teacher_name,
        ((SELECT COUNT(*) FROM course_enrollments ce2 WHERE ce2.course_id = c.id) + 1) AS member_count,
        (SELECT COUNT(*) FROM chat_message_reads cmr2
         WHERE cmr2.room_id = cr.id AND cmr2.last_seen_at >= (NOW() - INTERVAL 2 MINUTE)) AS online_count,
        (SELECT COUNT(*) FROM chat_messages cm_un
         WHERE cm_un.room_id = cr.id
           AND cm_un.is_deleted = 0
           AND cm_un.sender_id <> ?
           AND cm_un.id > COALESCE((SELECT last_read_message_id FROM chat_message_reads WHERE room_id = cr.id AND user_id = ?), 0)
        ) AS unread_count,
        lm.id AS last_message_id,
        CASE
          WHEN lm.id IS NULL THEN NULL
          WHEN lm.is_deleted = 1 THEN 'Message deleted'
          WHEN lm.message_type = 'code' AND (lm.content IS NULL OR lm.content = '') THEN CONCAT('[Code] ', COALESCE(lm.code_language, 'snippet'))
          ELSE LEFT(lm.content, 120)
        END AS last_message_preview,
        lmu.full_name AS last_message_sender,
        lm.created_at AS last_message_at,
        (SELECT COUNT(*) FROM chat_blocked_users cbu WHERE cbu.course_id = c.id AND cbu.student_id = ? AND cbu.is_active = 1) AS is_blocked_cnt,
        (SELECT cbu2.reason FROM chat_blocked_users cbu2 WHERE cbu2.course_id = c.id AND cbu2.student_id = ? AND cbu2.is_active = 1 ORDER BY cbu2.blocked_at DESC LIMIT 1) AS block_reason,
        (SELECT COUNT(*) FROM chat_message_reports r WHERE r.course_id = c.id AND r.status IN ('pending', 'under_review')) AS pending_reports_count
       FROM courses c
       JOIN users tu ON c.teacher_id = tu.id
       ${membershipJoin}
       LEFT JOIN chat_rooms cr ON cr.course_id = c.id
       LEFT JOIN chat_messages lm ON lm.id = (
         SELECT MAX(id) FROM chat_messages WHERE room_id = cr.id
       )
       LEFT JOIN users lmu ON lm.sender_id = lmu.id
       ${whereClause}
       ORDER BY COALESCE(lm.created_at, c.created_at) DESC, c.id ASC`,
      params
    );

    return (rows as Array<Record<string, unknown>>).map((r) => ({
      course_id: Number(r.course_id),
      room_id: r.room_id ? Number(r.room_id) : null,
      title: String(r.title),
      course_code: String(r.course_code),
      category: r.category ? String(r.category) : null,
      thumbnail_url: r.thumbnail_url ? String(r.thumbnail_url) : null,
      teacher_id: Number(r.teacher_id),
      teacher_name: String(r.teacher_name),
      member_count: Number(r.member_count || 1),
      online_count: Number(r.online_count || 0),
      unread_count: Number(r.unread_count || 0),
      last_message_id: r.last_message_id ? Number(r.last_message_id) : null,
      last_message_preview: r.last_message_preview
        ? String(r.last_message_preview)
        : null,
      last_message_sender: r.last_message_sender
        ? String(r.last_message_sender)
        : null,
      last_message_at: r.last_message_at ? String(r.last_message_at) : null,
      is_blocked: Number(r.is_blocked_cnt || 0) > 0,
      block_reason: r.block_reason ? String(r.block_reason) : null,
      pending_reports_count:
        role === 'teacher' ? Number(r.pending_reports_count || 0) : undefined,
    }));
  },

  async getMessageById(
    messageId: number,
    currentUserId: number
  ): Promise<ChatMessageItem | null> {
    await ensureChatSchema();
    const [rows] = await pool.query<RawMessageRow[]>(
      `${MESSAGE_SELECT_SQL} WHERE m.id = ?`,
      [messageId]
    );
    if (rows.length === 0) return null;
    const hydrated = await hydrateMessages(rows, currentUserId);
    return hydrated[0] ?? null;
  },

  async getRoomMessages(
    roomId: number,
    currentUserId: number,
    options: { limit?: number; beforeId?: number; afterId?: number } = {}
  ): Promise<{ messages: ChatMessageItem[]; hasMore: boolean }> {
    await ensureChatSchema();
    const limit = Math.min(100, Math.max(1, Number(options.limit) || 40));

    if (options.afterId) {
      const [rows] = await pool.query<RawMessageRow[]>(
        `${MESSAGE_SELECT_SQL}
         WHERE m.room_id = ? AND m.id > ?
         ORDER BY m.id ASC
         LIMIT ?`,
        [roomId, options.afterId, limit]
      );
      const hydrated = await hydrateMessages(rows, currentUserId);
      return { messages: hydrated, hasMore: false };
    }

    const params: unknown[] = [roomId];
    let beforeSql = '';
    if (options.beforeId) {
      beforeSql = ' AND m.id < ?';
      params.push(options.beforeId);
    }
    params.push(limit + 1);

    const [rows] = await pool.query<RawMessageRow[]>(
      `${MESSAGE_SELECT_SQL}
       WHERE m.room_id = ?${beforeSql}
       ORDER BY m.id DESC
       LIMIT ?`,
      params
    );

    const hasMore = rows.length > limit;
    const sliced = hasMore ? rows.slice(0, limit) : rows;
    sliced.reverse();
    const hydrated = await hydrateMessages(sliced, currentUserId);
    return { messages: hydrated, hasMore };
  },

  async getPinnedMessages(
    roomId: number,
    currentUserId: number
  ): Promise<ChatMessageItem[]> {
    await ensureChatSchema();
    const [rows] = await pool.query<RawMessageRow[]>(
      `${MESSAGE_SELECT_SQL}
       WHERE m.room_id = ? AND m.is_pinned = 1 AND m.is_deleted = 0
       ORDER BY m.pinned_at DESC, m.id DESC
       LIMIT 10`,
      [roomId]
    );
    return hydrateMessages(rows, currentUserId);
  },

  async searchRoomMessages(
    roomId: number,
    currentUserId: number,
    query: string,
    limit = 30
  ): Promise<ChatMessageItem[]> {
    await ensureChatSchema();
    const term = `%${query.trim()}%`;
    const [rows] = await pool.query<RawMessageRow[]>(
      `${MESSAGE_SELECT_SQL}
       WHERE m.room_id = ?
         AND m.is_deleted = 0
         AND (m.content LIKE ? OR m.code_snippet LIKE ? OR u.full_name LIKE ?)
       ORDER BY m.id DESC
       LIMIT ?`,
      [roomId, term, term, term, Math.min(50, Math.max(1, limit))]
    );
    return hydrateMessages(rows, currentUserId);
  },

  async createMessage(data: {
    roomId: number;
    courseId: number;
    senderId: number;
    parentMessageId?: number | null;
    messageType: ChatMessageType;
    content: string;
    codeLanguage?: string | null;
    codeSnippet?: string | null;
    resourceUrl?: string | null;
  }): Promise<ChatMessageItem> {
    await ensureChatSchema();
    const [res] = await pool.query<ResultSetHeader>(
      `INSERT INTO chat_messages
       (room_id, course_id, sender_id, parent_message_id, message_type, content, code_language, code_snippet, resource_url)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.roomId,
        data.courseId,
        data.senderId,
        data.parentMessageId || null,
        data.messageType,
        data.content,
        data.codeLanguage || null,
        data.codeSnippet || null,
        data.resourceUrl || null,
      ]
    );
    await this.markRoomRead(data.roomId, data.senderId, res.insertId);
    return (await this.getMessageById(res.insertId, data.senderId))!;
  },

  async updateMessage(
    messageId: number,
    userId: number,
    data: {
      content: string;
      codeLanguage?: string | null;
      codeSnippet?: string | null;
      resourceUrl?: string | null;
    }
  ): Promise<ChatMessageItem | null> {
    await ensureChatSchema();
    await pool.query(
      `UPDATE chat_messages
       SET content = ?,
           code_language = ?,
           code_snippet = ?,
           resource_url = ?,
           is_edited = 1,
           edited_at = NOW(),
           updated_at = NOW()
       WHERE id = ?`,
      [
        data.content,
        data.codeLanguage ?? null,
        data.codeSnippet ?? null,
        data.resourceUrl ?? null,
        messageId,
      ]
    );
    return this.getMessageById(messageId, userId);
  },

  async softDeleteMessage(
    messageId: number,
    deletedBy: number
  ): Promise<ChatMessageItem | null> {
    await ensureChatSchema();
    await pool.query(
      `UPDATE chat_messages
       SET is_deleted = 1,
           is_pinned = 0,
           deleted_by = ?,
           deleted_at = NOW(),
           updated_at = NOW()
       WHERE id = ?`,
      [deletedBy, messageId]
    );
    return this.getMessageById(messageId, deletedBy);
  },

  async setMessagePinned(
    messageId: number,
    pinned: boolean,
    actorId: number
  ): Promise<ChatMessageItem | null> {
    await ensureChatSchema();
    await pool.query(
      `UPDATE chat_messages
       SET is_pinned = ?,
           pinned_by = ?,
           pinned_at = ?,
           updated_at = NOW()
       WHERE id = ?`,
      [pinned ? 1 : 0, pinned ? actorId : null, pinned ? new Date() : null, messageId]
    );
    return this.getMessageById(messageId, actorId);
  },

  async setMessageAcceptedSolution(
    messageId: number,
    accepted: boolean,
    actorId: number
  ): Promise<ChatMessageItem | null> {
    await ensureChatSchema();
    await pool.query(
      `UPDATE chat_messages
       SET is_accepted_solution = ?,
           accepted_by = ?,
           accepted_at = ?,
           updated_at = NOW()
       WHERE id = ?`,
      [
        accepted ? 1 : 0,
        accepted ? actorId : null,
        accepted ? new Date() : null,
        messageId,
      ]
    );
    return this.getMessageById(messageId, actorId);
  },

  async setMessageVerifiedSolution(
    messageId: number,
    verified: boolean,
    actorId: number
  ): Promise<ChatMessageItem | null> {
    await ensureChatSchema();
    await pool.query(
      `UPDATE chat_messages
       SET is_verified_solution = ?,
           verified_by = ?,
           verified_at = ?,
           updated_at = NOW()
       WHERE id = ?`,
      [
        verified ? 1 : 0,
        verified ? actorId : null,
        verified ? new Date() : null,
        messageId,
      ]
    );
    return this.getMessageById(messageId, actorId);
  },

  async addReaction(
    messageId: number,
    userId: number,
    emoji: string
  ): Promise<void> {
    await ensureChatSchema();
    await pool.query(
      'INSERT IGNORE INTO chat_message_reactions (message_id, user_id, emoji) VALUES (?, ?, ?)',
      [messageId, userId, emoji]
    );
  },

  async removeReaction(
    messageId: number,
    userId: number,
    emoji?: string
  ): Promise<void> {
    await ensureChatSchema();
    if (emoji) {
      await pool.query(
        'DELETE FROM chat_message_reactions WHERE message_id = ? AND user_id = ? AND emoji = ?',
        [messageId, userId, emoji]
      );
    } else {
      await pool.query(
        'DELETE FROM chat_message_reactions WHERE message_id = ? AND user_id = ?',
        [messageId, userId]
      );
    }
  },

  async markRoomRead(
    roomId: number,
    userId: number,
    lastReadMessageId?: number | null
  ): Promise<void> {
    await ensureChatSchema();
    let effectiveId = lastReadMessageId ?? null;
    if (!effectiveId) {
      const [maxRows] = await pool.query<RowDataPacket[]>(
        'SELECT COALESCE(MAX(id), 0) AS max_id FROM chat_messages WHERE room_id = ?',
        [roomId]
      );
      const maxId = Number((maxRows[0] as { max_id: number })?.max_id ?? 0);
      effectiveId = maxId > 0 ? maxId : null;
    }

    await pool.query(
      `INSERT INTO chat_message_reads (room_id, user_id, last_read_message_id, last_seen_at)
       VALUES (?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE
         last_read_message_id = GREATEST(COALESCE(last_read_message_id, 0), COALESCE(VALUES(last_read_message_id), 0)),
         last_seen_at = NOW()`,
      [roomId, userId, effectiveId]
    );
  },

  async touchPresence(roomId: number, userId: number): Promise<number> {
    await ensureChatSchema();
    await pool.query(
      `INSERT INTO chat_message_reads (room_id, user_id, last_seen_at)
       VALUES (?, ?, NOW())
       ON DUPLICATE KEY UPDATE last_seen_at = NOW()`,
      [roomId, userId]
    );
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS cnt FROM chat_message_reads
       WHERE room_id = ? AND last_seen_at >= (NOW() - INTERVAL 2 MINUTE)`,
      [roomId]
    );
    return Number((rows[0] as { cnt: number })?.cnt ?? 1);
  },

  async getCourseMembersCount(courseId: number): Promise<number> {
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT COUNT(*) AS cnt FROM course_enrollments WHERE course_id = ?',
      [courseId]
    );
    return Number((rows[0] as { cnt: number })?.cnt ?? 0) + 1;
  },

  async createReport(data: {
    messageId: number;
    courseId: number;
    reporterId: number;
    reason: ChatReportReason;
    description?: string | null;
  }): Promise<number> {
    await ensureChatSchema();
    const [res] = await pool.query<ResultSetHeader>(
      `INSERT INTO chat_message_reports (message_id, course_id, reporter_id, reason, description)
       VALUES (?, ?, ?, ?, ?)`,
      [
        data.messageId,
        data.courseId,
        data.reporterId,
        data.reason,
        data.description || null,
      ]
    );
    return res.insertId;
  },

  async getReportById(reportId: number): Promise<ChatReportItem | null> {
    await ensureChatSchema();
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT r.*,
        c.course_code, c.title AS course_title,
        rep.full_name AS reporter_name,
        m.sender_id,
        snd.full_name AS sender_name,
        m.content AS message_content,
        m.is_deleted AS message_is_deleted,
        rev.full_name AS reviewer_name
       FROM chat_message_reports r
       JOIN courses c ON r.course_id = c.id
       JOIN chat_messages m ON r.message_id = m.id
       JOIN users rep ON r.reporter_id = rep.id
       JOIN users snd ON m.sender_id = snd.id
       LEFT JOIN users rev ON r.reviewed_by = rev.id
       WHERE r.id = ?`,
      [reportId]
    );
    return (rows[0] as ChatReportItem | undefined) ?? null;
  },

  async getReportsForTeacher(
    teacherId: number,
    options: { courseId?: number; status?: string } = {}
  ): Promise<ChatReportItem[]> {
    await ensureChatSchema();
    await ensureCourseStandardsSchema();
    let where =
      'WHERE (c.teacher_id = ? OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = ?))';
    const params: unknown[] = [teacherId, teacherId];
    if (options.courseId) {
      where += ' AND r.course_id = ?';
      params.push(options.courseId);
    }
    if (options.status && options.status !== 'all') {
      where += ' AND r.status = ?';
      params.push(options.status);
    }

    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT r.*,
        c.course_code, c.title AS course_title,
        rep.full_name AS reporter_name,
        m.sender_id,
        snd.full_name AS sender_name,
        m.content AS message_content,
        m.is_deleted AS message_is_deleted,
        rev.full_name AS reviewer_name
       FROM chat_message_reports r
       JOIN courses c ON r.course_id = c.id
       JOIN chat_messages m ON r.message_id = m.id
       JOIN users rep ON r.reporter_id = rep.id
       JOIN users snd ON m.sender_id = snd.id
       LEFT JOIN users rev ON r.reviewed_by = rev.id
       ${where}
       ORDER BY FIELD(r.status, 'pending', 'under_review', 'resolved', 'rejected'), r.created_at DESC
       LIMIT 100`,
      params
    );
    return rows as ChatReportItem[];
  },

  async updateReportWithOptionalActions(data: {
    reportId: number;
    courseId: number;
    messageId: number;
    senderId: number;
    reviewerId: number;
    status: Exclude<ChatReportStatus, 'pending'>;
    resolutionNote?: string | null;
    deleteMessage?: boolean;
    blockStudent?: boolean;
    blockReason?: string | null;
  }): Promise<ChatReportItem> {
    await ensureChatSchema();

    return withTransaction(async (connection) => {
      await connection.query(
        `UPDATE chat_message_reports
         SET status = ?,
             reviewed_by = ?,
             resolution_note = ?,
             reviewed_at = NOW()
         WHERE id = ?`,
        [data.status, data.reviewerId, data.resolutionNote || null, data.reportId]
      );

      if (data.deleteMessage) {
        await connection.query(
          `UPDATE chat_messages
           SET is_deleted = 1, is_pinned = 0, deleted_by = ?, deleted_at = NOW(), updated_at = NOW()
           WHERE id = ?`,
          [data.reviewerId, data.messageId]
        );
        await connection.query(
          `INSERT INTO chat_moderation_logs (course_id, actor_id, target_user_id, message_id, action, details)
           VALUES (?, ?, ?, ?, 'message_deleted', ?)`,
          [
            data.courseId,
            data.reviewerId,
            data.senderId,
            data.messageId,
            data.resolutionNote || 'Deleted via report review',
          ]
        );
      }

      if (data.blockStudent) {
        const [activeRows] = await connection.query<RowDataPacket[]>(
          'SELECT id FROM chat_blocked_users WHERE course_id = ? AND student_id = ? AND is_active = 1',
          [data.courseId, data.senderId]
        );
        if (activeRows.length === 0) {
          const reason =
            data.blockReason?.trim() ||
            data.resolutionNote?.trim() ||
            'Blocked after reported message review';
          await connection.query(
            `INSERT INTO chat_blocked_users (course_id, student_id, teacher_id, reason, is_active)
             VALUES (?, ?, ?, ?, 1)`,
            [data.courseId, data.senderId, data.reviewerId, reason]
          );
          await connection.query(
            `INSERT INTO chat_moderation_logs (course_id, actor_id, target_user_id, message_id, action, details)
             VALUES (?, ?, ?, ?, 'user_blocked', ?)`,
            [data.courseId, data.reviewerId, data.senderId, data.messageId, reason]
          );
        }
      }

      await connection.query(
        `INSERT INTO chat_moderation_logs (course_id, actor_id, target_user_id, message_id, action, details)
         VALUES (?, ?, ?, ?, 'report_updated', ?)`,
        [
          data.courseId,
          data.reviewerId,
          data.senderId,
          data.messageId,
          `Status updated to ${data.status}${
            data.resolutionNote ? `: ${data.resolutionNote}` : ''
          }`,
        ]
      );

      return (await this.getReportById(data.reportId))!;
    });
  },

  async blockStudent(data: {
    courseId: number;
    studentId: number;
    teacherId: number;
    reason: string;
  }): Promise<ChatBlockedUserItem> {
    await ensureChatSchema();

    return withTransaction(async (connection) => {
      const [res] = await connection.query<ResultSetHeader>(
        `INSERT INTO chat_blocked_users (course_id, student_id, teacher_id, reason, is_active)
         VALUES (?, ?, ?, ?, 1)`,
        [data.courseId, data.studentId, data.teacherId, data.reason]
      );

      await connection.query(
        `INSERT INTO chat_moderation_logs (course_id, actor_id, target_user_id, action, details)
         VALUES (?, ?, ?, 'user_blocked', ?)`,
        [data.courseId, data.teacherId, data.studentId, data.reason]
      );

      const [rows] = await connection.query<RowDataPacket[]>(
        `SELECT b.*, c.course_code, c.title AS course_title,
          stu.full_name AS student_name, stu.email AS student_email,
          tch.full_name AS teacher_name
         FROM chat_blocked_users b
         JOIN courses c ON b.course_id = c.id
         JOIN users stu ON b.student_id = stu.id
         LEFT JOIN users tch ON b.teacher_id = tch.id
         WHERE b.id = ?`,
        [res.insertId]
      );
      return rows[0] as ChatBlockedUserItem;
    });
  },

  async getBlockById(blockId: number): Promise<ChatBlockedUserItem | null> {
    await ensureChatSchema();
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT b.*, c.course_code, c.title AS course_title,
        stu.full_name AS student_name, stu.email AS student_email,
        tch.full_name AS teacher_name
       FROM chat_blocked_users b
       JOIN courses c ON b.course_id = c.id
       JOIN users stu ON b.student_id = stu.id
       LEFT JOIN users tch ON b.teacher_id = tch.id
       WHERE b.id = ?`,
      [blockId]
    );
    return (rows[0] as ChatBlockedUserItem | undefined) ?? null;
  },

  async unblockStudentById(
    blockId: number,
    courseId: number,
    studentId: number,
    teacherId: number
  ): Promise<ChatBlockedUserItem> {
    await ensureChatSchema();

    return withTransaction(async (connection) => {
      await connection.query(
        `UPDATE chat_blocked_users
         SET is_active = 0, unblocked_at = NOW(), unblocked_by = ?
         WHERE id = ?`,
        [teacherId, blockId]
      );
      await connection.query(
        `INSERT INTO chat_moderation_logs (course_id, actor_id, target_user_id, action, details)
         VALUES (?, ?, ?, 'user_unblocked', 'Unblocked from course community chat')`,
        [courseId, teacherId, studentId]
      );
      return (await this.getBlockById(blockId))!;
    });
  },

  async getBlockedUsersForTeacher(
    teacherId: number,
    courseId?: number,
    includeHistory = false
  ): Promise<ChatBlockedUserItem[]> {
    await ensureChatSchema();
    await ensureCourseStandardsSchema();
    let where =
      'WHERE (c.teacher_id = ? OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = ?))';
    const params: unknown[] = [teacherId, teacherId];
    if (courseId) {
      where += ' AND b.course_id = ?';
      params.push(courseId);
    }
    if (!includeHistory) {
      where += ' AND b.is_active = 1';
    }

    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT b.*, c.course_code, c.title AS course_title,
        stu.full_name AS student_name, stu.email AS student_email,
        tch.full_name AS teacher_name
       FROM chat_blocked_users b
       JOIN courses c ON b.course_id = c.id
       JOIN users stu ON b.student_id = stu.id
       LEFT JOIN users tch ON b.teacher_id = tch.id
       ${where}
       ORDER BY b.is_active DESC, b.blocked_at DESC
       LIMIT 100`,
      params
    );
    return rows as ChatBlockedUserItem[];
  },

  async createModerationLog(data: {
    courseId: number;
    actorId?: number | null;
    targetUserId?: number | null;
    messageId?: number | null;
    action: string;
    details?: string | null;
  }): Promise<void> {
    await ensureChatSchema();
    await pool.query(
      `INSERT INTO chat_moderation_logs (course_id, actor_id, target_user_id, message_id, action, details)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        data.courseId,
        data.actorId ?? null,
        data.targetUserId ?? null,
        data.messageId ?? null,
        data.action,
        data.details ?? null,
      ]
    );
  },

  async getModerationLogsForTeacher(
    teacherId: number,
    courseId?: number
  ): Promise<ChatModerationLogItem[]> {
    await ensureChatSchema();
    await ensureCourseStandardsSchema();
    let where =
      'WHERE (c.teacher_id = ? OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = ?))';
    const params: unknown[] = [teacherId, teacherId];
    if (courseId) {
      where += ' AND l.course_id = ?';
      params.push(courseId);
    }

    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT l.*, a.full_name AS actor_name, t.full_name AS target_user_name
       FROM chat_moderation_logs l
       JOIN courses c ON l.course_id = c.id
       LEFT JOIN users a ON l.actor_id = a.id
       LEFT JOIN users t ON l.target_user_id = t.id
       ${where}
       ORDER BY l.created_at DESC, l.id DESC
       LIMIT 100`,
      params
    );
    return rows as ChatModerationLogItem[];
  },
};
