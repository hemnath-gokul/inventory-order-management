import { axiosClient } from './axiosClient';
import type {
  CategorySalesReportResponse,
  DashboardSummaryResponse,
  InventoryValuationResponse,
  LowStockReportResponse,
  PageResponse,
  SalesGroupBy,
  SalesReportRowResponse,
  TopProductReportResponse,
} from './types';

export interface SalesReportParams {
  from?: string;
  to?: string;
  groupBy?: SalesGroupBy;
}

export interface DateRangeParams {
  from?: string;
  to?: string;
}

export interface TopProductsParams extends DateRangeParams {
  limit?: number;
}

export interface PagedReportParams {
  page?: number;
  size?: number;
  sort?: string;
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export const reportsApi = {
  async getDashboardSummary(): Promise<DashboardSummaryResponse> {
    const { data } = await axiosClient.get<DashboardSummaryResponse>('/api/dashboard/summary');
    return data;
  },

  async getSalesReport(params: SalesReportParams): Promise<SalesReportRowResponse[]> {
    const { data } = await axiosClient.get<SalesReportRowResponse[]>('/api/reports/sales', { params });
    return data;
  },

  async getTopProducts(params: TopProductsParams): Promise<TopProductReportResponse[]> {
    const { data } = await axiosClient.get<TopProductReportResponse[]>('/api/reports/top-products', { params });
    return data;
  },

  async getSalesByCategory(params: DateRangeParams): Promise<CategorySalesReportResponse[]> {
    const { data } = await axiosClient.get<CategorySalesReportResponse[]>('/api/reports/sales-by-category', {
      params,
    });
    return data;
  },

  async getLowStock(params: PagedReportParams): Promise<PageResponse<LowStockReportResponse>> {
    const { data } = await axiosClient.get<PageResponse<LowStockReportResponse>>('/api/reports/low-stock', {
      params,
    });
    return data;
  },

  async getInventoryValuation(params: PagedReportParams): Promise<PageResponse<InventoryValuationResponse>> {
    const { data } = await axiosClient.get<PageResponse<InventoryValuationResponse>>(
      '/api/reports/inventory-valuation',
      { params },
    );
    return data;
  },

  async downloadSalesCsv(params: SalesReportParams): Promise<void> {
    const response = await axiosClient.get<Blob>('/api/reports/sales/export', {
      params,
      responseType: 'blob',
    });
    triggerBlobDownload(response.data, 'sales-report.csv');
  },

  async downloadValuationCsv(): Promise<void> {
    const response = await axiosClient.get<Blob>('/api/reports/inventory-valuation/export', {
      responseType: 'blob',
    });
    triggerBlobDownload(response.data, 'inventory-valuation.csv');
  },
};
