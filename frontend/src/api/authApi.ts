import { axiosClient } from './axiosClient';
import type { DemoLoginStatus, LoginRequest, LoginResponse, UserResponse } from './types';

export const authApi = {
  async login(payload: LoginRequest): Promise<LoginResponse> {
    const { data } = await axiosClient.post<LoginResponse>('/api/auth/login', payload);
    return data;
  },

  async demoStatus(): Promise<DemoLoginStatus> {
    const { data } = await axiosClient.get<DemoLoginStatus>('/api/auth/demo');
    return data;
  },

  async demoLogin(): Promise<LoginResponse> {
    const { data } = await axiosClient.post<LoginResponse>('/api/auth/demo');
    return data;
  },

  async changePassword(payload: { currentPassword: string; newPassword: string }): Promise<void> {
    await axiosClient.post('/api/auth/change-password', payload);
  },

  async me(): Promise<UserResponse> {
    const { data } = await axiosClient.get<UserResponse>('/api/auth/me');
    return data;
  },
};
