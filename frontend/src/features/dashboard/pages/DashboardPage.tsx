import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Activity, AlertTriangle, Globe, Laptop, RefreshCw, Router, ShieldAlert, Wifi } from 'lucide-react';
import { Link } from 'react-router';
import { PageContainer, PageHeader } from '@/components/layout/page';
import { DonutChart, LineChart, type ChartSeries } from '@/components/shared/charts';
import { DataTable, type Column } from '@/components/shared/data-table';
import { ErrorState } from '@/components/shared/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, StatCard } from '@/components/ui/card';
import { RadioGroup } from '@/components/ui/fields';
import { toast } from '@/components/ui/toast';
import { appConfig } from '@/config/app.config';
import { deviceDetailPath, ROUTES } from '@/config/routes';
import { useScanNetwork } from '@/features/devices/hooks/useDevices';
import { useUrlState } from '@/hooks/useUrlState';
import { getErrorMessage } from '@/services/api-error';
import {
  dashboardService,
  PERIODS,
  type Period,
  type RecentAlertRow,
  type RecentDeviceRow,
} from '../services/dashboard.service';

const count = (value: number) => new Intl.NumberFormat(appConfig.locale).format(value);
const periodLabels: Record<Period, string> = { '7d': '7 days', '30d': '30 days', '12m': '12 months' };

const dnsSeries: ChartSeries[] = [
  { key: 'allowed', label: 'Allowed DNS', color: 1 },
  { key: 'blocked', label: 'Blocked DNS', color: 2 },
];

const statusBadge = {
  online: { label: 'Online', variant: 'success' },
  offline: { label: 'Offline', variant: 'neutral' },
} as const;

const severityBadge = {
  info: { label: 'Info', variant: 'info' },
  warning: { label: 'Warning', variant: 'warning' },
  critical: { label: 'Critical', variant: 'danger' },
} as const;

const deviceColumns: Column<RecentDeviceRow>[] = [
  {
    id: 'name',
    header: 'Device',
    value: (d) => d.name,
    cell: (d) => (
      <Link to={deviceDetailPath(d.id)} className="font-medium text-primary hover:underline">
        {d.name}
      </Link>
    ),
  },
  { id: 'ip', header: 'IP Address', value: (d) => d.ip },
  { id: 'ssid', header: 'SSID / Band', value: (d) => `${d.ssid} (${d.band})` },
  {
    id: 'status',
    header: 'Status',
    value: (d) => statusBadge[d.status].label,
    cell: (d) => <Badge variant={statusBadge[d.status].variant}>{statusBadge[d.status].label}</Badge>,
  },
];

const alertColumns: Column<RecentAlertRow>[] = [
  {
    id: 'severity',
    header: 'Severity',
    value: (a) => severityBadge[a.severity].label,
    cell: (a) => <Badge variant={severityBadge[a.severity].variant}>{severityBadge[a.severity].label}</Badge>,
  },
  { id: 'message', header: 'Event', value: (a) => a.message },
  {
    id: 'timestamp',
    header: 'Time',
    value: (a) => new Date(a.timestamp).toLocaleString(appConfig.locale, { dateStyle: 'short', timeStyle: 'short' }),
  },
];

const getDeviceId = (d: RecentDeviceRow) => d.id;
const getDeviceName = (d: RecentDeviceRow) => d.name;
const getAlertId = (a: RecentAlertRow) => a.id;
const getAlertName = (a: RecentAlertRow) => a.message;

function formatSyncTime(value: string | null | undefined): string {
  if (!value) return 'Never synced';
  return new Date(value).toLocaleString(appConfig.locale, { dateStyle: 'short', timeStyle: 'short' });
}

