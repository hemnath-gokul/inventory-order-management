import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

const SIZES = [10, 20, 50, 100];

interface Defaults {
  sortField: string;
  sortDirection: 'asc' | 'desc';
}

/**
 * Filters, page and sorting of a list, kept in the address. So back, reload and a shared link show the same list.
 * The page is counted from 1 in the address and from 0 for the server.
 */
export function useListParams<F extends string>(filterNames: readonly F[], defaults: Defaults) {
  const [params, setParams] = useSearchParams();

  const change = useCallback(
    (values: Record<string, string | null>, keepPage = false) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (!keepPage) next.delete('page');
          for (const [name, value] of Object.entries(values)) {
            if (value) next.set(name, value);
            else next.delete(name);
          }
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );

  const [field, direction] = (params.get('sort') ?? '').split(',');
  const sortField = field || defaults.sortField;
  const sortDirection: 'asc' | 'desc' =
    direction === 'asc' || direction === 'desc' ? direction : field ? 'asc' : defaults.sortDirection;
  const pageNumber = Number(params.get('page'));
  const size = Number(params.get('size'));

  const filters = useMemo(
    () => Object.fromEntries(filterNames.map((name) => [name, params.get(name) ?? ''])) as Record<F, string>,
    // The names are a constant list of the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [params],
  );

  return {
    filters,
    page: Number.isInteger(pageNumber) && pageNumber > 0 ? pageNumber - 1 : 0,
    size: SIZES.includes(size) ? size : 20,
    sortField,
    sortDirection,
    sort: `${sortField},${sortDirection}`,
    activeFilters: filterNames.filter((name) => filters[name]).length,
    setFilter: (name: F, value: string) => change({ [name]: value }),
    clearFilters: () => change(Object.fromEntries(filterNames.map((name) => [name, null]))),
    setPage: (page: number) => change({ page: page > 0 ? String(page + 1) : null }, true),
    setSize: (rows: number) => change({ size: rows === 20 ? null : String(rows) }),
    toggleSort: (name: string) =>
      change({ sort: `${name},${sortField === name && sortDirection === 'asc' ? 'desc' : 'asc'}` }),
  };
}
