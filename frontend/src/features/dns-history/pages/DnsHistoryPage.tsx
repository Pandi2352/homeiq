import { Globe, ShieldBan, ShieldCheck } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { PageContainer, PageHeader } from '@/components/layout/page';
import { RankChart } from '@/components/shared/charts';
import { DataTable, FilterBar, useTableState, type Column, type TableState } from '@/components/shared/data-table';
import { Badge } from '@/components/ui/badge';
import { StatCard } from '@/components/ui/card';
import { Dropdown } from '@/components/ui/fields';
import { appConfig } from '@/config/app.config';
import { getErrorMessage } from '@/services/api-error';
import { useDnsHistory, useDnsStats } from '../hooks/useDns';
import type { DnsQueryEntry } from '../services/dns.service';

const STATUS_OPTIONS = [
  { value: 'allowed', label: 'Allowed' },
  { value: 'blocked', label: 'Blocked' },
];

const columns: Column<DnsQueryEntry>[] = [
  {
    id: 'timestamp',
    header: 'Time',
    value: (q) => new Date(q.timestamp).toLocaleString(appConfig.locale, { dateStyle: 'short', timeStyle: 'medium' }),
  },
  { id: 'domain', header: 'Domain', value: (q) => q.domain },
  { id: 'queryType', header: 'Type', value: (q) => q.queryType },
  {
    id: 'deviceName',
    header: 'Device',
    value: (q) => `${q.deviceName} (${q.deviceIp || 'Local'})`,
  },
  { id: 'category', header: 'Category', value: (q) => q.category },
  {
    id: 'status',
    header: 'Status',
    value: (q) => q.status,
    cell: (q) => (
      <Badge variant={q.status === 'blocked' ? 'danger' : 'success'}>
        {q.status === 'blocked' ? 'Blocked' : 'Allowed'}
      </Badge>
    ),
  },
];

export function DnsHistoryPage() {
  const [params, setParams] = useSearchParams();
  const [tableState, setTableState] = useTableState({ pageSize: 30 });
  const statusFilter = params.get('status');
  const deviceFilter = params.get('deviceIp');

  const setFilterParam = (key: 'status' | 'deviceIp', value: string | null) => {
    setParams(
      (old) => {
        const next = new URLSearchParams(old);
        if (value) next.set(key, value);
        else next.delete(key);
        next.delete('page');
        return next;
      },
      { replace: true }
    );
  };

  const query = useDnsHistory({
    search: tableState.search,
    page: tableState.page,
    pageSize: tableState.pageSize,
    ...(statusFilter ? { status: statusFilter } : {}),
    ...(deviceFilter ? { deviceIp: deviceFilter } : {}),
  });
  const stats = useDnsStats();

  const summary = query.data?.summary;
  const deviceOptions = (query.data?.devices ?? []).map((d) => ({ value: d.ip, label: `${d.name} (${d.ip})` }));
  const isFiltered = Boolean(statusFilter || deviceFilter || tableState.search);

  const clearFilters = () => {
    setParams(
      (old) => {
        const next = new URLSearchParams(old);
        next.delete('status');
        next.delete('deviceIp');
        next.delete('q');
        next.delete('page');
        return next;
      },
      { replace: true }
    );
  };

  const activeFilters = [
    ...(statusFilter ? [{ id: 'status', label: `Status: ${statusFilter}`, onRemove: () => setFilterParam('status', null) }] : []),
    ...(deviceFilter ? [{ id: 'device', label: `Device: ${deviceFilter}`, onRemove: () => setFilterParam('deviceIp', null) }] : []),
  ];

  return (
    <PageContainer>
      <PageHeader
        title="DNS History"
        description="Domain lookups collected from your Windows Monitoring Agent or AdGuard Home"
      />

      <section aria-label="DNS summary" className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total DNS requests" icon={Globe} isLoading={query.isPending} value={summary ? summary.totalQueries : '—'} />
        <StatCard label="Allowed domains" icon={ShieldCheck} isLoading={query.isPending} value={summary ? summary.allowedCount : '—'} />
        <StatCard label="Blocked domains" icon={ShieldBan} isLoading={query.isPending} value={summary ? summary.blockedCount : '—'} />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <RankChart
          title="Top queried domains"
          labelHeading="Domain"
          valueHeading="Queries"
          data={stats.data?.topDomains}
          isLoading={stats.isPending}
          isFetching={stats.isFetching}
        />
        <RankChart
          title="Top blocked domains"
          labelHeading="Domain"
          valueHeading="Blocked"
          data={stats.data?.topBlocked}
          isLoading={stats.isPending}
          isFetching={stats.isFetching}
        />
      </div>

      <DataTable
        caption="DNS query history"
        mode="server"
        columns={columns}
        data={query.data?.items ?? []}
        total={query.data?.total ?? 0}
        state={tableState}
        onStateChange={(next: TableState) => setTableState(next)}
        getRowId={(q) => q.id}
        getRowName={(q) => q.domain}
        isLoading={query.isPending}
        isFetching={query.isPlaceholderData}
        error={query.error ? getErrorMessage(query.error) : undefined}
        onRetry={() => void query.refetch()}
        searchPlaceholder="Search domain or device..."
        exportName="homenet-dns-history"
        mobile="cards"
        isFiltered={isFiltered}
        onClearFilters={clearFilters}
        toolbar={
          <FilterBar active={activeFilters} onClearAll={clearFilters}>
            <Dropdown<string>
              label="Status"
              hideLabel
              placeholder="All statuses"
              clearable
              value={statusFilter}
              onChange={(v) => setFilterParam('status', v)}
              options={STATUS_OPTIONS}
            />
            <Dropdown<string>
              label="Device"
              hideLabel
              placeholder="All devices"
              clearable
              searchable
              value={deviceFilter}
              onChange={(v) => setFilterParam('deviceIp', v)}
              options={deviceOptions}
            />
          </FilterBar>
        }
      />
    </PageContainer>
  );
}
