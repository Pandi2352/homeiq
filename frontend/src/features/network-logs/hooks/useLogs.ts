import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { logsService, type LogsFilters } from '../services/logs.service';

export const logKeys = {
  all: ['logs'] as const,
  list: (filters: LogsFilters) => [...logKeys.all, 'list', filters] as const,
};

export const useNetworkLogs = (filters: LogsFilters) =>
  useQuery({
    queryKey: logKeys.list(filters),
    queryFn: ({ signal }) => logsService.list(filters, signal),
    placeholderData: keepPreviousData,
  });
