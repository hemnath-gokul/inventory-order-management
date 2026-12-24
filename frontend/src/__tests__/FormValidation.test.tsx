import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { categoriesApi } from '../api/categoriesApi';
import { customersApi } from '../api/customersApi';
import { inventoryApi } from '../api/inventoryApi';
import { productsApi } from '../api/productsApi';
import { suppliersApi } from '../api/suppliersApi';
import type { CategoryResponse, InventoryItemResponse } from '../api/types';
import { usersApi } from '../api/usersApi';
import { CategoriesPage } from '../pages/CategoriesPage';
import { CustomersPage } from '../pages/CustomersPage';
import { InventoryPage } from '../pages/InventoryPage';
import { ProductsPage } from '../pages/ProductsPage';
import { SuppliersPage } from '../pages/SuppliersPage';
import { UsersPage } from '../pages/UsersPage';
import { page, renderPage } from '../test/purchaseOrderTestUtils';

// Every form through its real page, so a new version of the validation library cannot change a rule unnoticed.
vi.mock('../api/categoriesApi', () => ({ categoriesApi: { list: vi.fn(), create: vi.fn() } }));
vi.mock('../api/customersApi', () => ({ customersApi: { list: vi.fn(), create: vi.fn() } }));
vi.mock('../api/inventoryApi', () => ({ inventoryApi: { list: vi.fn(), receive: vi.fn(), adjust: vi.fn() } }));
vi.mock('../api/productsApi', () => ({ productsApi: { list: vi.fn(), create: vi.fn() } }));
vi.mock('../api/suppliersApi', () => ({ suppliersApi: { list: vi.fn(), create: vi.fn() } }));
vi.mock('../api/usersApi', () => ({ usersApi: { list: vi.fn(), create: vi.fn() } }));

const category: CategoryResponse = {
  id: 7, name: 'Grocery', description: null, active: true, createdAt: '', updatedAt: '',
};

const item: InventoryItemResponse = {
  productId: 10, sku: 'RICE-5', name: 'Rice 5kg', categoryId: 7, categoryName: 'Grocery',
  quantity: 12, reorderLevel: 5, status: 'IN_STOCK', version: 3,
};

const TARGET = 'New target quantity';
const DELTA = 'Stock delta (e.g. -2 or 5)';
const REASON = 'Reason (required)';

type Fields = Record<string, string>;

interface FormUnderTest {
  element: ReactElement;
  /** Buttons to press before the form is ready. */
  open: string[];
  submit: string;
  valid: Fields;
  save: () => unknown;
}

const forms = {
  receive: {
    element: <InventoryPage />, open: ['Receive'], submit: 'Confirm Receipt',
    valid: { 'Quantity to receive': '5' }, save: () => inventoryApi.receive,
  },
  adjustTarget: {
    element: <InventoryPage />, open: ['Adjust'], submit: 'Apply Adjustment',
    valid: { [TARGET]: '9', [REASON]: 'Count' }, save: () => inventoryApi.adjust,
  },
  adjustDelta: {
    element: <InventoryPage />, open: ['Adjust', 'Signed Delta (+/-)'], submit: 'Apply Adjustment',
    valid: { [DELTA]: '-2', [REASON]: 'Damaged' }, save: () => inventoryApi.adjust,
  },
  product: {
    element: <ProductsPage />, open: ['Create Product'], submit: 'Create Product',
    valid: { SKU: 'RICE-10', Name: 'Rice 10kg', 'Unit Price': '499.50', 'Cost Price': '410.25', 'Initial Quantity': '4', 'Reorder Level': '2' },
    save: () => productsApi.create,
  },
  category: {
    element: <CategoriesPage />, open: ['Create Category'], submit: 'Create Category',
    valid: { Name: 'Snacks' }, save: () => categoriesApi.create,
  },
  supplier: {
    element: <SuppliersPage />, open: ['Create Supplier'], submit: 'Create Supplier',
    valid: { 'Supplier Name': 'Initech' }, save: () => suppliersApi.create,
  },
  customer: {
    element: <CustomersPage />, open: ['Create Customer'], submit: 'Create Customer',
    valid: { 'Customer name': 'Asha' }, save: () => customersApi.create,
  },
  user: {
    element: <UsersPage />, open: ['Create User'], submit: 'Create User',
    valid: { 'Full Name': 'Ravi', Email: 'ravi@example.com', Password: 'Password1' }, save: () => usersApi.create,
  },
} satisfies Record<string, FormUnderTest>;

