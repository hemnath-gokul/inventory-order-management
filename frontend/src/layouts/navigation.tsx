import type { SvgIconComponent } from '@mui/icons-material';
import AutorenewIcon from '@mui/icons-material/Autorenew';
import BarChartIcon from '@mui/icons-material/BarChart';
import DashboardOutlinedIcon from '@mui/icons-material/DashboardOutlined';
import GroupOutlinedIcon from '@mui/icons-material/GroupOutlined';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import ListAltOutlinedIcon from '@mui/icons-material/ListAltOutlined';
import LocalShippingOutlinedIcon from '@mui/icons-material/LocalShippingOutlined';
import PersonOutlineIcon from '@mui/icons-material/PersonOutline';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import ShoppingCartOutlinedIcon from '@mui/icons-material/ShoppingCartOutlined';
import type { RoleName } from '../api/types';

export interface NavEntry {
  group: string;
  label: string;
  to: string;
  icon: SvgIconComponent;
  /** Everybody, when left out. The server decides again. */
  roles?: RoleName[];
}

export const NAVIGATION: NavEntry[] = [
  { group: '', label: 'Dashboard', to: '/', icon: DashboardOutlinedIcon },
  { group: 'Sales', label: 'New order', to: '/orders/new', icon: ShoppingCartOutlinedIcon, roles: ['ROLE_ADMIN', 'ROLE_EMPLOYEE'] },
  { group: 'Sales', label: 'Orders', to: '/orders', icon: ReceiptLongOutlinedIcon },
  { group: 'Sales', label: 'Customers', to: '/customers', icon: PersonOutlineIcon },
  { group: 'Inventory', label: 'Products and stock', to: '/products', icon: Inventory2OutlinedIcon },
  { group: 'Purchasing', label: 'Purchase orders', to: '/purchase-orders', icon: ListAltOutlinedIcon },
  { group: 'Purchasing', label: 'Reorder suggestions', to: '/reorder-suggestions', icon: AutorenewIcon },
  { group: 'Purchasing', label: 'Suppliers', to: '/suppliers', icon: LocalShippingOutlinedIcon },
  { group: 'Analytics', label: 'Reports', to: '/reports', icon: BarChartIcon },
  { group: 'Administration', label: 'Users', to: '/users', icon: GroupOutlinedIcon, roles: ['ROLE_ADMIN', 'ROLE_DEMO'] },
];

/** One entry with four pages. */
export const STOCK_TABS = [
  { label: 'Products', to: '/products' },
  { label: 'Stock levels', to: '/inventory' },
  { label: 'Categories', to: '/categories' },
  { label: 'Movements', to: '/inventory/movements' },
];

/** The entry of the menu that belongs to an address. */
export function entryOf(pathname: string): NavEntry | undefined {
  if (STOCK_TABS.some((tab) => pathname === tab.to || pathname.startsWith(`${tab.to}/`))) {
    return NAVIGATION.find((entry) => entry.to === '/products');
  }
  return NAVIGATION.filter((entry) => pathname === entry.to || (entry.to !== '/' && pathname.startsWith(`${entry.to}/`)))
    .sort((a, b) => b.to.length - a.to.length)[0];
}

/** Below the entry: the tab, or what is open. */
export function currentView(pathname: string): string | undefined {
  const tab = STOCK_TABS.find((one) => one.to === pathname);
  if (tab) return tab.label;
  if (pathname === '/purchase-orders/new') return 'New purchase order';
  if (/^\/(purchase-)?orders\/\d+$/.test(pathname)) return 'Details';
  return undefined;
}
