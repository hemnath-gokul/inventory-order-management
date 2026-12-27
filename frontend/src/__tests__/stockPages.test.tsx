import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { AxiosError, AxiosHeaders } from 'axios';
import type { ReactElement } from 'react';
import { useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { categoriesApi } from '../api/categoriesApi';
import { inventoryApi } from '../api/inventoryApi';
import { productsApi } from '../api/productsApi';
import { suppliersApi } from '../api/suppliersApi';
import type { InventoryItemResponse, ProductResponse, RoleName, StockMovementResponse } from '../api/types';
import { InventoryPage } from '../pages/InventoryPage';
import { MovementsPage } from '../pages/MovementsPage';
import { ProductsPage } from '../pages/ProductsPage';
import { page, renderPage } from '../test/purchaseOrderTestUtils';

vi.mock('../api/categoriesApi', () => ({ categoriesApi: { list: vi.fn(), getById: vi.fn() } }));
vi.mock('../api/suppliersApi', () => ({ suppliersApi: { list: vi.fn(), getById: vi.fn() } }));
vi.mock('../api/inventoryApi', () => ({ inventoryApi: { list: vi.fn(), listMovements: vi.fn(), receive: vi.fn(), adjust: vi.fn() } }));
vi.mock('../api/productsApi', () => ({ productsApi: { list: vi.fn(), get: vi.fn(), remove: vi.fn(), update: vi.fn() } }));

const ghee: ProductResponse = {
  id: 7, sku: 'GHEE-1', name: 'Ghee 1L', description: null, categoryId: 3, categoryName: 'Groceries', supplierId: null, supplierName: null,
  unitPrice: 650, costPrice: 560, quantity: 22, reorderLevel: 15, lowStock: false, active: true, version: 4, createdAt: '', updatedAt: '',
};
const gheeStock: InventoryItemResponse = {
  productId: 7, sku: 'GHEE-1', name: 'Ghee 1L', categoryId: 3, categoryName: 'Groceries', quantity: 22, reorderLevel: 15, status: 'IN_STOCK', version: 4,
};
const movement = (changes: Partial<StockMovementResponse>): StockMovementResponse => ({
  id: 1, productId: 7, sku: 'GHEE-1', productName: 'Ghee 1L', type: 'IN', quantity: 20, quantityBefore: 9, quantityAfter: 29, reason: 'Note 118',
  referenceType: null, referenceId: null, createdById: 1, createdByEmail: 'staff@shop.example', createdAt: '2026-12-20T10:00:00Z', ...changes,
});

function Address() {
  const { pathname, search } = useLocation();
  return <output data-testid="address">{pathname + search}</output>;
}

const show = (element: ReactElement, address: string, role: RoleName = 'ROLE_ADMIN') =>
  renderPage(<>{element}<Address /></>, { role, path: address.split('?')[0], initialEntry: address });
const address = () => screen.getByTestId('address').textContent;
const refusal = (status: number, message: string) =>
  new AxiosError(message, undefined, undefined, undefined, {
    status, statusText: '', headers: {}, config: { headers: new AxiosHeaders() }, data: { timestamp: '', status, message, path: '' },
  });

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(categoriesApi.list).mockResolvedValue(page([]));
  vi.mocked(categoriesApi.getById).mockResolvedValue({ id: 3, name: 'Groceries', description: null, active: true, createdAt: '', updatedAt: '' });
  vi.mocked(suppliersApi.list).mockResolvedValue(page([]));
  vi.mocked(productsApi.list).mockResolvedValue(page([ghee]));
  vi.mocked(productsApi.get).mockResolvedValue(ghee);
  vi.mocked(inventoryApi.list).mockResolvedValue(page([gheeStock]));
  vi.mocked(inventoryApi.listMovements).mockResolvedValue(page([
    movement({}),
    movement({ id: 2, type: 'OUT', quantity: 7, quantityBefore: 29, quantityAfter: 22, reason: 'Order ORD-1', referenceType: 'ORDER', referenceId: 31 }),
  ]));
});

