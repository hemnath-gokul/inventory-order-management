import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { categoriesApi } from '../api/categoriesApi';
import { customersApi } from '../api/customersApi';
import { inventoryApi } from '../api/inventoryApi';
import { productsApi } from '../api/productsApi';
import { suppliersApi } from '../api/suppliersApi';
import type { CategoryResponse, InventoryItemResponse, ProductResponse } from '../api/types';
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
vi.mock('../api/productsApi', () => ({ productsApi: { list: vi.fn(), create: vi.fn(), update: vi.fn() } }));
vi.mock('../api/suppliersApi', () => ({ suppliersApi: { list: vi.fn(), create: vi.fn() } }));
vi.mock('../api/usersApi', () => ({ usersApi: { list: vi.fn(), create: vi.fn() } }));

const category: CategoryResponse = {
  id: 7, name: 'Grocery', description: null, active: true, createdAt: '', updatedAt: '',
};

const item: InventoryItemResponse = {
  productId: 10, sku: 'RICE-5', name: 'Rice 5kg', categoryId: 7, categoryName: 'Grocery',
  quantity: 12, reorderLevel: 5, status: 'IN_STOCK', version: 3,
};

const product: ProductResponse = {
  id: 20, sku: 'RICE-5', name: 'Rice 5kg', description: null, categoryId: 7, categoryName: 'Grocery',
  supplierId: null, supplierName: null, unitPrice: 249.05, costPrice: null, quantity: 12, reorderLevel: 0,
  lowStock: false, active: true, version: 4, createdAt: '', updatedAt: '',
};

const ARRIVED = 'How many arrived';
const TARGET = 'Number on the shelf';
const DELTA = 'Change, for example -2 or 5';
const REASON = 'Reason';
const CODE = 'Product code (SKU)';
const PRICE = 'Selling price, ₹';
const COST = 'Cost price, ₹ (optional)';
const FIRST = 'First stock (optional)';
const REORDER = 'Reorder level';
const DESCRIPTION = 'Description (optional)';
const CHANGE_WORDS = 'Some came or went';

type Fields = Record<string, string>;

interface FormUnderTest {
  element: ReactElement;
  /** Buttons to press before the form is ready. */
  open: string[];
  /** An option to choose first. */
  choose?: string;
  /** A category to choose first. */
  category?: string;
  submit: string;
  valid: Fields;
  save: () => unknown;
}

const forms = {
  receive: {
    element: <InventoryPage />, open: ['Receive Rice 5kg'], submit: 'Receive stock',
    valid: { [ARRIVED]: '5' }, save: () => inventoryApi.receive,
  },
  adjustTarget: {
    element: <InventoryPage />, open: ['Adjust Rice 5kg'], submit: 'Adjust stock',
    valid: { [TARGET]: '9', [REASON]: 'Count' }, save: () => inventoryApi.adjust,
  },
  adjustDelta: {
    element: <InventoryPage />, open: ['Adjust Rice 5kg'], choose: CHANGE_WORDS, submit: 'Adjust stock',
    valid: { [DELTA]: '-2', [REASON]: 'Damaged' }, save: () => inventoryApi.adjust,
  },
  product: {
    element: <ProductsPage />, open: ['Add product'], category: 'Grocery', submit: 'Add product',
    valid: { [CODE]: 'RICE-10', Name: 'Rice 10kg', [PRICE]: '499.50', [COST]: '410.25', [FIRST]: '4', [REORDER]: '2' },
    save: () => productsApi.create,
  },
  category: {
    element: <CategoriesPage />, open: ['Add category'], submit: 'Add category',
    valid: { Name: 'Snacks' }, save: () => categoriesApi.create,
  },
  supplier: {
    element: <SuppliersPage />, open: ['Add supplier'], submit: 'Add supplier',
    valid: { Name: 'Initech' }, save: () => suppliersApi.create,
  },
  customer: {
    element: <CustomersPage />, open: ['Add customer'], submit: 'Add customer',
    valid: { Name: 'Asha' }, save: () => customersApi.create,
  },
  user: {
    element: <UsersPage />, open: ['Add user'], submit: 'Add user',
    valid: { Name: 'Ravi', Email: 'ravi@example.com', 'First password': 'Password1' }, save: () => usersApi.create,
  },
} satisfies Record<string, FormUnderTest>;

type FormName = keyof typeof forms;

