import { axiosClient } from './axiosClient';
import type { LoginRequest, LoginResponse, UserResponse } from './types';

export const authApi = {
  async login(payload: LoginRequest): Promise<LoginResponse> {
    const { data } = await axiosClient.post<LoginResponse>('/api/auth/login', payload);
    return data;
  },

  async me(): Promise<UserResponse> {
    const { data } = await axiosClient.get<UserResponse>('/api/auth/me');
    return data;
  },
};
