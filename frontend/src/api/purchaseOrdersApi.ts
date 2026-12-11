import { axiosClient } from './axiosClient';
import type {
  CreatePurchaseOrderRequest,
  PageResponse,
  PurchaseOrderResponse,
  PurchaseOrderStatus,
  PurchaseOrderSummaryResponse,
  ReceivePurchaseOrderRequest,
} from './types';

export interface PurchaseOrderListParams {
  status?: PurchaseOrderStatus;
  supplierId?: number;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  page?: number;
  size?: number;
  sort?: string;
}

export const purchaseOrdersApi = {
  async create(payload: CreatePurchaseOrderRequest): Promise<PurchaseOrderResponse> {
    const { data } = await axiosClient.post<PurchaseOrderResponse>('/api/purchase-orders', payload);
    return data;
  },

  async list(params: PurchaseOrderListParams): Promise<PageResponse<PurchaseOrderSummaryResponse>> {
    const { data } = await axiosClient.get<PageResponse<PurchaseOrderSummaryResponse>>('/api/purchase-orders', {
      params,
    });
    return data;
  },

  async getById(id: number): Promise<PurchaseOrderResponse> {
    const { data } = await axiosClient.get<PurchaseOrderResponse>(`/api/purchase-orders/${id}`);
    return data;
  },

  async submit(id: number): Promise<PurchaseOrderResponse> {
    const { data } = await axiosClient.patch<PurchaseOrderResponse>(`/api/purchase-orders/${id}/order`);
    return data;
  },

  async cancel(id: number): Promise<PurchaseOrderResponse> {
    const { data } = await axiosClient.patch<PurchaseOrderResponse>(`/api/purchase-orders/${id}/cancel`);
    return data;
  },

  async receive(id: number, payload: ReceivePurchaseOrderRequest): Promise<PurchaseOrderResponse> {
    const { data } = await axiosClient.post<PurchaseOrderResponse>(`/api/purchase-orders/${id}/receive`, payload);
    return data;
  },
};
