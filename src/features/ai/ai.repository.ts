import { execute, queryOne, queryRows } from '@/lib/db/pool';
import { AIConversation, AIMessage } from '@/types';

export const aiRepository = {
  async createConversation(userId: number, title: string): Promise<number> {
    const inserted = await queryOne<{ id: number }>(
      'INSERT INTO ai_conversations (user_id, title) VALUES ($1, $2) RETURNING id',
      [userId, title]
    );
    return Number(inserted!.id);
  },

  async findConversationByIdAndUser(
    conversationId: number,
    userId: number
  ): Promise<AIConversation | null> {
    return queryOne<AIConversation>(
      'SELECT * FROM ai_conversations WHERE id = $1 AND user_id = $2',
      [conversationId, userId]
    );
  },

  async addMessage(
    conversationId: number,
    role: 'user' | 'assistant',
    content: string
  ): Promise<number> {
    const inserted = await queryOne<{ id: number }>(
      'INSERT INTO ai_messages (conversation_id, role, content) VALUES ($1, $2, $3) RETURNING id',
      [conversationId, role, content]
    );
    return Number(inserted!.id);
  },

  async touchConversation(conversationId: number): Promise<void> {
    await execute(
      'UPDATE ai_conversations SET updated_at = NOW() WHERE id = $1',
      [conversationId]
    );
  },

  async getMessagesByConversation(
    conversationId: number
  ): Promise<AIMessage[]> {
    return queryRows<AIMessage>(
      'SELECT * FROM ai_messages WHERE conversation_id = $1 ORDER BY created_at ASC, id ASC',
      [conversationId]
    );
  },

  async getConversationsByUser(userId: number): Promise<AIConversation[]> {
    return queryRows<AIConversation>(
      `SELECT c.*,
        (SELECT COUNT(*)::int FROM ai_messages WHERE conversation_id = c.id) AS message_count
       FROM ai_conversations c
       WHERE c.user_id = $1
       ORDER BY c.updated_at DESC`,
      [userId]
    );
  },

  async deleteConversation(conversationId: number): Promise<void> {
    await execute('DELETE FROM ai_conversations WHERE id = $1', [
      conversationId,
    ]);
  },
};
