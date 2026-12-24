import { axiosClient } from './axiosClient';
import type {
  CreateProductRequest,
  ListQueryParams,
  PageResponse,
  ProductResponse,
  UpdateProductRequest,
} from './types';

export interface ProductListParams extends ListQueryParams {
  categoryId?: number;
  supplierId?: number;
  lowStockOnly?: boolean;
}

export const productsApi = {
  async list(params: ProductListParams): Promise<PageResponse<ProductResponse>> {
    const { data } = await axiosClient.get<PageResponse<ProductResponse>>('/api/products', { params });
    return data;
  },

  async get(id: number): Promise<ProductResponse> {
    const { data } = await axiosClient.get<ProductResponse>(`/api/products/${id}`);
    return data;
  },

  async create(payload: CreateProductRequest): Promise<ProductResponse> {
    const { data } = await axiosClient.post<ProductResponse>('/api/products', payload);
    return data;
  },

  async update(id: number, payload: UpdateProductRequest): Promise<ProductResponse> {
    const { data } = await axiosClient.put<ProductResponse>(`/api/products/${id}`, payload);
    return data;
  },

  async remove(id: number): Promise<void> {
    await axiosClient.delete(`/api/products/${id}`);
  },
};
