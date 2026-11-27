import { api } from '@/services/api';

export type DeviceType = 'phone' | 'laptop' | 'desktop' | 'tablet' | 'tv' | 'iot' | 'router' | 'other';
export type DeviceStatus = 'online' | 'offline';

export interface NetworkDevice {
  id: string;
  mac: string;
  ip: string;
  hostname: string;
  customName: string;
  vendor: string;
  deviceType: DeviceType;
  ssid: string;
  band: '2.4GHz' | '5GHz' | 'Ethernet' | 'Unknown';
  connectionType: 'wifi' | 'ethernet' | 'unknown';
  status: DeviceStatus;
  trusted: boolean;
  blocked: boolean;
  blockedDomains?: string[];
  firstSeen: string;
  lastSeen: string;
  latencyMs: number | null;
  rxBytes: number;
  txBytes: number;
  signalDbm: number | null;
  source: string;
  notes: string;
}

export interface DeviceListResponse {
  items: NetworkDevice[];
  total: number;
  page: number;
  pageSize: number;
  summary: {
    onlineCount: number;
    offlineCount: number;
    totalCount: number;
    ssids: string[];
  };
}

export interface DeviceDetailResponse {
  device: NetworkDevice;
  topDomains: Array<{
    domain: string;
    hits: number;
    blockedHits: number;
    category: string;
    lastVisited: string;
  }>;
  recentDns: Array<{
    id: string;
    domain: string;
    queryType: string;
    status: 'allowed' | 'blocked';
    category: string;
    timestamp: string;
  }>;
  recentLogs: Array<{
    id: string;
    type: string;
    severity: 'info' | 'warning' | 'critical';
    message: string;
    timestamp: string;
  }>;
}

export interface DeviceListQuery {
  search?: string;
  status?: string;
  ssid?: string;
  deviceType?: string;
  band?: string;
  sort?: string;
  order?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export interface CreateDeviceInput {
  mac: string;
  ip: string;
  customName?: string;
  hostname?: string;
  ssid?: string;
  deviceType?: DeviceType;
  trusted?: boolean;
  notes?: string;
}

export interface UpdateDeviceInput {
  customName?: string;
  deviceType?: DeviceType;
  ssid?: string;
  trusted?: boolean;
  blocked?: boolean;
  blockedDomains?: string[];
  notes?: string;
}

export const devicesService = {
  list: (query: DeviceListQuery, signal?: AbortSignal) =>
    api.get<DeviceListResponse>('/devices', { query: { ...query }, signal }),
  get: (id: string, signal?: AbortSignal) =>
    api.get<DeviceDetailResponse>(`/devices/${encodeURIComponent(id)}`, { signal }),
  create: (input: CreateDeviceInput) => api.post<NetworkDevice>('/devices', input),
  update: (id: string, input: UpdateDeviceInput) =>
    api.patch<NetworkDevice>(`/devices/${encodeURIComponent(id)}`, input),
  addBlockedDomain: (id: string, domain: string) =>
    api.post<NetworkDevice>(`/devices/${encodeURIComponent(id)}/blocked-domains`, { domain }),
  removeBlockedDomain: (id: string, domain: string) =>
    api.delete<NetworkDevice>(`/devices/${encodeURIComponent(id)}/blocked-domains`, { query: { domain } }),
  remove: (id: string) => api.delete<void>(`/devices/${encodeURIComponent(id)}`),
  scan: () => api.post<{ discoveredCount: number; onlineCount: number; offlineCount: number }>('/devices/scan'),
};
