import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { routerService, type RouterConfigUpdate } from '../services/router.service';

export const routerKeys = {
  config: ['router-config'] as const,
};

export const useRouterConfig = () =>
  useQuery({
    queryKey: routerKeys.config,
    queryFn: ({ signal }) => routerService.getConfig(signal),
  });

export function useUpdateRouterConfig() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: RouterConfigUpdate) => routerService.updateConfig(input),
    onSuccess: (data) => client.setQueryData(routerKeys.config, data),
  });
}

export function useTestRouterConnection() {
  return useMutation({
    mutationFn: (input?: { routerUrl?: string; username?: string; password?: string }) =>
      routerService.testConnection(input),
  });
}

export function useSyncRouterNow() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => routerService.syncNow(),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: routerKeys.config });
      void client.invalidateQueries({ queryKey: ['devices'] });
      void client.invalidateQueries({ queryKey: ['dashboard'] });
      void client.invalidateQueries({ queryKey: ['logs'] });
    },
  });
}
