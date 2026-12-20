import { Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from '../layouts/AppLayout';
import { CategoriesPage } from '../pages/CategoriesPage';
import { CustomersPage } from '../pages/CustomersPage';
import { DashboardPage } from '../pages/DashboardPage';
import { InventoryPage } from '../pages/InventoryPage';
import { LoginPage } from '../pages/LoginPage';
import { NewOrderPage } from '../pages/NewOrderPage';
import { OrderDetailPage } from '../pages/OrderDetailPage';
import { OrdersPage } from '../pages/OrdersPage';
import { NewPurchaseOrderPage } from '../pages/NewPurchaseOrderPage';
import { ProductsPage } from '../pages/ProductsPage';
import { PurchaseOrderDetailPage } from '../pages/PurchaseOrderDetailPage';
import { PurchaseOrdersPage } from '../pages/PurchaseOrdersPage';
import { ReorderSuggestionsPage } from '../pages/ReorderSuggestionsPage';
import { ReportsPage } from '../pages/ReportsPage';
import { SuppliersPage } from '../pages/SuppliersPage';
import { UsersPage } from '../pages/UsersPage';
import { ProtectedRoute } from './ProtectedRoute';
import { RoleRoute } from './RoleRoute';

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
