import { AppError } from '@/lib/api/error-handler';
import { notificationRepository } from './notification.repository';

export const notificationService = {
  async getNotifications(userId: number) {
    const [notifications, unread_count] = await Promise.all([
      notificationRepository.findByUser(userId),
      notificationRepository.getUnreadCount(userId),
    ]);
    return { notifications, unread_count };
  },

  async markAsRead(id: number, userId: number) {
    const updated = await notificationRepository.markAsRead(id, userId);
    if (!updated) {
      throw new AppError('Notification not found', 404);
    }
    return true;
  },

  async markAllAsRead(userId: number) {
    return notificationRepository.markAllAsRead(userId);
  },
};
