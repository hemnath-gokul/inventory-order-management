import { categoriesApi } from '../api/categoriesApi';
import { customersApi } from '../api/customersApi';
import { productsApi } from '../api/productsApi';
import { suppliersApi } from '../api/suppliersApi';
import type { CategoryResponse, CustomerResponse, ProductResponse, SupplierResponse } from '../api/types';
import type { SelectSource } from '../components/SearchSelect';

// The keys begin like those of the lists, so a new or changed entry refreshes these fields as well.

export const activeCategories: SelectSource<CategoryResponse> = {
  key: ['categories', 'active'],
  list: (params) => categoriesApi.list({ ...params, sort: 'name,asc', active: true }),
  one: (id) => categoriesApi.getById(id),
  label: (category) => category.name,
};

export const activeSuppliers: SelectSource<SupplierResponse> = {
  key: ['suppliers', 'active'],
  list: (params) => suppliersApi.list({ ...params, sort: 'name,asc', active: true }),
  one: (id) => suppliersApi.getById(id),
  label: (supplier) => supplier.name,
};

/** For filters: old orders may belong to a supplier who is inactive now. */
export const allSuppliers: SelectSource<SupplierResponse> = {
  ...activeSuppliers,
  key: ['suppliers', 'all'],
  list: (params) => suppliersApi.list({ ...params, sort: 'name,asc' }),
};

export const activeCustomers: SelectSource<CustomerResponse> = {
  key: ['customers', 'active'],
  list: (params) => customersApi.list({ ...params, sort: 'name,asc', active: true }),
  one: (id) => customersApi.getById(id),
  label: (customer) => (customer.email ? `${customer.name} (${customer.email})` : customer.name),
};

export const allCustomers: SelectSource<CustomerResponse> = {
  ...activeCustomers,
  key: ['customers', 'all'],
  list: (params) => customersApi.list({ ...params, sort: 'name,asc' }),
  label: (customer) => customer.name,
};

export function activeProducts(supplierId?: number): SelectSource<ProductResponse> {
  return {
    key: ['products', 'active', supplierId ?? 'any'],
    list: (params) => productsApi.list({ ...params, sort: 'name,asc', active: true, supplierId }),
    one: (id) => productsApi.get(id),
    label: productLabel,
  };
}

export function productLabel({ sku, name }: { sku: string; name: string }): string {
  return `${sku} · ${name}`;
}