export function DashboardPage() {
  const [period, setPeriod] = useUrlState<Period>('period', '7d', PERIODS);
  const query = useQuery({
    queryKey: ['dashboard', period],
    queryFn: ({ signal }) => dashboardService.get(period, signal),
    placeholderData: keepPreviousData,
  });
  const scan = useScanNetwork();
  const { data, isPending: isLoading, isPlaceholderData: isFetching } = query;
  const error = query.error ? getErrorMessage(query.error) : undefined;
  const retry = () => void query.refetch();

  const handleScan = () => {
    scan.mutate(undefined, {
      onSuccess: (res) => toast.success(`Scan complete: ${res.onlineCount} online, ${res.discoveredCount} active`),
      onError: (err) => toast.error(getErrorMessage(err)),
    });
  };

  const stats = [
    { label: 'Total devices', icon: Laptop, value: data ? count(data.metrics.totalDevices) : '—' },
    { label: 'Online now', icon: Wifi, value: data ? count(data.metrics.onlineDevices) : '—' },
    { label: 'DNS requests', icon: Globe, value: data ? count(data.metrics.dnsTotal) : '—' },
    { label: 'Blocked & alerts', icon: ShieldAlert, value: data ? count(data.metrics.dnsBlocked + data.metrics.recentAlertsCount) : '—' },
  ];

  const routerStatusVariant =
    data?.router.lastSyncStatus === 'ok' ? 'success' : data?.router.lastSyncStatus === 'error' ? 'danger' : 'neutral';

  return (
    <PageContainer>
      <PageHeader
        title="Network Dashboard"
        description={
          data?.router
            ? `${data.router.model} (${data.router.url}) · Last sync: ${formatSyncTime(data.router.lastSyncAt)}`
            : 'Airtel Fiber LAN & DNS monitoring'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={`${ROUTES.settings}?tab=router`}
              className="inline-flex h-control items-center gap-2 rounded-md border border-line bg-surface px-3 text-sm font-medium hover:bg-subtle"
            >
              <Router className="size-4" aria-hidden="true" />
              Router setup
            </Link>
            <Button leftIcon={RefreshCw} isLoading={scan.isPending} onClick={handleScan}>
              Scan network
            </Button>
          </div>
        }
      />

      {data?.router && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-surface px-4 py-3 text-sm">
          <div className="flex flex-wrap items-center gap-3">
            <Badge variant={routerStatusVariant} icon={Activity}>
              {data.router.lastSyncStatus === 'ok'
                ? 'Router & LAN sync active'
                : data.router.lastSyncStatus === 'error'
                  ? 'Router check needed'
                  : 'Waiting for first sync'}
            </Badge>
            <span className="text-muted">
              Offline: <strong className="text-foreground">{count(data.metrics.offlineDevices)}</strong>
            </span>
            {data.router.wanIp && (
              <span className="text-muted">
                WAN IP: <strong className="text-foreground">{data.router.wanIp}</strong>
              </span>
            )}
          </div>
          {data.router.lastSyncError && (
            <span className="flex items-center gap-1.5 text-xs text-warning">
              <AlertTriangle className="size-3.5" aria-hidden="true" />
              {data.router.lastSyncError}
            </span>
          )}
        </div>
      )}

      <RadioGroup<Period>
        hideLabel
        variant="segmented"
        label="Period"
        className="w-full sm:w-80"
        value={period}
        onChange={(next) => next && setPeriod(next)}
        options={PERIODS.map((value) => ({ value, label: periodLabels[value] }))}
      />

      {error && !data ? (
        <ErrorState message={error} onRetry={retry} />
      ) : (
        <>
          {error && <ErrorState className="rounded-md border border-danger p-3" message={error} onRetry={retry} />}
          <section aria-label="Network summary" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {stats.map(({ label, icon, value }) => (
              <StatCard key={label} label={label} icon={icon} isLoading={isLoading} value={value} />
            ))}
          </section>

          <div className="grid gap-4 lg:grid-cols-3">
            <LineChart
              className="lg:col-span-2"
              title="DNS requests & blocked threats"
              labelHeading="Date"
              data={data?.trend}
              series={dnsSeries}
              formatValue={count}
              isLoading={isLoading}
              isFetching={isFetching}
            />
            <DonutChart
              title="Devices by SSID / segment"
              labelHeading="Segment"
              valueHeading="Devices"
              data={data?.ssidBreakdown}
              formatValue={count}
              isLoading={isLoading}
              isFetching={isFetching}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card
              title="Active & recent devices"
              actions={
                <Link to={ROUTES.devices} className="text-sm font-medium text-primary hover:underline">
                  View all
                </Link>
              }
              flush
            >
              <DataTable
                caption="Recent devices"
                columns={deviceColumns}
                data={data?.recentDevices ?? []}
                getRowId={getDeviceId}
                getRowName={getDeviceName}
                isLoading={isLoading}
                isFetching={isFetching}
                searchable={false}
                columnPicker={false}
                hidePagination
                mobile="cards"
                className="p-4 pt-0"
              />
            </Card>

            <Card
              title="Recent network & security logs"
              actions={
                <Link to={ROUTES.networkLogs} className="text-sm font-medium text-primary hover:underline">
                  View all
                </Link>
              }
              flush
            >
              <DataTable
                caption="Recent network logs"
                columns={alertColumns}
                data={data?.recentAlerts ?? []}
                getRowId={getAlertId}
                getRowName={getAlertName}
                isLoading={isLoading}
                isFetching={isFetching}
                searchable={false}
                columnPicker={false}
                hidePagination
                mobile="cards"
                className="p-4 pt-0"
              />
            </Card>
          </div>
        </>
      )}
    </PageContainer>
  );
}
