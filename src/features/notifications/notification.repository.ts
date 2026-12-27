import { execute, queryOne, queryRows } from '@/lib/db/pool';
import { NotificationItem } from '@/types';

export const notificationRepository = {
  async findByUser(userId: number, limit = 30): Promise<NotificationItem[]> {
    return queryRows<NotificationItem>(
      'SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2',
      [userId, limit]
    );
  },

  async getUnreadCount(userId: number): Promise<number> {
    const row = await queryOne<{ count: number }>(
      'SELECT COUNT(*)::int AS count FROM notifications WHERE user_id = $1 AND is_read = FALSE',
      [userId]
    );
    return Number(row?.count ?? 0);
  },

  async findByUserWithUnreadCount(
    userId: number,
    limit = 30
  ): Promise<{ notifications: NotificationItem[]; unread_count: number }> {
    const rows = await queryRows<NotificationItem & { unread_total: number }>(
      `WITH unread AS (
         SELECT COUNT(*)::int AS unread_total
         FROM notifications
         WHERE user_id = $1 AND is_read = FALSE
       )
       SELECT n.*, u.unread_total
       FROM unread u
       LEFT JOIN LATERAL (
         SELECT *
         FROM notifications
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT $2
       ) n ON TRUE`,
      [userId, limit]
    );
    const unread_count = Number(rows[0]?.unread_total ?? 0);
    const notifications = rows
      .filter((r) => r.id != null)
      .map(({ unread_total: _unreadTotal, ...item }) => {
        void _unreadTotal;
        return item as NotificationItem;
      });
    return { notifications, unread_count };
  },

  async create(data: {
    user_id: number;
    title: string;
    message?: string | null;
    type?: string;
    reference_id?: number | null;
    reference_type?: string | null;
  }): Promise<number> {
    const {
      user_id,
      title,
      message = null,
      type = 'info',
      reference_id = null,
      reference_type = null,
    } = data;
    const inserted = await queryOne<{ id: number }>(
      'INSERT INTO notifications (user_id, title, message, type, reference_id, reference_type) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
      [user_id, title, message, type, reference_id, reference_type]
    );
    return Number(inserted!.id);
  },

  async createForCourseStudents(
    courseId: number,
    data: {
      title: string;
      message?: string | null;
      type?: string;
      reference_id?: number | null;
      reference_type?: string | null;
    }
  ): Promise<void> {
    const {
      title,
      message = null,
      type = 'info',
      reference_id = null,
      reference_type = null,
    } = data;
    await execute(
      `INSERT INTO notifications (user_id, title, message, type, reference_id, reference_type)
       SELECT ce.student_id, $1, $2, $3, $4, $5
       FROM course_enrollments ce
       WHERE ce.course_id = $6`,
      [title, message, type, reference_id, reference_type, courseId]
    );
  },

  async markAsRead(id: number, userId: number): Promise<boolean> {
    const result = await execute(
      'UPDATE notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2',
      [id, userId]
    );
    return result.rowCount > 0;
  },

  async markManyAsRead(ids: number[], userId: number): Promise<number> {
    if (ids.length === 0) return 0;
    const result = await execute(
      'UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND id = ANY($2::int[])',
      [userId, ids]
    );
    return result.rowCount;
  },

  async markAllAsRead(userId: number): Promise<boolean> {
    await execute(
      'UPDATE notifications SET is_read = TRUE WHERE user_id = $1',
      [userId]
    );
    return true;
  },
};
