import { useState } from 'react';
import { ArrowLeft, Plus, ShieldAlert, ShieldBan, ShieldCheck } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { PageContainer, PageHeader } from '@/components/layout/page';
import { DataTable, type Column } from '@/components/shared/data-table';
import { AsyncView } from '@/components/shared/states';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Chip, Input } from '@/components/ui/fields';
import { KeyValueList } from '@/components/ui/key-value-list';
import { PageSkeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { appConfig } from '@/config/app.config';
import { ROUTES } from '@/config/routes';
import { getErrorMessage } from '@/services/api-error';
import {
  useAddBlockedDomain,
  useDeviceDetail,
  useRemoveBlockedDomain,
  useUpdateDevice,
} from '../hooks/useDevices';
import type { DeviceDetailResponse } from '../services/devices.service';

type TopDomain = DeviceDetailResponse['topDomains'][number];
type RecentDns = DeviceDetailResponse['recentDns'][number];
type RecentLog = DeviceDetailResponse['recentLogs'][number];

const QUICK_BLOCK_DOMAINS = ['youtube.com', 'instagram.com', 'facebook.com', 'tiktok.com', 'x.com', 'reddit.com'];

const topDomainColumns: Column<TopDomain>[] = [
  { id: 'domain', header: 'Website / Domain', value: (d) => d.domain },
  { id: 'category', header: 'Category', value: (d) => d.category },
  { id: 'hits', header: 'Requests', value: (d) => d.hits, align: 'end' },
  {
    id: 'blockedHits',
    header: 'Blocked',
    value: (d) => d.blockedHits,
    cell: (d) => (d.blockedHits > 0 ? <Badge variant="danger">{d.blockedHits}</Badge> : <span>0</span>),
    align: 'end',
  },
  {
    id: 'lastVisited',
    header: 'Last Seen',
    value: (d) => new Date(d.lastVisited).toLocaleString(appConfig.locale, { dateStyle: 'short', timeStyle: 'short' }),
  },
];

const dnsColumns: Column<RecentDns>[] = [
  { id: 'domain', header: 'Domain', value: (d) => d.domain },
  { id: 'queryType', header: 'Type', value: (d) => d.queryType },
  {
    id: 'status',
    header: 'Status',
    value: (d) => d.status,
    cell: (d) => <Badge variant={d.status === 'blocked' ? 'danger' : 'success'}>{d.status}</Badge>,
  },
  {
    id: 'timestamp',
    header: 'Time',
    value: (d) => new Date(d.timestamp).toLocaleString(appConfig.locale, { dateStyle: 'short', timeStyle: 'short' }),
  },
];

const logColumns: Column<RecentLog>[] = [
  {
    id: 'severity',
    header: 'Severity',
    value: (l) => l.severity,
    cell: (l) => (
      <Badge variant={l.severity === 'critical' ? 'danger' : l.severity === 'warning' ? 'warning' : 'info'}>
        {l.severity}
      </Badge>
    ),
  },
  { id: 'message', header: 'Event', value: (l) => l.message },
  {
    id: 'timestamp',
    header: 'Time',
    value: (l) => new Date(l.timestamp).toLocaleString(appConfig.locale, { dateStyle: 'short', timeStyle: 'short' }),
  },
];

export function DeviceDetailPage() {
  const { id = '' } = useParams();
  const query = useDeviceDetail(id);
  const update = useUpdateDevice(id);
  const addBlockedDomain = useAddBlockedDomain(id);
  const removeBlockedDomain = useRemoveBlockedDomain(id);
  const [domainInput, setDomainInput] = useState('');
  const [domainError, setDomainError] = useState<string | undefined>(undefined);

  const submitDomain = (raw: string) => {
    const cleaned = raw.trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0] ?? '';
    if (!cleaned || !cleaned.includes('.')) {
      setDomainError('Enter a valid domain such as youtube.com');
      return;
    }
    setDomainError(undefined);
    addBlockedDomain.mutate(cleaned, {
      onSuccess: () => {
        toast.success(`Blocked ${cleaned} for this device`);
        setDomainInput('');
      },
      onError: (err) => toast.error(getErrorMessage(err)),
    });
  };

  return (
    <PageContainer>
      <div className="mb-2">
        <Link to={ROUTES.devices} className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to devices
        </Link>
      </div>

      <AsyncView
        data={query.data}
        isLoading={query.isPending}
        error={query.error ? getErrorMessage(query.error) : undefined}
        onRetry={() => void query.refetch()}
        loader={<PageSkeleton />}
      >
        {({ device, topDomains = [], recentDns, recentLogs }) => {
          const title = device.customName || device.hostname || device.ip;
          const blockedDomains = device.blockedDomains ?? [];

          const toggleTrust = () => {
            update.mutate(
              { targetId: device.id, input: { trusted: !device.trusted } },
              {
                onSuccess: () => toast.success(device.trusted ? 'Marked untrusted' : 'Marked trusted'),
                onError: (err) => toast.error(getErrorMessage(err)),
              }
            );
          };
          const toggleBlock = () => {
            update.mutate(
              { targetId: device.id, input: { blocked: !device.blocked } },
              {
                onSuccess: () => toast.success(device.blocked ? 'Device unflagged' : 'Device flagged'),
                onError: (err) => toast.error(getErrorMessage(err)),
              }
            );
          };

          return (
            <>
              <PageHeader
                title={title}
                description={`${device.vendor} · ${device.mac}`}
                actions={
                  <div className="flex flex-wrap items-center gap-2">
                    <Button variant="outline" leftIcon={ShieldCheck} isLoading={update.isPending} onClick={toggleTrust}>
                      {device.trusted ? 'Trusted' : 'Trust device'}
                    </Button>
                    <Button
                      variant={device.blocked ? 'secondary' : 'danger'}
                      leftIcon={ShieldAlert}
                      isLoading={update.isPending}
                      onClick={toggleBlock}
                    >
                      {device.blocked ? 'Unflag device' : 'Flag device'}
                    </Button>
                  </div>
                }
              />

              <Card title="Hardware & network details">
                <KeyValueList
                  columns={3}
                  items={[
                    { label: 'Status', value: <Badge variant={device.status === 'online' ? 'success' : 'neutral'}>{device.status}</Badge> },
                    { label: 'IP Address', value: device.ip, copy: device.ip },
                    { label: 'MAC Address', value: device.mac, copy: device.mac },
                    { label: 'Hostname', value: device.hostname || '—' },
                    { label: 'Vendor', value: device.vendor },
                    { label: 'SSID / Band', value: `${device.ssid} (${device.band})` },
                    { label: 'Device Type', value: device.deviceType },
                    { label: 'First Seen', value: new Date(device.firstSeen).toLocaleString(appConfig.locale) },
                    { label: 'Last Seen', value: new Date(device.lastSeen).toLocaleString(appConfig.locale) },
                    { label: 'Discovery Source', value: device.source.toUpperCase() },
                    { label: 'Latency', value: device.latencyMs !== null ? `${device.latencyMs} ms` : '—' },
                    { label: 'Notes', value: device.notes || '—', wide: true },
                  ]}
                />
              </Card>

              <Card
                title="Blocked domains for this device"
                description="Domains listed here are blocked (NXDOMAIN) when this device uses HomeNet IQ DNS"
              >
                <div className="flex flex-col gap-4">
                  <form
                    className="flex flex-col gap-2 sm:flex-row sm:items-end"
                    onSubmit={(e) => {
                      e.preventDefault();
                      submitDomain(domainInput);
                    }}
                  >
                    <div className="flex-1">
                      <Input
                        label="Domain to block"
                        placeholder="e.g. youtube.com or instagram.com"
                        value={domainInput}
                        error={domainError}
                        onChange={(e) => {
                          setDomainInput(e.target.value);
                          if (domainError) setDomainError(undefined);
                        }}
                      />
                    </div>
                    <Button type="submit" leftIcon={ShieldBan} isLoading={addBlockedDomain.isPending}>
                      Block domain
                    </Button>
                  </form>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-muted">Quick block:</span>
                    {QUICK_BLOCK_DOMAINS.filter((d) => !blockedDomains.includes(d)).map((preset) => (
                      <Button
                        key={preset}
                        variant="outline"
                        size="sm"
                        leftIcon={Plus}
                        disabled={addBlockedDomain.isPending}
                        onClick={() => submitDomain(preset)}
                      >
                        {preset}
                      </Button>
                    ))}
                  </div>

                  {blockedDomains.length === 0 ? (
                    <p className="text-sm text-muted">No domain block rules set for this device yet.</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {blockedDomains.map((domain) => (
                        <Chip
                          key={domain}
                          label={domain}
                          onRemove={() =>
                            removeBlockedDomain.mutate(domain, {
                              onSuccess: () => toast.success(`Unblocked ${domain}`),
                              onError: (err) => toast.error(getErrorMessage(err)),
                            })
                          }
                        />
                      ))}
                    </div>
                  )}

                  <Alert variant="info">
                    Rules apply to DNS queries sent through HomeNet IQ&apos;s DNS proxy or agent. To block domains directly at the router without local DNS, add them in your Airtel ZTE F670S admin panel (192.168.1.1 → Security → URL Filter).
                  </Alert>
                </div>
              </Card>

              <Card
                title="Visited websites & top domains"
                actions={
                  <Link
                    to={`${ROUTES.dnsHistory}?deviceIp=${encodeURIComponent(device.ip)}`}
                    className="text-sm font-medium text-primary hover:underline"
                  >
                    Full DNS log
                  </Link>
                }
                flush
              >
                <DataTable
                  caption="Top domains for device"
                  columns={topDomainColumns}
                  data={topDomains}
                  getRowId={(r) => r.domain}
                  getRowName={(r) => r.domain}
                  searchable={false}
                  columnPicker={false}
                  hidePagination
                  mobile="cards"
                  className="p-4 pt-0"
                />
              </Card>

              <div className="grid gap-4 lg:grid-cols-2">
                <Card title="Recent DNS requests" flush>
                  <DataTable
                    caption="Device DNS requests"
                    columns={dnsColumns}
                    data={recentDns}
                    getRowId={(r) => r.id}
                    getRowName={(r) => r.domain}
                    searchable={false}
                    columnPicker={false}
                    hidePagination
                    mobile="cards"
                    className="p-4 pt-0"
                  />
                </Card>

                <Card title="Connection & activity events" flush>
                  <DataTable
                    caption="Device activity logs"
                    columns={logColumns}
                    data={recentLogs}
                    getRowId={(r) => r.id}
                    getRowName={(r) => r.message}
                    searchable={false}
                    columnPicker={false}
                    hidePagination
                    mobile="cards"
                    className="p-4 pt-0"
                  />
                </Card>
              </div>
            </>
          );
        }}
      </AsyncView>
    </PageContainer>
  );
}
