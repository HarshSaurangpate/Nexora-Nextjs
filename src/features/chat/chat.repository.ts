import { DbExecutor, execute, pool, queryOne, queryRows } from '@/lib/db/pool';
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

interface RawMessageRow {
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
  currentUserId: number,
  executor: DbExecutor = pool
): Promise<ChatMessageItem[]> {
  if (rawRows.length === 0) return [];

  const msgIds = rawRows.map((r) => Number(r.id));

  const reactionRows = await queryRows<{
    message_id: number;
    emoji: string;
    cnt: number;
    reacted_by_me: number;
  }>(
    `SELECT message_id, emoji,
       COUNT(*)::int AS cnt,
       MAX(CASE WHEN user_id = $1 THEN 1 ELSE 0 END)::int AS reacted_by_me
     FROM chat_message_reactions
     WHERE message_id = ANY($2::int[])
     GROUP BY message_id, emoji
     ORDER BY MIN(id) ASC`,
    [currentUserId, msgIds],
    executor
  );

  const reactionMap = new Map<number, ChatReactionSummary[]>();
  for (const rr of reactionRows) {
    const list = reactionMap.get(Number(rr.message_id)) || [];
    list.push({
      emoji: rr.emoji,
      count: Number(rr.cnt),
      reacted_by_me: Boolean(rr.reacted_by_me),
    });
    reactionMap.set(Number(rr.message_id), list);
  }

  return rawRows.map((row) => {
    const isDeleted = Boolean(row.is_deleted);
    return {
      id: Number(row.id),
      room_id: Number(row.room_id),
      course_id: Number(row.course_id),
      sender_id: Number(row.sender_id),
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
      reactions: isDeleted ? [] : reactionMap.get(Number(row.id)) || [],
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  });
}

export const chatRepository = {
  async getOrCreateRoom(courseId: number): Promise<ChatRoom> {
    await ensureChatSchema();
    await execute(
      'INSERT INTO chat_rooms (course_id) VALUES ($1) ON CONFLICT (course_id) DO NOTHING',
      [courseId]
    );
    const room = await queryOne<ChatRoom>(
      'SELECT * FROM chat_rooms WHERE course_id = $1',
      [courseId]
    );
    return room!;
  },

  async getCoursesSummary(
    userId: number,
    role: UserRole
  ): Promise<ChatCourseSummary[]> {
    await ensureChatSchema();
    await ensureCourseStandardsSchema();

    const teacherPredicate =
      '(c.teacher_id = $1 OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = $1))';

    const whereClause =
      role === 'teacher'
        ? `WHERE c.course_code = ANY($2::text[]) AND ${teacherPredicate}`
        : 'WHERE c.course_code = ANY($2::text[])';

    const membershipJoin =
      role === 'student'
        ? 'JOIN course_enrollments ce ON ce.course_id = c.id AND ce.student_id = $1'
        : '';

    const rows = await queryRows<Record<string, unknown>>(
      `SELECT
        c.id AS course_id,
        cr.id AS room_id,
        c.title,
        c.course_code,
        c.category,
        c.thumbnail_url,
        c.teacher_id,
        tu.full_name AS teacher_name,
        ((SELECT COUNT(*)::int FROM course_enrollments ce2 WHERE ce2.course_id = c.id) + 1) AS member_count,
        (SELECT COUNT(*)::int FROM chat_message_reads cmr2
         WHERE cmr2.room_id = cr.id AND cmr2.last_seen_at >= (NOW() - INTERVAL '2 minutes')) AS online_count,
        (SELECT COUNT(*)::int FROM chat_messages cm_un
         WHERE cm_un.room_id = cr.id
           AND cm_un.is_deleted = FALSE
           AND cm_un.sender_id <> $1
           AND cm_un.id > COALESCE((SELECT last_read_message_id FROM chat_message_reads WHERE room_id = cr.id AND user_id = $1), 0)
        ) AS unread_count,
        lm.id AS last_message_id,
        CASE
          WHEN lm.id IS NULL THEN NULL
          WHEN lm.is_deleted = TRUE THEN 'Message deleted'
          WHEN lm.message_type = 'code' AND (lm.content IS NULL OR lm.content = '') THEN CONCAT('[Code] ', COALESCE(lm.code_language, 'snippet'))
          ELSE LEFT(lm.content, 120)
        END AS last_message_preview,
        lmu.full_name AS last_message_sender,
        lm.created_at AS last_message_at,
        (SELECT COUNT(*)::int FROM chat_blocked_users cbu WHERE cbu.course_id = c.id AND cbu.student_id = $1 AND cbu.is_active = TRUE) AS is_blocked_cnt,
        (SELECT cbu2.reason FROM chat_blocked_users cbu2 WHERE cbu2.course_id = c.id AND cbu2.student_id = $1 AND cbu2.is_active = TRUE ORDER BY cbu2.blocked_at DESC LIMIT 1) AS block_reason,
        (SELECT COUNT(*)::int FROM chat_message_reports r WHERE r.course_id = c.id AND r.status IN ('pending', 'under_review')) AS pending_reports_count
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
      [userId, [...OFFICIAL_COURSE_CODES]]
    );

    return rows.map((r) => ({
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
    currentUserId: number,
    executor: DbExecutor = pool
  ): Promise<ChatMessageItem | null> {
    await ensureChatSchema();
    const rows = await queryRows<RawMessageRow>(
      `${MESSAGE_SELECT_SQL} WHERE m.id = $1`,
      [messageId],
      executor
    );
    if (rows.length === 0) return null;
    const hydrated = await hydrateMessages(rows, currentUserId, executor);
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
      const rows = await queryRows<RawMessageRow>(
        `${MESSAGE_SELECT_SQL}
         WHERE m.room_id = $1 AND m.id > $2
         ORDER BY m.id ASC
         LIMIT $3`,
        [roomId, options.afterId, limit]
      );
      const hydrated = await hydrateMessages(rows, currentUserId);
      return { messages: hydrated, hasMore: false };
    }

    const params: unknown[] = [roomId];
    let beforeSql = '';
    if (options.beforeId) {
      params.push(options.beforeId);
      beforeSql = ` AND m.id < $${params.length}`;
    }
    params.push(limit + 1);

    const rows = await queryRows<RawMessageRow>(
      `${MESSAGE_SELECT_SQL}
       WHERE m.room_id = $1${beforeSql}
       ORDER BY m.id DESC
       LIMIT $${params.length}`,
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
    const rows = await queryRows<RawMessageRow>(
      `${MESSAGE_SELECT_SQL}
       WHERE m.room_id = $1 AND m.is_pinned = TRUE AND m.is_deleted = FALSE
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
    const rows = await queryRows<RawMessageRow>(
      `${MESSAGE_SELECT_SQL}
       WHERE m.room_id = $1
         AND m.is_deleted = FALSE
         AND (m.content ILIKE $2 OR m.code_snippet ILIKE $2 OR u.full_name ILIKE $2)
       ORDER BY m.id DESC
       LIMIT $3`,
      [roomId, term, Math.min(50, Math.max(1, limit))]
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
    const inserted = await queryOne<{ id: number }>(
      `INSERT INTO chat_messages
       (room_id, course_id, sender_id, parent_message_id, message_type, content, code_language, code_snippet, resource_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id`,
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
    const messageId = Number(inserted!.id);
    await this.markRoomRead(data.roomId, data.senderId, messageId);
    return (await this.getMessageById(messageId, data.senderId))!;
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
    await execute(
      `UPDATE chat_messages
       SET content = $1,
           code_language = $2,
           code_snippet = $3,
           resource_url = $4,
           is_edited = TRUE,
           edited_at = NOW(),
           updated_at = NOW()
       WHERE id = $5`,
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
    await execute(
      `UPDATE chat_messages
       SET is_deleted = TRUE,
           is_pinned = FALSE,
           deleted_by = $1,
           deleted_at = NOW(),
           updated_at = NOW()
       WHERE id = $2`,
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
    await execute(
      `UPDATE chat_messages
       SET is_pinned = $1,
           pinned_by = $2,
           pinned_at = $3,
           updated_at = NOW()
       WHERE id = $4`,
      [pinned, pinned ? actorId : null, pinned ? new Date() : null, messageId]
    );
    return this.getMessageById(messageId, actorId);
  },

  async setMessageAcceptedSolution(
    messageId: number,
    accepted: boolean,
    actorId: number
  ): Promise<ChatMessageItem | null> {
    await ensureChatSchema();
    await execute(
      `UPDATE chat_messages
       SET is_accepted_solution = $1,
           accepted_by = $2,
           accepted_at = $3,
           updated_at = NOW()
       WHERE id = $4`,
      [
        accepted,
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
    await execute(
      `UPDATE chat_messages
       SET is_verified_solution = $1,
           verified_by = $2,
           verified_at = $3,
           updated_at = NOW()
       WHERE id = $4`,
      [
        verified,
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
    await execute(
      `INSERT INTO chat_message_reactions (message_id, user_id, emoji)
       VALUES ($1, $2, $3)
       ON CONFLICT (message_id, user_id, emoji) DO NOTHING`,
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
      await execute(
        'DELETE FROM chat_message_reactions WHERE message_id = $1 AND user_id = $2 AND emoji = $3',
        [messageId, userId, emoji]
      );
    } else {
      await execute(
        'DELETE FROM chat_message_reactions WHERE message_id = $1 AND user_id = $2',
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
      const maxRow = await queryOne<{ max_id: number }>(
        'SELECT COALESCE(MAX(id), 0)::int AS max_id FROM chat_messages WHERE room_id = $1',
        [roomId]
      );
      const maxId = Number(maxRow?.max_id ?? 0);
      effectiveId = maxId > 0 ? maxId : null;
    }

    await execute(
      `INSERT INTO chat_message_reads (room_id, user_id, last_read_message_id, last_seen_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (room_id, user_id)
       DO UPDATE SET
         last_read_message_id = NULLIF(GREATEST(COALESCE(chat_message_reads.last_read_message_id, 0), COALESCE(EXCLUDED.last_read_message_id, 0)), 0),
         last_seen_at = NOW(),
         updated_at = NOW()`,
      [roomId, userId, effectiveId]
    );
  },

  async touchPresence(roomId: number, userId: number): Promise<number> {
    await ensureChatSchema();
    await execute(
      `INSERT INTO chat_message_reads (room_id, user_id, last_seen_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (room_id, user_id)
       DO UPDATE SET last_seen_at = NOW(), updated_at = NOW()`,
      [roomId, userId]
    );
    const row = await queryOne<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt FROM chat_message_reads
       WHERE room_id = $1 AND last_seen_at >= (NOW() - INTERVAL '2 minutes')`,
      [roomId]
    );
    return Number(row?.cnt ?? 1);
  },

  async getCourseMembersCount(courseId: number): Promise<number> {
    const row = await queryOne<{ cnt: number }>(
      'SELECT COUNT(*)::int AS cnt FROM course_enrollments WHERE course_id = $1',
      [courseId]
    );
    return Number(row?.cnt ?? 0) + 1;
  },

  async createReport(data: {
    messageId: number;
    courseId: number;
    reporterId: number;
    reason: ChatReportReason;
    description?: string | null;
  }): Promise<number> {
    await ensureChatSchema();
    const inserted = await queryOne<{ id: number }>(
      `INSERT INTO chat_message_reports (message_id, course_id, reporter_id, reason, description)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [
        data.messageId,
        data.courseId,
        data.reporterId,
        data.reason,
        data.description || null,
      ]
    );
    return Number(inserted!.id);
  },

  async getReportById(
    reportId: number,
    executor: DbExecutor = pool
  ): Promise<ChatReportItem | null> {
    await ensureChatSchema();
    return queryOne<ChatReportItem>(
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
       WHERE r.id = $1`,
      [reportId],
      executor
    );
  },

  async getReportsForTeacher(
    teacherId: number,
    options: { courseId?: number; status?: string } = {}
  ): Promise<ChatReportItem[]> {
    await ensureChatSchema();
    await ensureCourseStandardsSchema();
    let where =
      'WHERE (c.teacher_id = $1 OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = $1))';
    const params: unknown[] = [teacherId];
    if (options.courseId) {
      params.push(options.courseId);
      where += ` AND r.course_id = $${params.length}`;
    }
    if (options.status && options.status !== 'all') {
      params.push(options.status);
      where += ` AND r.status = $${params.length}`;
    }

    return queryRows<ChatReportItem>(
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
       ORDER BY CASE r.status
         WHEN 'pending' THEN 1
         WHEN 'under_review' THEN 2
         WHEN 'resolved' THEN 3
         WHEN 'rejected' THEN 4
         ELSE 5
       END, r.created_at DESC
       LIMIT 100`,
      params
    );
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

    return withTransaction(async (client) => {
      await client.query(
        `UPDATE chat_message_reports
         SET status = $1,
             reviewed_by = $2,
             resolution_note = $3,
             reviewed_at = NOW()
         WHERE id = $4`,
        [data.status, data.reviewerId, data.resolutionNote || null, data.reportId]
      );

      if (data.deleteMessage) {
        await client.query(
          `UPDATE chat_messages
           SET is_deleted = TRUE, is_pinned = FALSE, deleted_by = $1, deleted_at = NOW(), updated_at = NOW()
           WHERE id = $2`,
          [data.reviewerId, data.messageId]
        );
        await client.query(
          `INSERT INTO chat_moderation_logs (course_id, actor_id, target_user_id, message_id, action, details)
           VALUES ($1, $2, $3, $4, 'message_deleted', $5)`,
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
        const activeBlock = await queryOne<{ id: number }>(
          'SELECT id FROM chat_blocked_users WHERE course_id = $1 AND student_id = $2 AND is_active = TRUE LIMIT 1',
          [data.courseId, data.senderId],
          client
        );
        if (!activeBlock) {
          const reason =
            data.blockReason?.trim() ||
            data.resolutionNote?.trim() ||
            'Blocked after reported message review';
          await client.query(
            `INSERT INTO chat_blocked_users (course_id, student_id, teacher_id, reason, is_active)
             VALUES ($1, $2, $3, $4, TRUE)`,
            [data.courseId, data.senderId, data.reviewerId, reason]
          );
          await client.query(
            `INSERT INTO chat_moderation_logs (course_id, actor_id, target_user_id, message_id, action, details)
             VALUES ($1, $2, $3, $4, 'user_blocked', $5)`,
            [data.courseId, data.reviewerId, data.senderId, data.messageId, reason]
          );
        }
      }

      await client.query(
        `INSERT INTO chat_moderation_logs (course_id, actor_id, target_user_id, message_id, action, details)
         VALUES ($1, $2, $3, $4, 'report_updated', $5)`,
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

      return (await this.getReportById(data.reportId, client))!;
    });
  },

  async blockStudent(data: {
    courseId: number;
    studentId: number;
    teacherId: number;
    reason: string;
  }): Promise<ChatBlockedUserItem> {
    await ensureChatSchema();

    return withTransaction(async (client) => {
      const inserted = await client.query<{ id: number }>(
        `INSERT INTO chat_blocked_users (course_id, student_id, teacher_id, reason, is_active)
         VALUES ($1, $2, $3, $4, TRUE)
         RETURNING id`,
        [data.courseId, data.studentId, data.teacherId, data.reason]
      );
      const blockId = Number(inserted.rows[0].id);

      await client.query(
        `INSERT INTO chat_moderation_logs (course_id, actor_id, target_user_id, action, details)
         VALUES ($1, $2, $3, 'user_blocked', $4)`,
        [data.courseId, data.teacherId, data.studentId, data.reason]
      );

      const row = await queryOne<ChatBlockedUserItem>(
        `SELECT b.*, c.course_code, c.title AS course_title,
          stu.full_name AS student_name, stu.email AS student_email,
          tch.full_name AS teacher_name
         FROM chat_blocked_users b
         JOIN courses c ON b.course_id = c.id
         JOIN users stu ON b.student_id = stu.id
         LEFT JOIN users tch ON b.teacher_id = tch.id
         WHERE b.id = $1`,
        [blockId],
        client
      );
      return row!;
    });
  },

  async getBlockById(
    blockId: number,
    executor: DbExecutor = pool
  ): Promise<ChatBlockedUserItem | null> {
    await ensureChatSchema();
    return queryOne<ChatBlockedUserItem>(
      `SELECT b.*, c.course_code, c.title AS course_title,
        stu.full_name AS student_name, stu.email AS student_email,
        tch.full_name AS teacher_name
       FROM chat_blocked_users b
       JOIN courses c ON b.course_id = c.id
       JOIN users stu ON b.student_id = stu.id
       LEFT JOIN users tch ON b.teacher_id = tch.id
       WHERE b.id = $1`,
      [blockId],
      executor
    );
  },

  async unblockStudentById(
    blockId: number,
    courseId: number,
    studentId: number,
    teacherId: number
  ): Promise<ChatBlockedUserItem> {
    await ensureChatSchema();

    return withTransaction(async (client) => {
      await client.query(
        `UPDATE chat_blocked_users
         SET is_active = FALSE, unblocked_at = NOW(), unblocked_by = $1
         WHERE id = $2`,
        [teacherId, blockId]
      );
      await client.query(
        `INSERT INTO chat_moderation_logs (course_id, actor_id, target_user_id, action, details)
         VALUES ($1, $2, $3, 'user_unblocked', 'Unblocked from course community chat')`,
        [courseId, teacherId, studentId]
      );
      return (await this.getBlockById(blockId, client))!;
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
      'WHERE (c.teacher_id = $1 OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = $1))';
    const params: unknown[] = [teacherId];
    if (courseId) {
      params.push(courseId);
      where += ` AND b.course_id = $${params.length}`;
    }
    if (!includeHistory) {
      where += ' AND b.is_active = TRUE';
    }

    return queryRows<ChatBlockedUserItem>(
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
    await execute(
      `INSERT INTO chat_moderation_logs (course_id, actor_id, target_user_id, message_id, action, details)
       VALUES ($1, $2, $3, $4, $5, $6)`,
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
      'WHERE (c.teacher_id = $1 OR EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id AND ct.teacher_id = $1))';
    const params: unknown[] = [teacherId];
    if (courseId) {
      params.push(courseId);
      where += ` AND l.course_id = $${params.length}`;
    }

    return queryRows<ChatModerationLogItem>(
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
  },
};