/** Opens the form, fills it with valid values plus the given ones, and returns the dialog. */
async function fill(name: FormName, fields: Fields) {
  const form: FormUnderTest = forms[name];
  renderPage(form.element, { role: 'ROLE_ADMIN', path: '/', initialEntry: '/' });
  for (const button of form.open) {
    const [first] = await screen.findAllByRole('button', { name: button });
    fireEvent.click(first);
  }
  const dialog = await screen.findByRole('dialog');
  if (form.choose) fireEvent.click(within(dialog).getByLabelText(form.choose));
  if (form.category) {
    fireEvent.mouseDown(within(dialog).getByLabelText('Category'));
    fireEvent.click(await screen.findByRole('option', { name: form.category }));
  }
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
    ['receive', ARRIVED, 'Enter how many arrived', ''],
    ['receive', ARRIVED, 'Enter 1 or more', '0'],
    ['receive', ARRIVED, 'Enter 1 or more', '-3'],
    ['receive', 'Reason (optional)', 'Max 255 characters', 'x'.repeat(256)],
    ['adjustTarget', TARGET, 'Enter 0 or more', '-1'],
    ['adjustTarget', TARGET, 'Enter the number on the shelf', ''],
    ['adjustTarget', REASON, 'Enter a reason', ''],
    ['adjustTarget', REASON, 'Enter a reason', '   '],
    ['adjustDelta', DELTA, 'Enter a change that is not 0, for example -2 or 5', '0'],
    ['adjustDelta', DELTA, 'Enter a change that is not 0, for example -2 or 5', ''],
    ['product', CODE, 'Use 2 to 64 letters, numbers, - or _', ''],
    ['product', CODE, 'Use 2 to 64 letters, numbers, - or _', 'RICE 10'],
    ['product', 'Name', 'Enter a name', '  '],
    ['product', 'Name', 'Max 150 characters', 'x'.repeat(151)],
    ['product', PRICE, 'Enter 0 or more', '-0.01'],
    ['product', PRICE, 'Enter a price', ''],
    ['product', PRICE, 'Max 2 decimals', '1.005'],
    ['product', COST, 'Max 2 decimals', '0.001'],
    ['product', REORDER, 'Enter a reorder level', ''],
    ['product', COST, 'Enter 0 or more', '-1'],
    ['product', FIRST, 'Enter 0 or more', '-1'],
    ['product', REORDER, 'Enter 0 or more', '-1'],
    ['product', DESCRIPTION, 'Max 1000 characters', 'x'.repeat(1001)],
    ['category', 'Name', 'Enter a name', ' '],
    ['category', 'Name', 'Max 100 characters', 'x'.repeat(101)],
    ['category', DESCRIPTION, 'Max 255 characters', 'x'.repeat(256)],
    ['supplier', 'Name', 'Enter a name', ''],
    ['supplier', 'Email (optional)', 'This is not a complete email address', 'sales@'],
    ['supplier', 'Phone (optional)', 'Max 30 characters', '1'.repeat(31)],
    ['customer', 'Name', 'Enter a name', ' '],
    ['customer', 'Email (optional)', 'This is not a complete email address', 'asha.example.com'],
    ['customer', 'Address (optional)', 'Max 255 characters', 'x'.repeat(256)],
    ['user', 'Name', 'Enter a name', ''],
    ['user', 'Email', 'Enter an email address', ''],
    ['user', 'Email', 'This is not a complete email address', 'ravi@example'],
    ['user', 'Email', 'Max 150 characters', `${'x'.repeat(150)}@example.com`],
    ['user', 'First password', 'At least 8 characters, with a letter and a number', 'password'],
  ])('%s: checks %s and says "%s"', async (name, label, message, value) => {
    const dialog = await submit(name, { [label]: value });

    expect(await within(dialog).findByText(message)).toBeInTheDocument();
    expect(within(dialog).getByLabelText(label)).toBeInvalid();
    expect(forms[name].save()).not.toHaveBeenCalled();
  });

  // The largest values the database can hold. One more is refused here instead of by the server.
  it.each<[FormName, string, string, string, string]>([
    ['receive', ARRIVED, '2147483647', '2147483648', 'Must not be more than 2147483647'],
    ['adjustTarget', TARGET, '2147483647', '2147483648', 'Must not be more than 2147483647'],
    ['adjustDelta', DELTA, '2147483647', '2147483648', 'Must not be more than 2147483647'],
    ['adjustDelta', DELTA, '-2147483647', '-2147483648', 'Must not be less than -2147483647'],
    ['product', FIRST, '2147483647', '2147483648', 'Must not be more than 2147483647'],
    ['product', REORDER, '2147483647', '99999999999999999999', 'Must not be more than 2147483647'],
    ['product', PRICE, '9999999999.99', '10000000000', 'Must not be more than 9999999999.99'],
    ['product', COST, '9999999999.99', '10000000000.00', 'Must not be more than 9999999999.99'],
  ])('%s: accepts %s up to %s and refuses %s', async (name, label, largest, tooMuch, message) => {
    const dialog = await submit(name, { [label]: tooMuch });
    expect(await within(dialog).findByText(message)).toBeInTheDocument();
    expect(within(dialog).getByLabelText(label)).toBeInvalid();
    expect(forms[name].save()).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByLabelText(label), { target: { value: largest } });
    fireEvent.click(within(dialog).getByRole('button', { name: forms[name].submit }));
    await waitFor(() => expect(forms[name].save()).toHaveBeenCalledTimes(1));
    expect(Object.values(vi.mocked(forms[name].save()).mock.calls[0][0])).toContain(Number(largest));
  });

  it.each<[FormName, string]>([
    ['receive', ARRIVED],
    ['adjustTarget', TARGET],
    ['adjustDelta', DELTA],
    ['product', FIRST],
    ['product', REORDER],
  ])('%s: refuses the decimal 1.5 for %s', async (name, label) => {
    const dialog = await submit(name, { [label]: '1.5' });

    expect(await within(dialog).findByText('Enter a whole number')).toBeInTheDocument();
    expect(within(dialog).getByLabelText(label)).toBeInvalid();
    expect(forms[name].save()).not.toHaveBeenCalled();
  });

  it.each<[FormName, Fields, unknown]>([
    ['receive', { [ARRIVED]: '1', 'Reason (optional)': '  PO-104 ' },
      { productId: 10, quantity: 1, reason: 'PO-104' }],
    ['adjustTarget', { [TARGET]: '0' }, { productId: 10, newQuantity: 0, reason: 'Count', expectedVersion: 3 }],
    ['adjustDelta', {}, { productId: 10, delta: -2, reason: 'Damaged', expectedVersion: 3 }],
    ['product', {}, { sku: 'RICE-10', name: 'Rice 10kg', categoryId: 7, supplierId: null, unitPrice: 499.5, costPrice: 410.25, quantity: 4, reorderLevel: 2 }],
    ['product', { [PRICE]: '0', [COST]: '0', [FIRST]: '0', [REORDER]: '0' },
      { sku: 'RICE-10', name: 'Rice 10kg', categoryId: 7, supplierId: null, unitPrice: 0, costPrice: 0, quantity: 0, reorderLevel: 0 }],
    ['product', { [COST]: '', [FIRST]: '' },
      { sku: 'RICE-10', name: 'Rice 10kg', categoryId: 7, supplierId: null, unitPrice: 499.5, costPrice: null, reorderLevel: 2 }],
    ['category', { Name: ' Snacks ', [DESCRIPTION]: '' }, { name: 'Snacks' }],
    ['supplier', { 'Email (optional)': ' sales@initech.example ' }, { name: 'Initech', email: 'sales@initech.example' }],
    ['customer', { 'Email (optional)': '', 'Phone (optional)': ' 98765 43210 ' }, { name: 'Asha', phone: '98765 43210' }],
    ['user', {}, { fullName: 'Ravi', email: 'ravi@example.com', password: 'Password1', role: 'EMPLOYEE' }],
  ])('%s: sends %j as numbers and trimmed text', async (name, fields, payload) => {
    await submit(name, fields);

    await waitFor(() => expect(forms[name].save()).toHaveBeenCalledTimes(1));
    // Optional fields that were left empty are sent as undefined, which toEqual ignores.
    expect(vi.mocked(forms[name].save()).mock.calls[0][0]).toEqual(payload);
  });

  it('works with the keyboard, and the message goes away once the value is corrected', async () => {
    const user = userEvent.setup();
    const dialog = await fill('receive', { [ARRIVED]: '0' });
    const quantity = within(dialog).getByLabelText(ARRIVED);

    await user.type(quantity, '{Enter}');
    expect(await within(dialog).findByText('Enter 1 or more')).toBeInTheDocument();
    expect(quantity).toHaveFocus();

    await user.clear(quantity);
    await user.type(quantity, '6');
    await waitFor(() => expect(within(dialog).queryByText('Enter 1 or more')).not.toBeInTheDocument());

    await user.type(quantity, '{Enter}');
    await waitFor(() =>
      expect(inventoryApi.receive).toHaveBeenCalledWith({ productId: 10, quantity: 6, reason: undefined }));
  });

  // Browsers give '' for text they cannot read, such as "415e", although it is still visible in the field.
  it.each([COST, FIRST])('product: refuses text the browser cannot read in %s', async (label) => {
    const dialog = await fill('product', { [label]: '' });
    Object.defineProperty(within(dialog).getByLabelText(label), 'validity', { value: { badInput: true } });

    fireEvent.click(within(dialog).getByRole('button', { name: 'Add product' }));

    expect(await within(dialog).findByText('Enter a number, or leave this empty')).toBeInTheDocument();
    expect(productsApi.create).not.toHaveBeenCalled();
  });

  it('adjust: a wrong value in the hidden field does not block the visible one', async () => {
    const dialog = await fill('adjustTarget', { [TARGET]: '1.5' });
    fireEvent.click(within(dialog).getByLabelText(CHANGE_WORDS));
    fireEvent.change(within(dialog).getByLabelText(DELTA), { target: { value: '-2' } });

    fireEvent.click(within(dialog).getByRole('button', { name: 'Adjust stock' }));

    await waitFor(() => expect(inventoryApi.adjust).toHaveBeenCalledWith(
      { productId: 10, newQuantity: undefined, delta: -2, reason: 'Count', expectedVersion: 3 }));
  });

  describe('editing a product', () => {
    const saved = {
      sku: 'RICE-5', name: 'Rice 5kg', categoryId: 7, supplierId: null,
      unitPrice: 249.05, costPrice: null, reorderLevel: 0, expectedVersion: 4,
    };

    async function openEdit(changes: Partial<ProductResponse> = {}) {
      vi.mocked(productsApi.list).mockResolvedValue(page([{ ...product, ...changes }]));
      renderPage(<ProductsPage />, { role: 'ROLE_ADMIN', path: '/', initialEntry: '/' });
      fireEvent.click(await screen.findByRole('button', { name: 'Edit Rice 5kg' }));
      return screen.findByRole('dialog');
    }

    const change = (dialog: HTMLElement, label: string, value: string) =>
      fireEvent.change(within(dialog).getByLabelText(label), { target: { value } });
    const save = (dialog: HTMLElement) =>
      fireEvent.click(within(dialog).getByRole('button', { name: 'Save product' }));

    it('keeps every number, and an unknown cost stays unknown, when only the name changes', async () => {
      const dialog = await openEdit();
      change(dialog, 'Name', 'Basmati 5kg');
      save(dialog);

      await waitFor(() => expect(productsApi.update).toHaveBeenCalledWith(20, { ...saved, name: 'Basmati 5kg' }));
    });

    it('removes a saved cost when the field is cleared', async () => {
      const dialog = await openEdit({ costPrice: 180.1 });
      expect(within(dialog).getByLabelText(COST)).toHaveValue(180.1);
      change(dialog, COST, '');
      save(dialog);

      await waitFor(() => expect(productsApi.update).toHaveBeenCalledWith(20, saved));
    });

    it.each([[PRICE, 'Enter a price'], [REORDER, 'Enter a reorder level']])(
      'refuses to save after %s was cleared, and keeps the other values', async (label, message) => {
        const dialog = await openEdit();
        change(dialog, 'Name', 'Basmati 5kg');
        change(dialog, label, '');
        save(dialog);

        expect(await within(dialog).findByText(message)).toBeInTheDocument();
        expect(within(dialog).getByLabelText(label)).toHaveFocus();
        expect(within(dialog).getByLabelText('Name')).toHaveValue('Basmati 5kg');
        expect(productsApi.update).not.toHaveBeenCalled();
      });

    it('keeps the typed values when the server refuses, and saves only once per press', async () => {
      let refuse: (reason: Error) => void = () => undefined;
      vi.mocked(productsApi.update).mockReturnValueOnce(new Promise((_resolve, reject) => { refuse = reject; }));
      const dialog = await openEdit();
      change(dialog, PRICE, '260.10');
      save(dialog);

      const saving = await within(dialog).findByRole('button', { name: 'Saving…' });
      expect(saving).toBeDisabled();
      fireEvent.click(saving);
      refuse(new Error('Someone else changed this product'));

      expect(await screen.findByText('Someone else changed this product')).toBeInTheDocument();
      expect(within(dialog).getByLabelText(PRICE)).toHaveValue(260.1);
      expect(productsApi.update).toHaveBeenCalledTimes(1);
    });

    it('shows the saved values again after a cancelled edit', async () => {
      const dialog = await openEdit();
      change(dialog, PRICE, '');
      fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
      fireEvent.click(await screen.findByRole('button', { name: 'Close without saving' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

      fireEvent.click(screen.getByRole('button', { name: 'Edit Rice 5kg' }));
      expect(within(await screen.findByRole('dialog')).getByLabelText(PRICE)).toHaveValue(249.05);
      expect(productsApi.update).not.toHaveBeenCalled();
    });
  });
});
