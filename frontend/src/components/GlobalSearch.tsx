import { useEffect, useId, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Box, Button, Dialog, IconButton, InputBase, Tooltip, Typography } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { useNavigate } from 'react-router-dom';
import { customersApi } from '../api/customersApi';
import { ordersApi } from '../api/ordersApi';
import { productsApi } from '../api/productsApi';
import { useAuth } from '../hooks/useAuth';
import { useDebounce } from '../hooks/useDebounce';
import { useWindowSize } from '../hooks/useWindowSize';
import { NAVIGATION, STOCK_TABS } from '../layouts/navigation';
import { formatCurrency } from '../utils/formatters';
import { HIDDEN } from '../utils/hidden';

interface Hit {
  group: string;
  id: string;
  title: string;
  note: string;
  to: string;
}

const MIN_LETTERS = 2;

/** One field for everything: pages at once, products, orders and customers after two letters. */
export function GlobalSearch() {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const { isNarrow } = useWindowSize();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <>
      {isNarrow ? (
        <Tooltip title="Search">
          <IconButton aria-label="Search" color="inherit" onClick={() => setOpen(true)}>
            <SearchIcon />
          </IconButton>
        </Tooltip>
      ) : (
        <Button
          variant="outlined"
          onClick={() => setOpen(true)}
          startIcon={<SearchIcon />}
          aria-label="Search"
          aria-keyshortcuts="Control+K"
          sx={{ width: 'min(310px, 26vw)', justifyContent: 'flex-start', color: 'text.secondary', fontWeight: 400 }}
        >
          Search
          <Box component="kbd" sx={{ ml: 'auto', font: 'inherit', fontSize: 12, border: '1px solid', borderColor: 'divider', borderRadius: 0.5, px: 0.6 }}>
            Ctrl K
          </Box>
        </Button>
      )}
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        fullWidth
        maxWidth="sm"
        aria-labelledby={titleId}
        sx={{ '& .MuiDialog-container': { alignItems: 'flex-start' } }}
        slotProps={{ paper: { sx: { mt: '10vh' } } }}
      >
        <Box component="h2" id={titleId} sx={HIDDEN}>Search</Box>
        <SearchBody onClose={() => setOpen(false)} />
      </Dialog>
    </>
  );
}

function SearchBody({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const { hasRole } = useAuth();
  const [text, setText] = useState('');
  const [active, setActive] = useState(0);
  const typed = text.trim();
  const search = useDebounce(typed.length >= MIN_LETTERS ? typed : '', 300);

  const query = useQuery({
    queryKey: ['search', search],
    enabled: Boolean(search),
    staleTime: 30_000,
    queryFn: async () => {
      const page = { page: 0, size: 5, search };
      const [products, orders, customers] = await Promise.all([
        productsApi.list({ ...page, sort: 'name,asc' }),
        ordersApi.list({ ...page, sort: 'createdAt,desc' }),
        customersApi.list({ ...page, sort: 'name,asc' }),
      ]);
      return [
        ...products.content.map((p): Hit => ({ group: 'Products', id: `p${p.id}`, title: p.name, note: `${p.sku}, ${p.quantity} left`, to: `/products?search=${encodeURIComponent(p.sku)}` })),
        ...orders.content.map((o): Hit => ({ group: 'Orders', id: `o${o.id}`, title: o.orderNumber, note: `${o.customerName ?? 'Walk-in customer'}, ${formatCurrency(o.total)}`, to: `/orders/${o.id}` })),
        ...customers.content.map((c): Hit => ({ group: 'Customers', id: `c${c.id}`, title: c.name, note: c.phone ?? c.email ?? '', to: `/customers?search=${encodeURIComponent(c.name)}` })),
      ];
    },
  });

  // An answer to an earlier text is never shown under the new one.
  const isCurrent = typed.length < MIN_LETTERS || search === typed;
  const hits = useMemo(() => {
    const pages = [
      ...NAVIGATION.filter((entry) => !entry.roles || hasRole(entry.roles)),
      ...STOCK_TABS.slice(1).map((tab) => ({ ...tab, group: 'Products and stock' })),
    ]
      .filter((page) => page.label.toLowerCase().includes(typed.toLowerCase()))
      .map((page): Hit => ({ group: 'Pages', id: page.to, title: page.label, note: page.group, to: page.to }));
    return [...pages, ...(isCurrent && search ? (query.data ?? []) : [])];
  }, [typed, search, isCurrent, query.data, hasRole]);
  const current = Math.min(active, hits.length - 1);

  const open = (hit: Hit) => {
    onClose();
    navigate(hit.to);
  };

  return (
    <>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, px: 2, py: 1.25, borderBottom: '1px solid', borderColor: 'divider' }}>
        <SearchIcon aria-hidden="true" sx={{ color: 'text.secondary' }} />
        <InputBase
          autoFocus
          fullWidth
          placeholder="Product, order, customer or page"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setActive(0);
          }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              if (hits.length > 0) setActive((current + (event.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length);
            } else if (event.key === 'Enter' && hits[current]) {
              event.preventDefault();
              open(hits[current]);
            }
          }}
          inputProps={{
            role: 'combobox',
            'aria-label': 'Search products, orders, customers and pages',
            'aria-expanded': true,
            'aria-controls': 'search-hits',
            'aria-activedescendant': hits[current] ? `hit-${hits[current].id}` : undefined,
            maxLength: 100,
          }}
          sx={{ fontSize: 16, '& input:focus-visible': { outline: 'none' } }}
        />
        <Button size="small" onClick={onClose}>Close</Button>
      </Box>
      <Box id="search-hits" role="listbox" aria-label="Results" sx={{ maxHeight: '56vh', overflowY: 'auto', py: 0.75 }}>
        {hits.map((hit, index) => (
          <Box key={hit.id}>
            {hit.group !== hits[index - 1]?.group ? (
              <Typography role="presentation" variant="caption" color="text.secondary" sx={{ display: 'block', px: 2, pt: 1, pb: 0.25 }}>
                {hit.group}
              </Typography>
            ) : null}
            <Box
              id={`hit-${hit.id}`}
              role="option"
              aria-selected={index === current}
              ref={(element: HTMLElement | null) => {
                if (index === current) element?.scrollIntoView?.({ block: 'nearest' });
              }}
              onClick={() => open(hit)}
              onMouseMove={() => setActive(index)}
              sx={{ display: 'flex', gap: 1.5, alignItems: 'baseline', px: 2, py: 1, cursor: 'pointer', bgcolor: index === current ? 'accent.wash' : undefined }}
            >
              <Box component="span" sx={{ fontWeight: 550, minWidth: 0 }}>{hit.title}</Box>
              <Box component="span" sx={{ ml: 'auto', color: 'text.secondary', fontSize: '0.8125rem', textAlign: 'right' }}>{hit.note}</Box>
            </Box>
          </Box>
        ))}
      </Box>
      <Typography role="status" variant="body2" color="text.secondary" sx={{ px: 2, pb: 1.75, pt: hits.length ? 0.5 : 2 }}>
        {typed.length < MIN_LETTERS
          ? 'Type two letters to search products, orders and customers.'
          : query.isError && isCurrent
            ? 'The search did not get an answer. Change the text to try again.'
            : !isCurrent || query.isFetching
              ? 'Searching…'
              : hits.length === 0
                ? `Nothing found for “${typed}”.`
                : 'At most five of each kind. The lists show all.'}
      </Typography>
    </>
  );
}
