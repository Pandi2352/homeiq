import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { dnsService, type DnsQueryFilters } from '../services/dns.service';

export const dnsKeys = {
  all: ['dns'] as const,
  list: (filters: DnsQueryFilters) => [...dnsKeys.all, 'list', filters] as const,
  stats: () => [...dnsKeys.all, 'stats'] as const,
};

export const useDnsHistory = (filters: DnsQueryFilters) =>
  useQuery({
    queryKey: dnsKeys.list(filters),
    queryFn: ({ signal }) => dnsService.list(filters, signal),
    placeholderData: keepPreviousData,
  });

export const useDnsStats = () =>
  useQuery({
    queryKey: dnsKeys.stats(),
    queryFn: ({ signal }) => dnsService.stats(signal),
  });
