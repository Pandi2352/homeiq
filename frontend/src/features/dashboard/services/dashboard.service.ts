import type { ChartPart, ChartRow } from '@/components/shared/charts';
import { api } from '@/services/api';

export const PERIODS = ['7d', '30d', '12m'] as const;
export type Period = (typeof PERIODS)[number];

export interface RecentDeviceRow {
  id: string;
  name: string;
  ip: string;
  mac: string;
  ssid: string;
  band: string;
  status: 'online' | 'offline';
  vendor: string;
  lastSeen: string;
}

export interface RecentAlertRow {
  id: string;
  type: string;
  severity: 'info' | 'warning' | 'critical';
  message: string;
  deviceName: string;
  timestamp: string;
}

export interface DashboardData {
  period: Period;
  metrics: {
    totalDevices: number;
    onlineDevices: number;
    offlineDevices: number;
    dnsTotal: number;
    dnsBlocked: number;
    recentAlertsCount: number;
  };
  router: {
    url: string;
    model: string;
    lastSyncAt: string | null;
    lastSyncStatus: 'idle' | 'ok' | 'error';
    lastSyncError: string;
    wanIp: string;
    uptime: string;
  };
  trend: ChartRow[];
  ssidBreakdown: ChartPart[];
  recentDevices: RecentDeviceRow[];
  recentAlerts: RecentAlertRow[];
}

export const dashboardService = {
  get: (period: Period, signal?: AbortSignal) => api.get<DashboardData>('/dashboard', { query: { period }, signal }),
};
