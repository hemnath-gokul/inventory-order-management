import { axiosClient } from './axiosClient';
import type {
  CreateOrderRequest,
  OrderResponse,
  OrderStatus,
  OrderSummaryResponse,
  PageResponse,
} from './types';

export interface OrderListParams {
  status?: OrderStatus;
  customerId?: number;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  page?: number;
  size?: number;
  sort?: string;
}

export const ordersApi = {
  /**
   * Creates an order. Pass the same idempotencyKey when retrying the same order, and the API
   * returns the original order instead of creating (and charging stock for) a second one.
   */
  async create(payload: CreateOrderRequest, idempotencyKey?: string): Promise<OrderResponse> {
    const { data } = await axiosClient.post<OrderResponse>(
      '/api/orders',
      payload,
      idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : undefined,
    );
    return data;
  },

  async list(params: OrderListParams): Promise<PageResponse<OrderSummaryResponse>> {
    const { data } = await axiosClient.get<PageResponse<OrderSummaryResponse>>('/api/orders', { params });
    return data;
  },

  async getById(id: number): Promise<OrderResponse> {
    const { data } = await axiosClient.get<OrderResponse>(`/api/orders/${id}`);
    return data;
  },

  async complete(id: number): Promise<OrderResponse> {
    const { data } = await axiosClient.patch<OrderResponse>(`/api/orders/${id}/complete`);
    return data;
  },

  async cancel(id: number): Promise<OrderResponse> {
    const { data } = await axiosClient.patch<OrderResponse>(`/api/orders/${id}/cancel`);
    return data;
  },
};
