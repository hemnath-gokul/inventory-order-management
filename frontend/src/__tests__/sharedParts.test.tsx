import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DataTable, type DataTableColumn } from '../components/DataTable';
import { SearchField } from '../components/FilterBar';
import { GuardedButton } from '../components/GuardedButton';
import { PageFrame } from '../components/PageFrame';
import { SidePanel } from '../components/SidePanel';
import { StatusLabel } from '../components/StatusLabel';
import { StockLevel } from '../components/StockLevel';
import { AuthContext, type AuthContextValue } from '../context/auth-context';
import { useListParams } from '../hooks/useListParams';
import { stockStatus } from '../utils/stock';
import { useState } from 'react';

describe('StockLevel', () => {
  it.each([
    [0, 15, '0', 'true', 'OUT_OF_STOCK'],
    [15, 15, '33', 'true', 'LOW_STOCK'],
    [16, 15, '36', 'false', 'IN_STOCK'],
    [45, 15, '100', 'false', 'IN_STOCK'],
    [900, 15, '100', 'false', 'IN_STOCK'],
    [-2, 15, '0', 'true', 'OUT_OF_STOCK'],
  ])('%i left, reorder at %i', (quantity, reorderLevel, share, low, status) => {
    render(<StockLevel quantity={quantity} reorderLevel={reorderLevel} />);
    const level = screen.getByTestId('stock-level');
    expect(level).toHaveAttribute('data-share', share);
    expect(level).toHaveAttribute('data-low', low);
    expect(level).toHaveAttribute('aria-hidden', 'true');
    expect(stockStatus(quantity, reorderLevel)).toBe(status);
  });

  it('has no mark without a reorder level', () => {
    render(<StockLevel quantity={5} reorderLevel={0} />);
    expect(screen.getByTestId('stock-level').children).toHaveLength(1);
  });
});

describe('StatusLabel', () => {
  it('always has a word', () => {
    render(<StatusLabel status="OUT_OF_STOCK" />);
    expect(screen.getByText('Out of stock')).toBeInTheDocument();
  });
});

function List() {
  const list = useListParams(['status', 'search'] as const, { sortField: 'createdAt', sortDirection: 'desc' });
  const { search } = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <output data-testid="address">{search}</output>
      <output data-testid="state">{JSON.stringify([list.page, list.size, list.sort, list.filters, list.activeFilters])}</output>
      <button onClick={() => list.setFilter('status', 'LOW')}>filter</button>
      <button onClick={() => list.setPage(2)}>page 3</button>
      <button onClick={() => list.setSize(50)}>size</button>
      <button onClick={() => list.toggleSort('total')}>sort</button>
      <button onClick={list.clearFilters}>clear</button>
      <button onClick={() => navigate('?search=milk')}>elsewhere</button>
      <SearchField label="Search orders" value={list.filters.search} onChange={(text) => list.setFilter('search', text)} />
    </>
  );
}

const renderList = (address: string) => render(<MemoryRouter initialEntries={[address]}><List /></MemoryRouter>);
const state = () => JSON.parse(screen.getByTestId('state').textContent!);

describe('useListParams and SearchField', () => {
  it('reads the address, and ignores what makes no sense', () => {
    renderList('/orders?page=3&size=50&sort=total,asc&status=LOW');
    expect(state()).toEqual([2, 50, 'total,asc', { status: 'LOW', search: '' }, 1]);
  });

  it.each(['?page=-1', '?page=abc', '?page=1.5', '?size=7', '?size=100000', '?sort=,desc'])('%s becomes the normal list', (address) => {
    renderList(address);
    expect(state().slice(0, 2)).toEqual([0, 20]);
    expect(state()[2]).toBe('createdAt,desc');
  });

  it('a new filter, size or sorting begins at the first page again', async () => {
    const user = userEvent.setup();
    renderList('/orders');
    for (const name of ['filter', 'size', 'sort']) {
      await user.click(screen.getByText('page 3'));
      expect(state()[0]).toBe(2);
      await user.click(screen.getByText(name));
      expect(state()[0]).toBe(0);
    }
    expect(state()).toEqual([0, 50, 'total,asc', { status: 'LOW', search: '' }, 1]);
    await user.click(screen.getByText('sort'));
    expect(state()[2]).toBe('total,desc');
    await user.click(screen.getByText('clear'));
    expect(state()[4]).toBe(0);
  });

  it('writes the text once after a pause, and follows a change from outside', async () => {
    const user = userEvent.setup();
    renderList('/orders');
    const field = screen.getByRole('searchbox', { name: 'Search orders' });
    await user.type(field, 'rice');
    expect(screen.getByTestId('address')).toBeEmptyDOMElement();
    await vi.waitFor(() => expect(screen.getByTestId('address')).toHaveTextContent('?search=rice'));
    await user.click(screen.getByText('elsewhere'));
    expect(field).toHaveValue('milk');
    await user.click(screen.getByText('clear'));
    expect(field).toHaveValue('');
  });
});

