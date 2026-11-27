import type { ChartPart, ChartRow } from '@/components/shared/charts';
import { api } from '@/services/api';

export interface DnsQueryEntry {
  id: string;
  domain: string;
  queryType: string;
  deviceIp: string;
  deviceMac: string;
  deviceName: string;
  status: 'allowed' | 'blocked';
  category: string;
  responseTimeMs: number | null;
  source: string;
  timestamp: string;
}

export interface DnsListResponse {
  items: DnsQueryEntry[];
  total: number;
  page: number;
  pageSize: number;
  summary: {
    totalQueries: number;
    allowedCount: number;
    blockedCount: number;
  };
  devices: Array<{ ip: string; name: string }>;
}

export interface DnsStatsResponse {
  topDomains: ChartPart[];
  topBlocked: ChartPart[];
  byCategory: Array<{ name: string; value: number }>;
  byDevice: ChartRow[];
}

export interface DnsQueryFilters {
  search?: string;
  status?: string;
  deviceIp?: string;
  page?: number;
  pageSize?: number;
}

export const dnsService = {
  list: (query: DnsQueryFilters, signal?: AbortSignal) =>
    api.get<DnsListResponse>('/dns', { query: { ...query }, signal }),
  stats: (signal?: AbortSignal) => api.get<DnsStatsResponse>('/dns/stats', { signal }),
};
