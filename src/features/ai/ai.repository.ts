import { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '@/lib/db/pool';
import { AIConversation, AIMessage } from '@/types';

export const aiRepository = {
  async createConversation(userId: number, title: string): Promise<number> {
    const [result] = await pool.query<ResultSetHeader>(
      'INSERT INTO ai_conversations (user_id, title) VALUES (?, ?)',
      [userId, title]
    );
    return result.insertId;
  },

  async findConversationByIdAndUser(
    conversationId: number,
    userId: number
  ): Promise<AIConversation | null> {
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT * FROM ai_conversations WHERE id = ? AND user_id = ?',
      [conversationId, userId]
    );
    return (rows[0] as AIConversation | undefined) ?? null;
  },

  async addMessage(
    conversationId: number,
    role: 'user' | 'assistant',
    content: string
  ): Promise<number> {
    const [result] = await pool.query<ResultSetHeader>(
      'INSERT INTO ai_messages (conversation_id, role, content) VALUES (?, ?, ?)',
      [conversationId, role, content]
    );
    return result.insertId;
  },

  async touchConversation(conversationId: number): Promise<void> {
    await pool.query(
      'UPDATE ai_conversations SET updated_at = NOW() WHERE id = ?',
      [conversationId]
    );
  },

  async getMessagesByConversation(
    conversationId: number
  ): Promise<AIMessage[]> {
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT * FROM ai_messages WHERE conversation_id = ? ORDER BY created_at ASC, id ASC',
      [conversationId]
    );
    return rows as AIMessage[];
  },

  async getConversationsByUser(userId: number): Promise<AIConversation[]> {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT c.*,
        (SELECT COUNT(*) FROM ai_messages WHERE conversation_id = c.id) as message_count
      FROM ai_conversations c
      WHERE c.user_id = ?
      ORDER BY c.updated_at DESC`,
      [userId]
    );
    return rows as AIConversation[];
  },

  async deleteConversation(conversationId: number): Promise<void> {
    await pool.query('DELETE FROM ai_conversations WHERE id = ?', [
      conversationId,
    ]);
  },
};
