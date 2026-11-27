import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router';
import { AppProviders } from '@/app/providers/AppProviders';
import { router } from '@/app/router/router';
import { AuthProvider } from '@/features/auth';
import { useApplyTheme } from '@/hooks/useTheme';
import { queryClient } from '@/lib/query-client';

export function App() {
  useApplyTheme();
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <AppProviders>
          <RouterProvider router={router} />
        </AppProviders>
      </AuthProvider>
    </QueryClientProvider>
  );
}
