import { BarChart3, Bell, Globe, Laptop, LayoutDashboard, ScrollText, Settings } from 'lucide-react';
import type { NavGroup } from '@/components/layout/navigation';
import { ROUTES } from './routes';

// Sidebar, mobile menu and breadcrumbs read this.
export const APP_NAV: NavGroup[] = [
  {
    id: 'main',
    label: 'Monitoring',
    items: [
      { id: 'home', label: 'Dashboard', to: ROUTES.home, icon: LayoutDashboard, exact: true },
      { id: 'devices', label: 'Devices', to: ROUTES.devices, icon: Laptop },
      { id: 'dns-history', label: 'DNS History', to: ROUTES.dnsHistory, icon: Globe },
      { id: 'network-logs', label: 'Network Logs', to: ROUTES.networkLogs, icon: ScrollText },
      { id: 'analytics', label: 'Analytics', to: ROUTES.analytics, icon: BarChart3 },
    ],
  },
  {
    id: 'system',
    label: 'System',
    items: [
      { id: 'notifications', label: 'Alerts', to: ROUTES.notifications, icon: Bell },
      { id: 'settings', label: 'Settings', to: ROUTES.settings, icon: Settings },
    ],
  },
];
