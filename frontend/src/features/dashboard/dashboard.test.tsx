import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';
import { DashboardPage } from './pages/DashboardPage';
import { dashboardService, type DashboardData } from './services/dashboard.service';

vi.setConfig({ testTimeout: 30_000 });
vi.mock('./services/dashboard.service', async (original) => ({
  ...(await original<typeof import('./services/dashboard.service')>()),
  dashboardService: { get: vi.fn() },
}));
const get = vi.mocked(dashboardService.get);
beforeEach(() => vi.resetAllMocks());

const data: DashboardData = {
  period: '7d',
  metrics: {
    totalDevices: 9,
    onlineDevices: 7,
    offlineDevices: 2,
    dnsTotal: 1420,
    dnsBlocked: 34,
    recentAlertsCount: 3,
  },
  router: {
    url: 'http://192.168.1.1',
    model: 'ZTE F670S',
    lastSyncAt: '2026-11-25T18:00:00.000Z',
    lastSyncStatus: 'ok',
    lastSyncError: '',
    wanIp: '103.21.45.10',
    uptime: '3d 12h',
  },
  trend: [{ label: '25 Nov', values: { allowed: 220, blocked: 8 } }],
  ssidBreakdown: [{ id: 'wifi-5g', label: 'Airtel_WiFi_5G', value: 6 }],
  recentDevices: [
    {
      id: 'dev-1',
      name: 'Pandiselvam-PC',
      ip: '192.168.1.6',
      mac: 'AA:BB:CC:DD:EE:01',
      ssid: 'Airtel_WiFi_5G',
      band: '5GHz',
      status: 'online',
      vendor: 'Intel',
      lastSeen: '2026-11-25T18:00:00.000Z',
    },
  ],
  recentAlerts: [
    {
      id: 'log-1',
      type: 'device_joined',
      severity: 'warning',
      message: 'New device discovered',
      deviceName: 'Pandiselvam-PC',
      timestamp: '2026-11-25T18:00:00.000Z',
    },
  ],
};

const start = () => {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
  return userEvent.setup();
};

it('shows network summary numbers and switches period', async () => {
  get.mockResolvedValue(data);
  const user = start();
  expect(await screen.findByText('1,420')).toBeVisible();
  expect(within(screen.getByRole('table', { name: 'Recent devices' })).getByText('Pandiselvam-PC')).toBeInTheDocument();
  await user.click(screen.getByRole('radio', { name: '12 months' }));
  expect(get).toHaveBeenLastCalledWith('12m', expect.anything());
});

it('shows one error with a retry', async () => {
  get.mockRejectedValueOnce(new Error('offline')).mockResolvedValue(data);
  const user = start();
  await user.click(await screen.findByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('1,420')).toBeVisible();
});
