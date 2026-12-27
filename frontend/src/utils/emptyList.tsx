import { Button } from '@mui/material';
import type { ReactNode } from 'react';

interface FirstStep {
  title: string;
  description: string;
  action?: ReactNode;
}

interface ListFilters {
  activeFilters: number;
  clearFilters: () => void;
}

/** An empty list means one of two things: nothing matches the filters, or there is nothing yet. */
export function emptyList(what: string, list: ListFilters, search: string, first: FirstStep) {
  if (list.activeFilters === 0) {
    return { emptyTitle: first.title, emptyDescription: first.description, emptyAction: first.action };
  }
  return {
    emptyTitle: `No ${what} matches`,
    emptyDescription: search ? `Nothing found for “${search}”. Try a shorter word or fewer filters.` : 'Try fewer filters.',
    emptyAction: <Button variant="outlined" onClick={list.clearFilters}>Clear filters</Button>,
  };
}