describe('lists of products and stock', () => {
  it('reads filters, page and sorting from the address, and one request is enough', async () => {
    show(<ProductsPage />, '/products?search=ghee&category=3&stock=low&active=yes&sort=unitPrice,desc&page=2&size=50');

    await waitFor(() => expect(productsApi.list).toHaveBeenCalledWith({
      page: 1, size: 50, sort: 'unitPrice,desc', search: 'ghee', categoryId: 3, supplierId: undefined, active: true, lowStockOnly: true,
    }));
    expect(productsApi.list).toHaveBeenCalledTimes(1);
    expect(await screen.findByDisplayValue('Groceries')).toBeInTheDocument();
  });

  it('writes a filter to the address, goes back to the first page, and clears all of them', async () => {
    show(<InventoryPage />, '/inventory?page=3&category=3');
    fireEvent.click(await screen.findByRole('button', { name: 'Low' }));
    expect(address()).toBe('/inventory?category=3&status=LOW');
    await waitFor(() => expect(inventoryApi.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 0, status: 'LOW', categoryId: 3 })));

    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(address()).toBe('/inventory');
  });

  it('ignores a status in the address that does not exist', async () => {
    show(<InventoryPage />, '/inventory?status=NONSENSE');
    await waitFor(() => expect(inventoryApi.list).toHaveBeenCalledWith(expect.objectContaining({ status: undefined })));
  });

  it('tells "nothing matches" from "nothing yet"', async () => {
    vi.mocked(productsApi.list).mockResolvedValue(page([]));
    const { unmount } = show(<ProductsPage />, '/products?search=xyz');
    expect(await screen.findByText('No product matches')).toBeInTheDocument();
    expect(screen.getByText(/“xyz”/)).toBeInTheDocument();
    unmount();

    show(<ProductsPage />, '/products');
    expect(await screen.findByText('No products yet')).toBeInTheDocument();
  });

  it('shows the cost to administrators and the demo, never to employees', async () => {
    const admin = show(<ProductsPage />, '/products');
    expect(await screen.findByRole('columnheader', { name: 'Cost' })).toBeInTheDocument();
    admin.unmount();

    show(<ProductsPage />, '/products?product=7', 'ROLE_EMPLOYEE');
    const panel = await screen.findByRole('dialog', { name: 'Ghee 1L' });
    expect(within(panel).queryByText('Cost')).not.toBeInTheDocument();
    expect(within(panel).queryByText('Value at cost')).not.toBeInTheDocument();
    expect(within(panel).queryByRole('button', { name: 'Adjust stock' })).not.toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Receive stock' })).toBeInTheDocument();
  });
});

describe('the panel of a product', () => {
  it('opens from the name, has its own address, and closes without losing the filter', async () => {
    show(<ProductsPage />, '/products?search=ghee');
    fireEvent.click(await screen.findByRole('button', { name: 'Ghee 1L' }));
    expect(address()).toBe('/products?search=ghee&product=7');

    const panel = await screen.findByRole('dialog', { name: 'Ghee 1L' });
    expect(within(panel).getByText('7 above the reorder level of 15.')).toBeInTheDocument();
    expect(within(panel).getByText('₹12,320.00')).toBeInTheDocument();
    expect(await within(panel).findByRole('link', { name: 'Order ORD-1' })).toHaveAttribute('href', '/orders/31');

    fireEvent.click(within(panel).getByRole('button', { name: 'Close' }));
    expect(address()).toBe('/products?search=ghee');
  });

  it('says when the product does not exist', async () => {
    vi.mocked(productsApi.get).mockRejectedValue(refusal(404, 'Product not found'));
    show(<ProductsPage />, '/products?product=99');
    expect(await screen.findByText('Product not found')).toBeInTheDocument();
  });
});

