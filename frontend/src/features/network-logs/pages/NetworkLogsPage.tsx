import { useState } from 'react';
import { AlertTriangle, BellRing, ScrollText } from 'lucide-react';
import { PageContainer, PageHeader } from '@/components/layout/page';
import { DataTable, FilterBar, useTableState, type Column, type TableState } from '@/components/shared/data-table';
import { Badge } from '@/components/ui/badge';
import { StatCard } from '@/components/ui/card';
import { Dropdown } from '@/components/ui/fields';
import { appConfig } from '@/config/app.config';
import { getErrorMessage } from '@/services/api-error';
import { useNetworkLogs } from '../hooks/useLogs';
import type { NetworkLogEntry } from '../services/logs.service';

const SEVERITY_OPTIONS = [
  { value: 'info', label: 'Info' },
  { value: 'warning', label: 'Warning' },
  { value: 'critical', label: 'Critical' },
];

const EVENT_TYPE_OPTIONS = [
  { value: 'device_joined', label: 'New device joined' },
  { value: 'device_online', label: 'Device online' },
  { value: 'device_offline', label: 'Device offline' },
  { value: 'ip_changed', label: 'IP changed' },
  { value: 'dns_blocked', label: 'DNS blocked' },
  { value: 'security_alert', label: 'Security alert' },
  { value: 'router_sync', label: 'Router sync' },
];

const columns: Column<NetworkLogEntry>[] = [
  {
    id: 'timestamp',
    header: 'Time',
    value: (l) => new Date(l.timestamp).toLocaleString(appConfig.locale, { dateStyle: 'short', timeStyle: 'medium' }),
  },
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
  { id: 'type', header: 'Event Type', value: (l) => l.type.replaceAll('_', ' ') },
  {
    id: 'deviceName',
    header: 'Device',
    value: (l) => (l.deviceName ? `${l.deviceName}${l.deviceIp ? ` (${l.deviceIp})` : ''}` : 'System'),
  },
  { id: 'message', header: 'Details', value: (l) => l.message },
];

export function NetworkLogsPage() {
  const [tableState, setTableState] = useTableState({ pageSize: 30 });
  const [severityFilter, setSeverityFilter] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState<string | null>(null);

  const query = useNetworkLogs({
    search: tableState.search,
    page: tableState.page,
    pageSize: tableState.pageSize,
    ...(severityFilter ? { severity: severityFilter } : {}),
    ...(typeFilter ? { type: typeFilter } : {}),
  });

  const summary = query.data?.summary;
  const isFiltered = Boolean(severityFilter || typeFilter || tableState.search);

  const clearFilters = () => {
    setSeverityFilter(null);
    setTypeFilter(null);
    setTableState({ ...tableState, search: '', page: 1 });
  };

  const activeFilters = [
    ...(severityFilter ? [{ id: 'severity', label: `Severity: ${severityFilter}`, onRemove: () => setSeverityFilter(null) }] : []),
    ...(typeFilter ? [{ id: 'type', label: `Type: ${typeFilter.replaceAll('_', ' ')}`, onRemove: () => setTypeFilter(null) }] : []),
  ];

  return (
    <PageContainer>
      <PageHeader
        title="Network Logs"
        description="Connection events, IP changes, router syncs, and security alerts"
      />

      <section aria-label="Log summary" className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Matching events" icon={ScrollText} isLoading={query.isPending} value={summary ? summary.totalEvents : '—'} />
        <StatCard label="Warnings" icon={BellRing} isLoading={query.isPending} value={summary ? summary.warningCount : '—'} />
        <StatCard label="Critical alerts" icon={AlertTriangle} isLoading={query.isPending} value={summary ? summary.criticalCount : '—'} />
      </section>

      <DataTable
        caption="Network event logs"
        mode="server"
        columns={columns}
        data={query.data?.items ?? []}
        total={query.data?.total ?? 0}
        state={tableState}
        onStateChange={(next: TableState) => setTableState(next)}
        getRowId={(l) => l.id}
        getRowName={(l) => l.message}
        isLoading={query.isPending}
        isFetching={query.isPlaceholderData}
        error={query.error ? getErrorMessage(query.error) : undefined}
        onRetry={() => void query.refetch()}
        searchPlaceholder="Search event message, device, IP..."
        exportName="homenet-network-logs"
        mobile="cards"
        isFiltered={isFiltered}
        onClearFilters={clearFilters}
        toolbar={
          <FilterBar active={activeFilters} onClearAll={clearFilters}>
            <Dropdown<string>
              label="Severity"
              hideLabel
              placeholder="All severities"
              clearable
              value={severityFilter}
              onChange={(v) => {
                setSeverityFilter(v);
                setTableState({ ...tableState, page: 1 });
              }}
              options={SEVERITY_OPTIONS}
            />
            <Dropdown<string>
              label="Event type"
              hideLabel
              placeholder="All event types"
              clearable
              value={typeFilter}
              onChange={(v) => {
                setTypeFilter(v);
                setTableState({ ...tableState, page: 1 });
              }}
              options={EVENT_TYPE_OPTIONS}
            />
          </FilterBar>
        }
      />
    </PageContainer>
  );
}
