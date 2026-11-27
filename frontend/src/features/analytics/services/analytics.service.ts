import type { ChartPart, ChartRow } from '@/components/shared/charts';
import type { Period } from '@/features/dashboard/services/dashboard.service';
import { api } from '@/services/api';

export interface AnalyticsData {
  byType: ChartPart[];
  byBand: ChartPart[];
  byVendor: ChartPart[];
  dnsByCategory: ChartRow[];
  topTalkers: ChartPart[];
  logsBySeverity: ChartPart[];
}

export const analyticsService = {
  get: (period: Period, signal?: AbortSignal) =>
    api.get<AnalyticsData>('/dashboard/analytics', { query: { period }, signal }),
};
