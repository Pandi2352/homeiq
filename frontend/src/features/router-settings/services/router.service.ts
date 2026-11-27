import { api } from '@/services/api';

export interface RouterConfig {
  routerUrl: string;
  routerModel: string;
  username: string;
  hasPassword: boolean;
  subnetCidr: string;
  pollIntervalSeconds: number;
  adguardUrl: string;
  autoScanEnabled: boolean;
  lastSyncAt: string | null;
  lastSyncStatus: 'idle' | 'ok' | 'error';
  lastSyncError: string;
  wanIp?: string;
  routerUptime?: string;
  firmwareVersion?: string;
}

export interface RouterConfigUpdate {
  routerUrl?: string;
  routerModel?: string;
  username?: string;
  password?: string;
  subnetCidr?: string;
  pollIntervalSeconds?: number;
  adguardUrl?: string;
  autoScanEnabled?: boolean;
}

export interface RouterTestResult {
  reachable: boolean;
  authenticated: boolean;
  model: string;
  deviceCount: number;
  wanIp: string;
  error?: string;
}

export const routerService = {
  getConfig: (signal?: AbortSignal) => api.get<RouterConfig>('/router/config', { signal }),
  updateConfig: (input: RouterConfigUpdate) => api.patch<RouterConfig>('/router/config', input),
  testConnection: (input?: { routerUrl?: string; username?: string; password?: string }) =>
    api.post<RouterTestResult>('/router/test', input),
  syncNow: () => api.post<{ discoveredCount: number; onlineCount: number; offlineCount: number }>('/router/sync'),
};