type FormName = keyof typeof forms;

/** Opens the form, fills it with valid values plus the given ones, and returns the dialog. */
async function fill(name: FormName, fields: Fields) {
  const form: FormUnderTest = forms[name];
  renderPage(form.element, { role: 'ROLE_ADMIN', path: '/', initialEntry: '/' });
  for (const button of form.open) {
    const [first] = await screen.findAllByRole('button', { name: button });
    // A page button is ready once the list has loaded.
    if (button === 'Create Product') await waitFor(() => expect(productsApi.list).toHaveBeenCalled());
    fireEvent.click(first);
  }
  const dialog = await screen.findByRole('dialog');
  for (const [label, value] of Object.entries({ ...form.valid, ...fields })) {
    fireEvent.change(within(dialog).getByLabelText(label), { target: { value } });
  }
  return dialog;
}

async function submit(name: FormName, fields: Fields = {}) {
  const dialog = await fill(name, fields);
  fireEvent.click(within(dialog).getByRole('button', { name: forms[name].submit }));
  return dialog;
}

describe('form validation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(categoriesApi.list).mockResolvedValue(page([category]));
    vi.mocked(customersApi.list).mockResolvedValue(page([]));
    vi.mocked(inventoryApi.list).mockResolvedValue(page([item]));
    vi.mocked(productsApi.list).mockResolvedValue(page([]));
    vi.mocked(suppliersApi.list).mockResolvedValue(page([]));
    vi.mocked(usersApi.list).mockResolvedValue(page([]));
  });

  it.each<[FormName, string, string, string]>([
    ['receive', 'Quantity to receive', 'Quantity must be at least 1', ''],
    ['receive', 'Quantity to receive', 'Quantity must be at least 1', '0'],
    ['receive', 'Quantity to receive', 'Quantity must be at least 1', '-3'],
    ['receive', 'Reason / reference note (optional)', 'Max 255 characters', 'x'.repeat(256)],
    ['adjustTarget', TARGET, 'Must be >= 0', '-1'],
    ['adjustTarget', REASON, 'Reason is required for adjustments', ''],
    ['adjustTarget', REASON, 'Reason is required for adjustments', '   '],
    ['adjustDelta', DELTA, 'Enter a non-zero signed delta (e.g. -2 or +5)', '0'],
    ['adjustDelta', DELTA, 'Enter a non-zero signed delta (e.g. -2 or +5)', ''],
    ['product', 'SKU', 'SKU must be 2–64 chars (letters, digits, hyphens, underscores)', ''],
    ['product', 'SKU', 'SKU must be 2–64 chars (letters, digits, hyphens, underscores)', 'RICE 10'],
    ['product', 'Name', 'Product name is required', '  '],
    ['product', 'Name', 'Max 150 characters', 'x'.repeat(151)],
    ['product', 'Unit Price', 'Unit price must be >= 0', '-0.01'],
    ['product', 'Cost Price', 'Cost price must be >= 0', '-1'],
    ['product', 'Initial Quantity', 'Quantity must be >= 0', '-1'],
    ['product', 'Reorder Level', 'Reorder level must be >= 0', '-1'],
    ['product', 'Description', 'Max 1000 characters', 'x'.repeat(1001)],
    ['category', 'Name', 'Category name is required', ' '],
    ['category', 'Name', 'Max 100 characters', 'x'.repeat(101)],
    ['category', 'Description', 'Max 255 characters', 'x'.repeat(256)],
    ['supplier', 'Supplier Name', 'Supplier name is required', ''],
    ['supplier', 'Email', 'Enter a valid email', 'sales@'],
    ['supplier', 'Phone', 'Max 30 characters', '1'.repeat(31)],
    ['customer', 'Customer name', 'Customer name is required', ' '],
    ['customer', 'Email', 'Enter a valid email address', 'asha.example.com'],
    ['customer', 'Address', 'Max 255 characters', 'x'.repeat(256)],
    ['user', 'Full Name', 'Full name is required', ''],
    ['user', 'Email', 'Email is required', ''],
    ['user', 'Email', 'Enter a valid email', 'ravi@example'],
    ['user', 'Email', 'Max 150 characters', `${'x'.repeat(150)}@example.com`],
    ['user', 'Password', 'At least 8 characters with 1 letter and 1 digit', 'password'],
  ])('%s: checks %s and says "%s"', async (name, label, message, value) => {
    const dialog = await submit(name, { [label]: value });

    expect(await within(dialog).findByText(message)).toBeInTheDocument();
    expect(within(dialog).getByLabelText(label)).toBeInvalid();
    expect(forms[name].save()).not.toHaveBeenCalled();
  });

  it.each<[FormName, string]>([
    ['receive', 'Quantity to receive'],
    ['adjustTarget', TARGET],
    ['adjustDelta', DELTA],
    ['product', 'Initial Quantity'],
    ['product', 'Reorder Level'],
  ])('%s: refuses the decimal 1.5 for %s', async (name, label) => {
    const dialog = await submit(name, { [label]: '1.5' });

    expect(await within(dialog).findByText('Enter a whole number')).toBeInTheDocument();
    expect(within(dialog).getByLabelText(label)).toBeInvalid();
    expect(forms[name].save()).not.toHaveBeenCalled();
  });

  it.each<[FormName, Fields, unknown]>([
    ['receive', { 'Quantity to receive': '1', 'Reason / reference note (optional)': '  PO-104 ' },
      { productId: 10, quantity: 1, reason: 'PO-104' }],
    ['adjustTarget', { [TARGET]: '0' }, { productId: 10, newQuantity: 0, reason: 'Count', expectedVersion: 3 }],
    ['adjustDelta', {}, { productId: 10, delta: -2, reason: 'Damaged', expectedVersion: 3 }],
    ['product', {}, { sku: 'RICE-10', name: 'Rice 10kg', categoryId: 7, supplierId: null, unitPrice: 499.5, costPrice: 410.25, quantity: 4, reorderLevel: 2 }],
    ['category', { Name: ' Snacks ', Description: '' }, { name: 'Snacks' }],
    ['supplier', { Email: ' sales@initech.example ' }, { name: 'Initech', email: 'sales@initech.example' }],
    ['customer', { Email: '', Phone: ' 98765 43210 ' }, { name: 'Asha', phone: '98765 43210' }],
    ['user', {}, { fullName: 'Ravi', email: 'ravi@example.com', password: 'Password1', role: 'EMPLOYEE' }],
  ])('%s: sends %j as numbers and trimmed text', async (name, fields, payload) => {
    await submit(name, fields);

    await waitFor(() => expect(forms[name].save()).toHaveBeenCalledTimes(1));
    // Optional fields that were left empty are sent as undefined, which toEqual ignores.
    expect(vi.mocked(forms[name].save()).mock.calls[0][0]).toEqual(payload);
  });

  it('works with the keyboard, and the message goes away once the value is corrected', async () => {
    const user = userEvent.setup();
    const dialog = await fill('receive', { 'Quantity to receive': '0' });
    const quantity = within(dialog).getByLabelText('Quantity to receive');

    await user.type(quantity, '{Enter}');
    expect(await within(dialog).findByText('Quantity must be at least 1')).toBeInTheDocument();
    expect(quantity).toHaveFocus();

    await user.clear(quantity);
    await user.type(quantity, '6');
    await waitFor(() => expect(within(dialog).queryByText('Quantity must be at least 1')).not.toBeInTheDocument());

    await user.type(quantity, '{Enter}');
    await waitFor(() =>
      expect(inventoryApi.receive).toHaveBeenCalledWith({ productId: 10, quantity: 6, reason: undefined }));
  });
});
