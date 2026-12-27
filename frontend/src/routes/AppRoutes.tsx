import { lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from '../layouts/AppLayout';
import { LoginPage } from '../pages/LoginPage';
import { ProtectedRoute } from './ProtectedRoute';
import { RoleRoute } from './RoleRoute';

// A page is loaded when it is opened, so that the sign-in page is small.
const CategoriesPage = lazy(() => import('../pages/CategoriesPage').then((m) => ({ default: m.CategoriesPage })));
const CustomersPage = lazy(() => import('../pages/CustomersPage').then((m) => ({ default: m.CustomersPage })));
const DashboardPage = lazy(() => import('../pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const InventoryPage = lazy(() => import('../pages/InventoryPage').then((m) => ({ default: m.InventoryPage })));
const MovementsPage = lazy(() => import('../pages/MovementsPage').then((m) => ({ default: m.MovementsPage })));
const NewOrderPage = lazy(() => import('../pages/NewOrderPage').then((m) => ({ default: m.NewOrderPage })));
const OrderDetailPage = lazy(() => import('../pages/OrderDetailPage').then((m) => ({ default: m.OrderDetailPage })));
const OrdersPage = lazy(() => import('../pages/OrdersPage').then((m) => ({ default: m.OrdersPage })));
const NewPurchaseOrderPage = lazy(() => import('../pages/NewPurchaseOrderPage').then((m) => ({ default: m.NewPurchaseOrderPage })));
const ProductsPage = lazy(() => import('../pages/ProductsPage').then((m) => ({ default: m.ProductsPage })));
const PurchaseOrderDetailPage = lazy(() => import('../pages/PurchaseOrderDetailPage').then((m) => ({ default: m.PurchaseOrderDetailPage })));
const PurchaseOrdersPage = lazy(() => import('../pages/PurchaseOrdersPage').then((m) => ({ default: m.PurchaseOrdersPage })));
const ReorderSuggestionsPage = lazy(() => import('../pages/ReorderSuggestionsPage').then((m) => ({ default: m.ReorderSuggestionsPage })));
const ReportsPage = lazy(() => import('../pages/ReportsPage').then((m) => ({ default: m.ReportsPage })));
const SuppliersPage = lazy(() => import('../pages/SuppliersPage').then((m) => ({ default: m.SuppliersPage })));
const UsersPage = lazy(() => import('../pages/UsersPage').then((m) => ({ default: m.UsersPage })));

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/orders" element={<OrdersPage />} />
          <Route path="/orders/:id" element={<OrderDetailPage />} />
          <Route path="/inventory" element={<InventoryPage />} />
          <Route path="/inventory/movements" element={<MovementsPage />} />
          <Route path="/products" element={<ProductsPage />} />
          <Route path="/categories" element={<CategoriesPage />} />
          <Route path="/purchase-orders" element={<PurchaseOrdersPage />} />
          <Route path="/purchase-orders/:id" element={<PurchaseOrderDetailPage />} />
          <Route path="/reorder-suggestions" element={<ReorderSuggestionsPage />} />
          <Route path="/suppliers" element={<SuppliersPage />} />
          <Route path="/customers" element={<CustomersPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route element={<RoleRoute allowedRoles={['ROLE_ADMIN', 'ROLE_EMPLOYEE']} />}>
            <Route path="/orders/new" element={<NewOrderPage />} />
          </Route>
          <Route element={<RoleRoute allowedRoles={['ROLE_ADMIN', 'ROLE_DEMO']} />}>
            <Route path="/users" element={<UsersPage />} />
          </Route>
          <Route element={<RoleRoute allowedRoles={['ROLE_ADMIN']} />}>
            <Route path="/purchase-orders/new" element={<NewPurchaseOrderPage />} />
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
