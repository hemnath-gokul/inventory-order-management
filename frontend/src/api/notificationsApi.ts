import { axiosClient } from './axiosClient';
import type { NotificationResponse, PageResponse, UnreadCountResponse } from './types';

export interface NotificationListParams {
  unreadOnly?: boolean;
  page?: number;
  size?: number;
  sort?: string;
}

export const notificationsApi = {
  async list(params: NotificationListParams = {}): Promise<PageResponse<NotificationResponse>> {
    const { data } = await axiosClient.get<PageResponse<NotificationResponse>>('/api/notifications', {
      params,
    });
    return data;
  },

  async getUnreadCount(): Promise<UnreadCountResponse> {
    const { data } = await axiosClient.get<UnreadCountResponse>('/api/notifications/unread-count');
    return data;
  },

  async markAsRead(id: number): Promise<NotificationResponse> {
    const { data } = await axiosClient.patch<NotificationResponse>(`/api/notifications/${id}/read`);
    return data;
  },

  async markAllAsRead(): Promise<{ updatedCount: number }> {
    const { data } = await axiosClient.patch<{ data?: { updatedCount: number } }>('/api/notifications/read-all');
    return data.data ?? { updatedCount: 0 };
  },
};
