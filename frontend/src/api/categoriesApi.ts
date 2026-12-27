import { axiosClient } from './axiosClient';
import type { CategoryRequest, CategoryResponse, ListQueryParams, PageResponse } from './types';

export const categoriesApi = {
  async list(params: ListQueryParams): Promise<PageResponse<CategoryResponse>> {
    const { data } = await axiosClient.get<PageResponse<CategoryResponse>>('/api/categories', { params });
    return data;
  },

  async getById(id: number): Promise<CategoryResponse> {
    const { data } = await axiosClient.get<CategoryResponse>(`/api/categories/${id}`);
    return data;
  },

  async create(payload: CategoryRequest): Promise<CategoryResponse> {
    const { data } = await axiosClient.post<CategoryResponse>('/api/categories', payload);
    return data;
  },

  async update(id: number, payload: CategoryRequest): Promise<CategoryResponse> {
    const { data } = await axiosClient.put<CategoryResponse>(`/api/categories/${id}`, payload);
    return data;
  },

  async remove(id: number): Promise<void> {
    await axiosClient.delete(`/api/categories/${id}`);
  },
};
