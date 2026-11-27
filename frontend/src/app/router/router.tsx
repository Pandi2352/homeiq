import { createBrowserRouter, type RouteObject } from 'react-router';
import { AppShell } from '@/app/layouts/AppShell';
import { AuthLayout } from '@/app/layouts/AuthLayout';
import { NotFoundPage } from '@/app/pages/StatusPages';
import { PageLoader } from '@/components/ui/loader';
import { ROUTES } from '@/config/routes';
import { GuestRoute, ProtectedRoute } from '@/features/auth';

// Every page is loaded on demand.
export const routes: RouteObject[] = [
  {
    HydrateFallback: PageLoader,
    children: [
      {
        element: <GuestRoute loader={<PageLoader />} />,
        children: [
          {
            element: <AuthLayout />,
            children: [
              { path: ROUTES.login, lazy: async () => ({ Component: (await import('@/features/auth/pages/LoginPage')).LoginPage }) },
              { path: ROUTES.register, lazy: async () => ({ Component: (await import('@/features/auth/pages/RegisterPage')).RegisterPage }) },
              { path: ROUTES.verifyEmail, lazy: async () => ({ Component: (await import('@/features/auth/pages/VerifyEmailPage')).VerifyEmailPage }) },
              { path: ROUTES.forgotPassword, lazy: async () => ({ Component: (await import('@/features/auth/pages/ForgotPasswordPage')).ForgotPasswordPage }) },
              { path: ROUTES.resetPassword, lazy: async () => ({ Component: (await import('@/features/auth/pages/ResetPasswordPage')).ResetPasswordPage }) },
            ],
          },
        ],
      },
      {
        element: <ProtectedRoute loader={<PageLoader />} loginPath={ROUTES.login} />,
        children: [
          {
            element: <AppShell />,
            children: [
              { path: ROUTES.home, lazy: async () => ({ Component: (await import('@/features/dashboard/pages/DashboardPage')).DashboardPage }) },
              { path: ROUTES.devices, lazy: async () => ({ Component: (await import('@/features/devices/pages/DevicesPage')).DevicesPage }) },
              { path: ROUTES.deviceDetail, lazy: async () => ({ Component: (await import('@/features/devices/pages/DeviceDetailPage')).DeviceDetailPage }) },
              { path: ROUTES.dnsHistory, lazy: async () => ({ Component: (await import('@/features/dns-history/pages/DnsHistoryPage')).DnsHistoryPage }) },
              { path: ROUTES.networkLogs, lazy: async () => ({ Component: (await import('@/features/network-logs/pages/NetworkLogsPage')).NetworkLogsPage }) },
              { path: ROUTES.analytics, lazy: async () => ({ Component: (await import('@/features/analytics/pages/AnalyticsPage')).AnalyticsPage }) },
              { path: ROUTES.profile, lazy: async () => ({ Component: (await import('@/features/account/pages/ProfilePage')).ProfilePage }) },
              { path: ROUTES.settings, lazy: async () => ({ Component: (await import('@/features/account/pages/SettingsPage')).SettingsPage }) },
              { path: ROUTES.notifications, lazy: async () => ({ Component: (await import('@/features/notifications/pages/NotificationsPage')).NotificationsPage }) },
              ...(import.meta.env.DEV
                ? [
                    { path: '/playground', lazy: async () => ({ Component: (await import('@/app/pages/BasicsPlayground')).BasicsPlayground }) },
                    { path: '/playground/fields', lazy: async () => ({ Component: (await import('@/app/pages/FieldsPlayground')).FieldsPlayground }) },
                    { path: '/playground/table', lazy: async () => ({ Component: (await import('@/app/pages/TablePlayground')).TablePlayground }) },
                  ]
                : []),
              { path: '*', element: <NotFoundPage /> },
            ],
          },
        ],
      },
    ],
  },
];

export const router = createBrowserRouter(routes);
