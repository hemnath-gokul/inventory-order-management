import { axiosClient } from './axiosClient';
import type {
  ListQueryParams,
  PageResponse,
  ReorderSuggestionResponse,
  SupplierRequest,
  SupplierResponse,
} from './types';

export const suppliersApi = {
  async list(params: ListQueryParams): Promise<PageResponse<SupplierResponse>> {
    const { data } = await axiosClient.get<PageResponse<SupplierResponse>>('/api/suppliers', { params });
    return data;
  },

  async getById(id: number): Promise<SupplierResponse> {
    const { data } = await axiosClient.get<SupplierResponse>(`/api/suppliers/${id}`);
    return data;
  },

  async create(payload: SupplierRequest): Promise<SupplierResponse> {
    const { data } = await axiosClient.post<SupplierResponse>('/api/suppliers', payload);
    return data;
  },

  async update(id: number, payload: SupplierRequest): Promise<SupplierResponse> {
    const { data } = await axiosClient.put<SupplierResponse>(`/api/suppliers/${id}`, payload);
    return data;
  },

  async remove(id: number): Promise<void> {
    await axiosClient.delete(`/api/suppliers/${id}`);
  },

  async getReorderSuggestions(id: number): Promise<ReorderSuggestionResponse[]> {
    const { data } = await axiosClient.get<ReorderSuggestionResponse[]>(`/api/suppliers/${id}/reorder-suggestions`);
    return data;
  },
};