interface Row { id: number; name: string; total: number }
const columns = (press: () => void): DataTableColumn<Row>[] => [
  { id: 'name', label: 'Name', sortField: 'name', phone: 'name', render: (row) => row.name },
  { id: 'total', label: 'Total', sortField: 'total', numeric: true, phone: 'number', render: (row) => row.total },
  { id: 'extra', label: 'Supplier', render: () => 'Acme' },
  { id: 'secret', label: 'Hidden', phone: 'hidden', render: () => 'not here' },
  { id: 'actions', label: 'Actions', phone: 'actions', render: () => <button onClick={press}>Receive</button> },
];

function renderTable(over: Partial<Parameters<typeof DataTable<Row>>[0]> = {}) {
  const calls = { sort: vi.fn(), row: vi.fn(), press: vi.fn(), page: vi.fn() };
  render(
    <DataTable<Row>
      label="Orders" columns={columns(calls.press)} rows={[{ id: 1, name: 'Rice', total: 20 }]} rowKey={(row) => row.id}
      totalElements={45} page={0} rowsPerPage={20} sortField="total" sortDirection="desc"
      onPageChange={calls.page} onRowsPerPageChange={vi.fn()} onSortChange={calls.sort} onRowClick={calls.row} {...over}
    />,
  );
  return calls;
}

describe('DataTable', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('names its sorting, and a button in a row does not open the row', async () => {
    const user = userEvent.setup();
    const calls = renderTable();
    expect(screen.getByRole('columnheader', { name: /Total/ })).toHaveAttribute('aria-sort', 'descending');
    await user.click(screen.getByRole('button', { name: 'Receive' }));
    expect(calls.press).toHaveBeenCalledOnce();
    expect(calls.row).not.toHaveBeenCalled();
    await user.click(screen.getByText('Rice'));
    expect(calls.row).toHaveBeenCalledOnce();
  });

  it('becomes rows of two lines on a phone, with sorting and buttons', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('max-width'), media: query, addListener: vi.fn(), removeListener: vi.fn(),
      addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    const user = userEvent.setup();
    const calls = renderTable();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    const row = within(screen.getByRole('list', { name: 'Orders' })).getByRole('listitem');
    expect(row).toHaveTextContent(/Rice20Supplier:AcmeReceive/);
    expect(row).not.toHaveTextContent('not here');
    await user.click(within(row).getByRole('button', { name: 'Receive' }));
    expect(calls.row).not.toHaveBeenCalled();
    await user.click(screen.getByRole('combobox', { name: 'Sort by' }));
    await user.click(screen.getByRole('option', { name: 'Name' }));
    expect(calls.sort).toHaveBeenCalledWith('name');
  });

  it('keeps the old rows while new ones load', () => {
    renderTable({ loading: true });
    expect(screen.getByText('Rice')).toBeInTheDocument();
  });
});

describe('SidePanel', () => {
  it('takes the focus, closes with Escape, and gives the focus back', async () => {
    const user = userEvent.setup();
    function Page() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button onClick={() => setOpen(true)}>Open</button>
          <SidePanel open={open} title="Order 7" onClose={() => setOpen(false)}>Details</SidePanel>
        </>
      );
    }
    render(<Page />);
    await user.click(screen.getByText('Open'));
    const panel = screen.getByRole('dialog', { name: 'Order 7' });
    expect(panel.parentElement).toContainElement(document.activeElement as HTMLElement);
    await user.keyboard('{Escape}');
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByText('Open')).toHaveFocus();
  });
});

describe('GuardedButton', () => {
  const press = vi.fn();
  beforeEach(() => press.mockClear());
  const renderAs = (role: string) =>
    render(
      <AuthContext.Provider value={{ user: { role } } as unknown as AuthContextValue}>
        <GuardedButton onClick={press} type="submit">Add product</GuardedButton>
      </AuthContext.Provider>,
    );

  it('works for staff', async () => {
    renderAs('ROLE_EMPLOYEE');
    await userEvent.click(screen.getByRole('button', { name: 'Add product' }));
    expect(press).toHaveBeenCalledOnce();
  });

  it('does nothing in the demo and says why', async () => {
    renderAs('ROLE_DEMO');
    const button = screen.getByRole('button', { name: 'Add product' });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveAttribute('type', 'button');
    await userEvent.click(button);
    expect(press).not.toHaveBeenCalled();
    expect(await screen.findByText('The demo is read-only')).toBeInTheDocument();
  });
});

describe('PageFrame', () => {
  it('offers a reload when a page of an older version is gone', () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    const Gone = () => { throw new TypeError('Failed to fetch dynamically imported module: /assets/x.js'); };
    render(<PageFrame><Gone /></PageFrame>);
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument();
    quiet.mockRestore();
  });
});
