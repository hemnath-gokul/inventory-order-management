import type { ReactNode } from 'react';
import { STOCK_TABS } from '../layouts/navigation';
import { PageHeader } from './PageHeader';
import { PageTabs } from './PageTabs';

interface StockHeaderProps {
  /** The tab, for the title of the browser window. */
  tab: string;
  subtitle: string;
  actions?: ReactNode;
}

export function StockHeader({ tab, subtitle, actions }: StockHeaderProps) {
  return (
    <>
      <PageHeader title="Products and stock" documentTitle={tab} subtitle={subtitle} actions={actions} dense />
      <PageTabs label="Products and stock" tabs={STOCK_TABS} />
    </>
  );
}
