import { axiosClient } from './axiosClient';
import type { CustomerRequest, CustomerResponse, ListQueryParams, PageResponse } from './types';

export const customersApi = {
  async list(params: ListQueryParams): Promise<PageResponse<CustomerResponse>> {
    const { data } = await axiosClient.get<PageResponse<CustomerResponse>>('/api/customers', { params });
    return data;
  },

  async getById(id: number): Promise<CustomerResponse> {
    const { data } = await axiosClient.get<CustomerResponse>(`/api/customers/${id}`);
    return data;
  },

  async create(payload: CustomerRequest): Promise<CustomerResponse> {
    const { data } = await axiosClient.post<CustomerResponse>('/api/customers', payload);
    return data;
  },

  async update(id: number, payload: CustomerRequest): Promise<CustomerResponse> {
    const { data } = await axiosClient.put<CustomerResponse>(`/api/customers/${id}`, payload);
    return data;
  },

  async remove(id: number): Promise<void> {
    await axiosClient.delete(`/api/customers/${id}`);
  },
};
