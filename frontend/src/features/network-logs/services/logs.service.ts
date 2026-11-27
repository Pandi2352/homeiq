import { api } from '@/services/api';

export type NetworkEventType =
  | 'device_joined'
  | 'device_online'
  | 'device_offline'
  | 'ip_changed'
  | 'security_alert'
  | 'dns_blocked'
  | 'router_sync';

export interface NetworkLogEntry {
  id: string;
  type: NetworkEventType;
  severity: 'info' | 'warning' | 'critical';
  message: string;
  deviceName: string;
  deviceIp: string;
  deviceMac: string;
  timestamp: string;
}

export interface LogsListResponse {
  items: NetworkLogEntry[];
  total: number;
  page: number;
  pageSize: number;
  summary: {
    criticalCount: number;
    warningCount: number;
    totalEvents: number;
  };
}

export interface LogsFilters {
  search?: string;
  type?: string;
  severity?: string;
  page?: number;
  pageSize?: number;
}

export const logsService = {
  list: (query: LogsFilters, signal?: AbortSignal) =>
    api.get<LogsListResponse>('/logs', { query: { ...query }, signal }),
};
