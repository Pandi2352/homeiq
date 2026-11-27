import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { Period } from '@/features/dashboard/services/dashboard.service';
import { analyticsService } from '../services/analytics.service';

export const useAnalytics = (period: Period) =>
  useQuery({
    queryKey: ['analytics', period],
    queryFn: ({ signal }) => analyticsService.get(period, signal),
    placeholderData: keepPreviousData,
  });
