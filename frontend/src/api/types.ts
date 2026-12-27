/** ROLE_DEMO is the read-only recruiter account: it sees what an admin sees but cannot change anything. */
export type RoleName = 'ROLE_ADMIN' | 'ROLE_EMPLOYEE' | 'ROLE_DEMO';

export interface DemoLoginStatus {
  enabled: boolean;
}

export interface PageResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface ApiErrorResponse {
  timestamp: string;
  status: number;
  message: string;
  /** Only for errors that the app must tell apart, for example CSRF_TOKEN. */
  code?: string;
  path: string;
  fieldErrors?: Record<string, string>;
}

export interface UserSummary {
  id: number;
  fullName: string;
  email: string;
  role: RoleName;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  user: UserSummary;
}

export interface UserResponse {
  id: number;
  fullName: string;
  email: string;
  role: RoleName;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateUserRequest {
  fullName: string;
  email: string;
  password: string;
  role: 'ADMIN' | 'EMPLOYEE';
}

export interface UpdateUserRequest {
  fullName: string;
  role: 'ADMIN' | 'EMPLOYEE';
  enabled: boolean;
}

export interface CategoryResponse {
  id: number;
  name: string;
  description: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CategoryRequest {
  name: string;
  description?: string;
}

export interface SupplierResponse {
  id: number;
  name: string;
  contactPerson: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SupplierRequest {
  name: string;
  contactPerson?: string;
  email?: string;
  phone?: string;
  address?: string;
}

export interface ProductResponse {
  id: number;
  sku: string;
  name: string;
  description: string | null;
  categoryId: number;
  categoryName: string;
  supplierId: number | null;
  supplierName: string | null;
  unitPrice: number;
  costPrice: number | null;
  quantity: number;
  reorderLevel: number;
  lowStock: boolean;
  active: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateProductRequest {
  sku: string;
  name: string;
  description?: string;
  categoryId: number;
  supplierId?: number | null;
  unitPrice: number;
  costPrice?: number | null;
  quantity?: number;
  reorderLevel?: number;
}

export interface UpdateProductRequest {
  sku: string;
  name: string;
  description?: string;
  categoryId: number;
  supplierId?: number | null;
  unitPrice: number;
  costPrice?: number | null;
  reorderLevel?: number;
  /** Version the form was loaded with; the API answers 409 if someone saved in between. */
  expectedVersion?: number;
}

export interface ListQueryParams {
  page?: number;
  size?: number;
  sort?: string;
  search?: string;
  active?: boolean;
}

export type StockStatus = 'IN_STOCK' | 'LOW' | 'OUT_OF_STOCK';

export type MovementType = 'IN' | 'OUT' | 'ADJUSTMENT';

export interface InventoryItemResponse {
  productId: number;
  sku: string;
  name: string;
  categoryId: number;
  categoryName: string;
  quantity: number;
  reorderLevel: number;
  status: StockStatus;
  version: number;
}

export interface ReceiveStockRequest {
  productId: number;
  quantity: number;
  reason?: string;
}

export interface AdjustStockRequest {
  productId: number;
  newQuantity?: number;
  delta?: number;
  reason: string;
  /** Version shown in the inventory list; the API answers 409 if stock changed since. */
  expectedVersion?: number;
}

export interface StockMovementResponse {
  id: number;
  productId: number;
  sku: string;
  productName: string;
  type: MovementType;
  quantity: number;
  quantityBefore: number;
  quantityAfter: number;
  reason: string | null;
  referenceType: string | null;
  referenceId: number | null;
  createdById: number;
  createdByEmail: string;
  createdAt: string;
}

export type NotificationType = 'LOW_STOCK';

export interface NotificationResponse {
  id: number;
  type: NotificationType;
  message: string;
  productId: number;
  sku: string;
  productName: string;
  read: boolean;
  createdAt: string;
}

export interface UnreadCountResponse {
  unreadCount: number;
}

export interface CustomerResponse {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerRequest {
  name: string;
  email?: string;
  phone?: string;
  address?: string;
}

export type OrderStatus = 'PENDING' | 'COMPLETED' | 'CANCELLED';

export interface OrderItemRequest {
  productId: number;
  quantity: number;
}

export interface CreateOrderRequest {
  customerId?: number | null;
  items: OrderItemRequest[];
  discount?: number;
  notes?: string;
}

export interface OrderItemResponse {
  id: number;
  productId: number;
  productNameSnapshot: string;
  skuSnapshot: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface OrderSummaryResponse {
  id: number;
  orderNumber: string;
  customerId: number | null;
  customerName: string | null;
  status: OrderStatus;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  createdByEmail: string;
  createdAt: string;
}

export interface OrderResponse {
  id: number;
  orderNumber: string;
  customerId: number | null;
  customerName: string | null;
  status: OrderStatus;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  notes: string | null;
  createdById: number;
  createdByEmail: string;
  items: OrderItemResponse[];
  createdAt: string;
  updatedAt: string;
}

export interface DashboardSummaryResponse {
  todaySales: number;
  monthSales: number;
  ordersToday: number;
  pendingOrders: number;
  lowStockCount: number;
  outOfStockCount: number;
  todayCost?: number;
  todayProfit?: number;
  monthCost?: number;
  monthProfit?: number;
  totalInventoryValue?: number;
}

export type SalesGroupBy = 'DAY' | 'WEEK' | 'MONTH';

export interface SalesReportRowResponse {
  period: string;
  orderCount: number;
  revenue: number;
  averageOrderValue: number;
  cost: number;
  profit: number;
  /** Revenue without tax. Missing while an older server is running. */
  netSales?: number;
  tax?: number;
}

export interface TopProductReportResponse {
  productId: number;
  sku: string;
  name: string;
  categoryName: string;
  unitsSold: number;
  revenue: number;
  cost: number;
  profit: number;
  /** Revenue after the discount of the orders. Missing while an older server is running. */
  netSales?: number;
}

export interface CategorySalesReportResponse {
  categoryId: number;
  categoryName: string;
  unitsSold: number;
  orderCount: number;
  revenue: number;
  cost: number;
  profit: number;
  /** Revenue after the discount of the orders. Missing while an older server is running. */
  netSales?: number;
}

export interface LowStockReportResponse {
  productId: number;
  sku: string;
  name: string;
  categoryName: string;
  supplierName: string | null;
  quantity: number;
  reorderLevel: number;
  status: StockStatus;
}

export interface InventoryValuationResponse {
  productId: number;
  sku: string;
  name: string;
  categoryName: string;
  quantity: number;
  costPrice: number;
  unitPrice: number;
  totalCostValue: number;
  totalRetailValue: number;
}

export type PurchaseOrderStatus = 'DRAFT' | 'ORDERED' | 'RECEIVED' | 'CANCELLED';

export interface CreatePurchaseOrderItemRequest {
  productId: number;
  quantityOrdered: number;
  unitCost: number;
}

export interface CreatePurchaseOrderRequest {
  supplierId: number;
  expectedDate?: string | null;
  notes?: string;
  items: CreatePurchaseOrderItemRequest[];
}

export interface ReceivePurchaseOrderItemRequest {
  productId: number;
  quantity: number;
}

export interface ReceivePurchaseOrderRequest {
  items: ReceivePurchaseOrderItemRequest[];
}

export interface PurchaseOrderItemResponse {
  id: number;
  productId: number;
  sku: string;
  productName: string;
  quantityOrdered: number;
  quantityReceived: number;
  remainingQuantity: number;
  /** Null when the viewer may not see purchase amounts. */
  unitCost: number | null;
  /** Null when the viewer may not see purchase amounts. */
  lineTotal: number | null;
}

export interface PurchaseOrderSummaryResponse {
  id: number;
  poNumber: string;
  supplierId: number;
  supplierName: string;
  status: PurchaseOrderStatus;
  expectedDate: string | null;
  itemCount: number;
  /** Null when the viewer may not see purchase amounts. */
  totalCost: number | null;
  createdByEmail: string;
  createdAt: string;
}

export interface PurchaseOrderResponse {
  id: number;
  poNumber: string;
  supplierId: number;
  supplierName: string;
  status: PurchaseOrderStatus;
  expectedDate: string | null;
  notes: string | null;
  /** Null when the viewer may not see purchase amounts. */
  totalCost: number | null;
  createdById: number;
  createdByEmail: string;
  items: PurchaseOrderItemResponse[];
  createdAt: string;
  updatedAt: string;
}

export interface ReorderSuggestionResponse {
  productId: number;
  sku: string;
  name: string;
  categoryId: number;
  categoryName: string;
  currentQuantity: number;
  reorderLevel: number;
  suggestedOrderQuantity: number;
  costPrice: number | null;
}
