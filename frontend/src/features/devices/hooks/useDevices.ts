import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  devicesService,
  type CreateDeviceInput,
  type DeviceListQuery,
  type UpdateDeviceInput,
} from '../services/devices.service';

export const deviceKeys = {
  all: ['devices'] as const,
  list: (query: DeviceListQuery) => [...deviceKeys.all, 'list', query] as const,
  detail: (id: string) => [...deviceKeys.all, 'detail', id] as const,
};

export const useDevices = (query: DeviceListQuery) =>
  useQuery({
    queryKey: deviceKeys.list(query),
    queryFn: ({ signal }) => devicesService.list(query, signal),
    placeholderData: keepPreviousData,
  });

export const useDeviceDetail = (id: string) =>
  useQuery({
    queryKey: deviceKeys.detail(id),
    queryFn: ({ signal }) => devicesService.get(id, signal),
    enabled: Boolean(id),
  });

export function useCreateDevice() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateDeviceInput) => devicesService.create(input),
    onSuccess: () => void client.invalidateQueries({ queryKey: deviceKeys.all }),
  });
}

export function useUpdateDevice(id?: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ targetId, input }: { targetId: string; input: UpdateDeviceInput }) =>
      devicesService.update(targetId, input),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: deviceKeys.all });
      if (id) void client.invalidateQueries({ queryKey: deviceKeys.detail(id) });
    },
  });
}

export function useDeleteDevice() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => devicesService.remove(id),
    onSuccess: () => void client.invalidateQueries({ queryKey: deviceKeys.all }),
  });
}

export function useAddBlockedDomain(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (domain: string) => devicesService.addBlockedDomain(id, domain),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: deviceKeys.detail(id) });
      void client.invalidateQueries({ queryKey: deviceKeys.all });
    },
  });
}

export function useRemoveBlockedDomain(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (domain: string) => devicesService.removeBlockedDomain(id, domain),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: deviceKeys.detail(id) });
      void client.invalidateQueries({ queryKey: deviceKeys.all });
    },
  });
}

export function useScanNetwork() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => devicesService.scan(),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: deviceKeys.all });
      void client.invalidateQueries({ queryKey: ['dashboard'] });
      void client.invalidateQueries({ queryKey: ['logs'] });
    },
  });
}
