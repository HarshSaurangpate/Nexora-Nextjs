import { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '@/lib/db/pool';
import { NotificationItem } from '@/types';

export const notificationRepository = {
  async findByUser(userId: number, limit = 30): Promise<NotificationItem[]> {
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT ?',
      [userId, limit]
    );
    return rows as NotificationItem[];
  },

  async getUnreadCount(userId: number): Promise<number> {
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT COUNT(*) as count FROM notifications WHERE user_id = ? AND is_read = 0',
      [userId]
    );
    return Number((rows[0] as { count: number })?.count ?? 0);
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
    const [result] = await pool.query<ResultSetHeader>(
      'INSERT INTO notifications (user_id, title, message, type, reference_id, reference_type) VALUES (?, ?, ?, ?, ?, ?)',
      [user_id, title, message, type, reference_id, reference_type]
    );
    return result.insertId;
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
    const { title, message = null, type = 'info', reference_id = null, reference_type = null } = data;
    await pool.query(
      `INSERT INTO notifications (user_id, title, message, type, reference_id, reference_type)
       SELECT ce.student_id, ?, ?, ?, ?, ?
       FROM course_enrollments ce
       WHERE ce.course_id = ?`,
      [title, message, type, reference_id, reference_type, courseId]
    );
  },

  async markAsRead(id: number, userId: number): Promise<boolean> {
    const [result] = await pool.query<ResultSetHeader>(
      'UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?',
      [id, userId]
    );
    return result.affectedRows > 0;
  },

  async markAllAsRead(userId: number): Promise<boolean> {
    await pool.query('UPDATE notifications SET is_read = 1 WHERE user_id = ?', [
      userId,
    ]);
    return true;
  },
};
