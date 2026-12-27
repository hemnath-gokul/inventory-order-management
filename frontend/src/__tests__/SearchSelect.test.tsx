import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SearchSelect, type SelectSource } from '../components/SearchSelect';
import { page } from '../test/purchaseOrderTestUtils';

interface Shop { id: number; name: string }

const shops: Shop[] = Array.from({ length: 1000 }, (_, i) => ({ id: i + 1, name: `Shop ${String(i + 1).padStart(4, '0')}` }));
const answer = ({ size, search }: { size: number; search?: string }) => {
  const all = shops.filter((s) => !search || s.name.toLowerCase().includes(search.toLowerCase()));
  return { ...page(all.slice(0, size)), totalElements: all.length };
};
const list = vi.fn();
const one = vi.fn();
const source: SelectSource<Shop> = { key: ['shops'], list, one, label: (s) => s.name };

function Field({ start = '', emptyLabel }: { start?: string; emptyLabel?: string }) {
  const [value, setValue] = useState(start);
  return (
    <>
      <SearchSelect source={source} label="Shop" value={value} onChange={(id) => setValue(id)} emptyLabel={emptyLabel} />
      <output data-testid="value">{value}</output>
    </>
  );
}

function renderField(props: { start?: string; emptyLabel?: string } = {}) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <Field {...props} />
    </QueryClientProvider>,
  );
  return { user: userEvent.setup(), field: screen.getByRole('combobox', { name: 'Shop' }) };
}

describe('SearchSelect', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    list.mockImplementation(async (params) => answer(params));
    one.mockImplementation(async (id: number) => shops[id - 1]);
  });

  it.each(['0101', '1000'])('finds entry %s, which the old list never showed', async (number) => {
    const { user, field } = renderField();
    await user.click(field);
    expect(await screen.findByText('980 more. Type to search.')).toBeInTheDocument();

    await user.type(field, number);
    await user.click(await screen.findByRole('option', { name: `Shop ${number}` }));

    expect(screen.getByTestId('value')).toHaveTextContent(String(Number(number)));
    expect(field).toHaveValue(`Shop ${number}`);
  });

  it.each([
    ['nothing chosen', { emptyLabel: 'All shops' }],
    ['an entry of the first page', { start: '3', emptyLabel: 'All shops' }],
    ['an entry beyond it', { start: '900', emptyLabel: 'All shops' }],
    ['a required field', { start: '3' }],
  ])('keeps what is typed while the list arrives, with %s', async (_name, props) => {
    const { user, field } = renderField(props);
    await user.click(field);
    await screen.findByRole('option', { name: 'Shop 0003' });
    await user.clear(field);
    for (const [index, key] of [...'0101'].entries()) {
      await user.keyboard(key);
      expect(field).toHaveValue('0101'.slice(0, index + 1));
    }
    await user.click(await screen.findByRole('option', { name: 'Shop 0101' }));
    expect(list.mock.calls.map(([params]) => params.search)).toEqual([undefined, '0101']);
    expect(field).toHaveValue('Shop 0101');
  });

  it('asks for nothing before it is opened, and once for a whole word', async () => {
    const { user, field } = renderField();
    expect(list).not.toHaveBeenCalled();

    await user.click(field);
    await user.type(field, '0777');
    await screen.findByRole('option', { name: 'Shop 0777' });

    expect(list.mock.calls.map(([params]) => params.search)).toEqual([undefined, '0777']);
  });

  it('never shows the late answer to an earlier text', async () => {
    let answerFirst = () => {};
    list.mockImplementation((params) =>
      params.search === '0001'
        ? new Promise((resolve) => { answerFirst = () => resolve(answer(params)); })
        : Promise.resolve(answer(params)));
    const { user, field } = renderField();
    await user.click(field);
    await user.type(field, '0001');
    await waitFor(() => expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ search: '0001' })));
    await user.clear(field);
    await user.type(field, '0002');
    await screen.findByRole('option', { name: 'Shop 0002' });

    answerFirst();

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByRole('option', { name: 'Shop 0001' })).not.toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Shop 0002' })).toBeInTheDocument();
  });

  it('works with the keyboard only', async () => {
    const { user, field } = renderField();
    await user.tab();
    expect(field).toHaveFocus();
    await user.keyboard('0500');
    await screen.findByRole('option', { name: 'Shop 0500' });
    await user.keyboard('{ArrowDown}{Enter}');
    expect(screen.getByTestId('value')).toHaveTextContent('500');
  });

  it('shows the name of an entry chosen earlier, and "none" can be chosen again', async () => {
    const { user, field } = renderField({ start: '900', emptyLabel: 'All shops' });
    await waitFor(() => expect(field).toHaveValue('Shop 0900'));

    await user.click(field);
    await user.click(await screen.findByRole('option', { name: 'All shops' }));

    expect(screen.getByTestId('value')).toBeEmptyDOMElement();
    expect(field).toHaveValue('All shops');
  });

  it('keeps the chosen entry when the text matches nothing', async () => {
    const { user, field } = renderField({ start: '3' });
    await waitFor(() => expect(field).toHaveValue('Shop 0003'));
    await user.click(field);
    await user.clear(field);
    await user.type(field, 'nothing like this');
    expect(await screen.findByText('Nothing found')).toBeInTheDocument();
    await user.tab();
    await waitFor(() => expect(field).toHaveValue('Shop 0003'));
    expect(screen.getByTestId('value')).toHaveTextContent('3');
  });

  it('says when there is no connection, and tries again when opened again', async () => {
    list.mockRejectedValueOnce(new Error('Network Error'));
    const { user, field } = renderField();
    await user.click(field);
    expect(await screen.findByText(/did not load/)).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await user.click(field);
    expect(await screen.findByRole('option', { name: 'Shop 0001' })).toBeInTheDocument();
  });
});
