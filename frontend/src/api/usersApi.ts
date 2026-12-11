import { axiosClient } from './axiosClient';
import type { CreateUserRequest, ListQueryParams, PageResponse, UpdateUserRequest, UserResponse } from './types';

export const usersApi = {
  async list(params: ListQueryParams): Promise<PageResponse<UserResponse>> {
    const { data } = await axiosClient.get<PageResponse<UserResponse>>('/api/users', { params });
    return data;
  },

  async create(payload: CreateUserRequest): Promise<UserResponse> {
    const { data } = await axiosClient.post<UserResponse>('/api/users', payload);
    return data;
  },

  async update(id: number, payload: UpdateUserRequest): Promise<UserResponse> {
    const { data } = await axiosClient.put<UserResponse>(`/api/users/${id}`, payload);
    return data;
  },

  async updateStatus(id: number, enabled: boolean): Promise<UserResponse> {
    const { data } = await axiosClient.patch<UserResponse>(`/api/users/${id}/status`, { enabled });
    return data;
  },

  async resetPassword(id: number, newPassword: string): Promise<void> {
    await axiosClient.post(`/api/users/${id}/reset-password`, { newPassword });
  },
};
