import { axiosClient } from './axiosClient';

export interface DemoDataStatusResponse {
  loaded: boolean;
  loading: boolean;
}

export interface DemoDataSummaryResponse {
  categories: number;
  suppliers: number;
  products: number;
  customers: number;
  orders: number;
  purchaseOrders: number;
}

export const demoDataApi = {
  async getStatus(): Promise<DemoDataStatusResponse> {
    const { data } = await axiosClient.get<DemoDataStatusResponse>('/api/admin/demo-data');
    return data;
  },

  async load(): Promise<DemoDataSummaryResponse> {
    // Creating ~180 back-dated orders can take a while on a cold backend.
    const { data } = await axiosClient.post<DemoDataSummaryResponse>('/api/admin/demo-data', undefined, {
      timeout: 180_000,
    });
    return data;
  },
};