describe('forms', () => {
  it('shows what the stock will be, before it is saved', async () => {
    show(<InventoryPage />, '/inventory');
    fireEvent.click(await screen.findByRole('button', { name: 'Adjust Ghee 1L' }));
    const dialog = await screen.findByRole('dialog', { name: 'Adjust stock' });
    expect(within(dialog).getByText('?')).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText('Number on the shelf'), { target: { value: '18' } });
    expect(within(dialog).getByText('18')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByLabelText('Some came or went'));
    fireEvent.change(within(dialog).getByLabelText('Change, for example -2 or 5'), { target: { value: '-23' } });
    expect(within(dialog).getByText('?')).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText('Change, for example -2 or 5'), { target: { value: '-2' } });
    expect(within(dialog).getByText('20')).toBeInTheDocument();
  });

  it('asks for the product when stock is received without one', async () => {
    show(<InventoryPage />, '/inventory');
    fireEvent.click(await screen.findByRole('button', { name: 'Receive stock' }));
    const dialog = await screen.findByRole('dialog', { name: 'Receive stock' });
    fireEvent.change(within(dialog).getByLabelText('How many arrived'), { target: { value: '4' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Receive stock' }));
    expect(await within(dialog).findByText('Choose the product that arrived')).toBeInTheDocument();
    expect(inventoryApi.receive).not.toHaveBeenCalled();

    fireEvent.mouseDown(within(dialog).getByLabelText('Product'));
    fireEvent.click(await screen.findByRole('option', { name: /Ghee/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Receive stock' }));
    await waitFor(() => expect(inventoryApi.receive).toHaveBeenCalledWith({ productId: 7, quantity: 4, reason: undefined }));
  });

  it('never overwrites a change made meanwhile: it shows the new stock and saves with the new version', async () => {
    vi.mocked(inventoryApi.adjust).mockRejectedValueOnce(refusal(409, 'Changed by someone else'));
    vi.mocked(productsApi.get).mockResolvedValue({ ...ghee, quantity: 19, version: 5 });
    show(<InventoryPage />, '/inventory');
    fireEvent.click(await screen.findByRole('button', { name: 'Adjust Ghee 1L' }));
    const dialog = await screen.findByRole('dialog', { name: 'Adjust stock' });
    fireEvent.change(within(dialog).getByLabelText('Number on the shelf'), { target: { value: '21' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Damaged' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Adjust stock' }));

    expect(await within(dialog).findByText(/The stock is 19 now, not 22/)).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Number on the shelf')).toHaveValue(21);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Adjust stock' }));
    await waitFor(() => expect(inventoryApi.adjust).toHaveBeenLastCalledWith(
      { productId: 7, newQuantity: 21, delta: undefined, reason: 'Damaged', expectedVersion: 5 }));
  });

  it('asks before typed text is lost, and only then', async () => {
    show(<ProductsPage />, '/products');
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Ghee 1L' }));
    let dialog = await screen.findByRole('dialog', { name: 'Edit product' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Edit Ghee 1L' }));
    dialog = await screen.findByRole('dialog', { name: 'Edit product' });
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'Pure ghee' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Keep editing' }));
    expect(within(dialog).getByLabelText('Name')).toHaveValue('Pure ghee');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Close', hidden: true }));
    fireEvent.click(await screen.findByRole('button', { name: 'Close without saving' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(productsApi.update).not.toHaveBeenCalled();
  });

  it('keeps the form and says why when the server refuses', async () => {
    vi.mocked(productsApi.update).mockRejectedValue(refusal(409, 'This code already belongs to another product'));
    show(<ProductsPage />, '/products');
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Ghee 1L' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit product' });
    fireEvent.change(within(dialog).getByLabelText('Product code (SKU)'), { target: { value: 'OIL-1' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save product' }));
    expect(await within(dialog).findByText('This code already belongs to another product')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Product code (SKU)')).toHaveValue('OIL-1');
  });
});

describe('movements', () => {
  it('asks for a product first and requests nothing', () => {
    show(<MovementsPage />, '/inventory/movements');
    expect(screen.getByText('Which product?')).toBeInTheDocument();
    expect(inventoryApi.listMovements).not.toHaveBeenCalled();
  });

  it('shows in and out in their own columns, with both days included', async () => {
    show(<MovementsPage />, '/inventory/movements?product=7&type=OUT&from=2026-12-01&to=2026-12-20', 'ROLE_EMPLOYEE');
    const table = await screen.findByRole('table', { name: 'Stock movements of Ghee 1L' });
    const cells = within(table).getAllByRole('row').slice(1).map((row) => within(row).getAllByRole('cell').slice(1).map((cell) => cell.textContent));
    expect(cells).toEqual([['9', '20', '', '29'], ['29', '', '7', '22']]);
    expect(inventoryApi.listMovements).toHaveBeenCalledWith(7, {
      page: 0, size: 20, sort: 'createdAt,desc', type: 'OUT', from: '2026-12-01T00:00:00', to: '2026-12-20T23:59:59.999999',
    });

    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(address()).toBe('/inventory/movements?product=7');
  });
});
