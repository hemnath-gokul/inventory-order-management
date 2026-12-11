import { axiosClient } from './axiosClient';
import type {
  AdjustStockRequest,
  InventoryItemResponse,
  MovementType,
  PageResponse,
  ReceiveStockRequest,
  StockMovementResponse,
  StockStatus,
} from './types';

export interface InventoryListParams {
  search?: string;
  categoryId?: number;
  status?: StockStatus;
  page?: number;
  size?: number;
  sort?: string;
}

export interface StockMovementListParams {
  type?: MovementType;
  from?: string;
  to?: string;
  page?: number;
  size?: number;
  sort?: string;
}

export const inventoryApi = {
  async list(params: InventoryListParams): Promise<PageResponse<InventoryItemResponse>> {
    const { data } = await axiosClient.get<PageResponse<InventoryItemResponse>>('/api/inventory', { params });
    return data;
  },

  async receive(payload: ReceiveStockRequest): Promise<StockMovementResponse> {
    const { data } = await axiosClient.post<StockMovementResponse>('/api/inventory/receive', payload);
    return data;
  },

  async adjust(payload: AdjustStockRequest): Promise<StockMovementResponse> {
    const { data } = await axiosClient.post<StockMovementResponse>('/api/inventory/adjust', payload);
    return data;
  },

  async listMovements(
    productId: number,
    params: StockMovementListParams,
  ): Promise<PageResponse<StockMovementResponse>> {
    const { data } = await axiosClient.get<PageResponse<StockMovementResponse>>(
      `/api/inventory/${productId}/movements`,
      { params },
    );
    return data;
  },
};
