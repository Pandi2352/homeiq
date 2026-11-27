import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Eye, Globe, Laptop, Pencil, Plus, RefreshCw, ShieldAlert, ShieldCheck, Trash2, Wifi } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { Form, FormActions, FormField } from '@/components/form';
import { PageContainer, PageHeader } from '@/components/layout/page';
import { DataTable, FilterBar, type Column, type TableState } from '@/components/shared/data-table';
import { useConfirm } from '@/components/shared/confirm';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { StatCard } from '@/components/ui/card';
import { Dropdown, Input, Switch, Textarea } from '@/components/ui/fields';
import { Modal } from '@/components/ui/modal';
import { toast } from '@/components/ui/toast';
import { appConfig } from '@/config/app.config';
import { deviceDetailPath, ROUTES } from '@/config/routes';
import { useTableState } from '@/components/shared/data-table';
import { getErrorMessage } from '@/services/api-error';
import { useCreateDevice, useDeleteDevice, useDevices, useScanNetwork, useUpdateDevice } from '../hooks/useDevices';
import type { CreateDeviceInput, DeviceType, NetworkDevice, UpdateDeviceInput } from '../services/devices.service';

const DEVICE_TYPES: Array<{ value: DeviceType; label: string }> = [
  { value: 'phone', label: 'Phone' },
  { value: 'laptop', label: 'Laptop' },
  { value: 'desktop', label: 'Desktop PC' },
  { value: 'tablet', label: 'Tablet' },
  { value: 'tv', label: 'Smart TV' },
  { value: 'iot', label: 'IoT / Smart Home' },
  { value: 'router', label: 'Router / AP' },
  { value: 'other', label: 'Other' },
];

const STATUS_OPTIONS = [
  { value: 'online', label: 'Online' },
  { value: 'offline', label: 'Offline' },
];

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(appConfig.locale, { dateStyle: 'short', timeStyle: 'short' });
}

export function DevicesPage() {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [tableState, setTableState] = useTableState({ pageSize: 25, sort: { id: 'lastSeen', direction: 'desc' } });
  const [statusFilter, setStatusFilter] = useState<string | null>(null);
  const [ssidFilter, setSsidFilter] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState<DeviceType | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<NetworkDevice | null>(null);

  const query = useDevices({
    search: tableState.search,
    page: tableState.page,
    pageSize: tableState.pageSize,
    sort: tableState.sort?.id ?? 'lastSeen',
    order: tableState.sort?.direction ?? 'desc',
    ...(statusFilter ? { status: statusFilter } : {}),
    ...(ssidFilter ? { ssid: ssidFilter } : {}),
    ...(typeFilter ? { deviceType: typeFilter } : {}),
  });

  const scan = useScanNetwork();
  const createDevice = useCreateDevice();
  const updateDevice = useUpdateDevice();
  const deleteDevice = useDeleteDevice();

  const addForm = useForm<CreateDeviceInput>({
    defaultValues: { mac: '', ip: '192.168.1.', customName: '', ssid: 'Airtel Fiber LAN', deviceType: 'other', trusted: false, notes: '' },
  });

  const editForm = useForm<UpdateDeviceInput>({
    defaultValues: { customName: '', deviceType: 'other', ssid: '', trusted: false, blocked: false, notes: '' },
  });

  const openEdit = (device: NetworkDevice) => {
    setEditing(device);
    editForm.reset({
      customName: device.customName || device.hostname || '',
      deviceType: device.deviceType,
      ssid: device.ssid,
      trusted: device.trusted,
      blocked: device.blocked,
      notes: device.notes,
    });
  };

  const handleScan = () => {
    scan.mutate(undefined, {
      onSuccess: (res) => toast.success(`Discovered ${res.discoveredCount} active devices (${res.onlineCount} online)`),
      onError: (err) => toast.error(getErrorMessage(err)),
    });
  };

  const handleDelete = async (device: NetworkDevice) => {
    const name = device.customName || device.hostname || device.ip;
    const ok = await confirm({
      title: `Remove ${name}?`,
      message: 'This removes the device record from HomeNet IQ inventory.',
      confirmLabel: 'Remove',
      variant: 'danger',
    });
    if (!ok) return;
    deleteDevice.mutate(device.id, {
      onSuccess: () => toast.success(`Removed ${name}`),
      onError: (err) => toast.error(getErrorMessage(err)),
    });
  };

  const columns: Column<NetworkDevice>[] = [
    {
      id: 'customName',
      header: 'Device',
      sortable: true,
      value: (d) => d.customName || d.hostname || d.ip,
      cell: (d) => (
        <div className="min-w-0">
          <Link to={deviceDetailPath(d.id)} className="font-medium text-primary hover:underline">
            {d.customName || d.hostname || d.ip}
          </Link>
          <div className="text-xs text-muted">
            {d.vendor} · {d.deviceType}
          </div>
        </div>
      ),
    },
    { id: 'ip', header: 'IP Address', sortable: true, value: (d) => d.ip },
    { id: 'mac', header: 'MAC Address', value: (d) => d.mac },
    {
      id: 'ssid',
      header: 'SSID / Band',
      sortable: true,
      value: (d) => d.ssid,
      cell: (d) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <span>{d.ssid}</span>
          <Badge variant="neutral" size="sm">
            {d.band}
          </Badge>
        </div>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      sortable: true,
      value: (d) => d.status,
      cell: (d) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant={d.status === 'online' ? 'success' : 'neutral'}>
            {d.status === 'online' ? 'Online' : 'Offline'}
          </Badge>
          {d.trusted && (
            <Badge variant="info" size="sm">
              Trusted
            </Badge>
          )}
          {d.blocked && (
            <Badge variant="danger" size="sm">
              Flagged
            </Badge>
          )}
        </div>
      ),
    },
    {
      id: 'lastSeen',
      header: 'Last seen',
      sortable: true,
      value: (d) => formatDateTime(d.lastSeen),
    },
  ];

  const summary = query.data?.summary;
  const ssidOptions = (summary?.ssids ?? []).map((s) => ({ value: s, label: s }));
  const isFiltered = Boolean(statusFilter || ssidFilter || typeFilter || tableState.search);

  const clearFilters = () => {
    setStatusFilter(null);
    setSsidFilter(null);
    setTypeFilter(null);
    setTableState({ ...tableState, search: '', page: 1 });
  };

  const activeFilters = [
    ...(statusFilter ? [{ id: 'status', label: `Status: ${statusFilter}`, onRemove: () => setStatusFilter(null) }] : []),
    ...(ssidFilter ? [{ id: 'ssid', label: `SSID: ${ssidFilter}`, onRemove: () => setSsidFilter(null) }] : []),
    ...(typeFilter ? [{ id: 'type', label: `Type: ${typeFilter}`, onRemove: () => setTypeFilter(null) }] : []),
  ];

  return (
    <PageContainer>
      <PageHeader
        title="Connected Devices"
        description="Inventory of devices discovered on your Airtel Fiber LAN & Wi-Fi"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" leftIcon={Plus} onClick={() => setAddOpen(true)}>
              Add device
            </Button>
            <Button leftIcon={RefreshCw} isLoading={scan.isPending} onClick={handleScan}>
              Scan LAN & router
            </Button>
          </div>
        }
      />

      <section aria-label="Device totals" className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total devices" icon={Laptop} isLoading={query.isPending} value={summary ? summary.totalCount : '—'} />
        <StatCard label="Online" icon={Wifi} isLoading={query.isPending} value={summary ? summary.onlineCount : '—'} />
        <StatCard label="Offline" icon={ShieldAlert} isLoading={query.isPending} value={summary ? summary.offlineCount : '—'} />
      </section>

      <DataTable
        caption="Connected devices"
        mode="server"
        columns={columns}
        data={query.data?.items ?? []}
        total={query.data?.total ?? 0}
        state={tableState}
        onStateChange={(next: TableState) => setTableState(next)}
        getRowId={(d) => d.id}
        getRowName={(d) => d.customName || d.hostname || d.ip}
        isLoading={query.isPending}
        isFetching={query.isPlaceholderData}
        error={query.error ? getErrorMessage(query.error) : undefined}
        onRetry={() => void query.refetch()}
        searchPlaceholder="Search name, IP, MAC, vendor..."
        exportName="homenet-devices"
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
              onChange={(v) => {
                setStatusFilter(v);
                setTableState({ ...tableState, page: 1 });
              }}
              options={STATUS_OPTIONS}
            />
            <Dropdown<string>
              label="SSID"
              hideLabel
              placeholder="All SSIDs"
              clearable
              value={ssidFilter}
              onChange={(v) => {
                setSsidFilter(v);
                setTableState({ ...tableState, page: 1 });
              }}
              options={ssidOptions}
            />
            <Dropdown<DeviceType>
              label="Device type"
              hideLabel
              placeholder="All types"
              clearable
              value={typeFilter}
              onChange={(v) => {
                setTypeFilter(v);
                setTableState({ ...tableState, page: 1 });
              }}
              options={DEVICE_TYPES}
            />
          </FilterBar>
        }
        rowActions={(device) => [
          { label: 'View details', icon: Eye, onSelect: () => void navigate(deviceDetailPath(device.id)) },
          {
            label: 'Browsing / DNS',
            icon: Globe,
            onSelect: () => void navigate(`${ROUTES.dnsHistory}?deviceIp=${encodeURIComponent(device.ip)}`),
          },
          { label: 'Rename / edit', icon: Pencil, onSelect: () => openEdit(device) },
          {
            label: device.trusted ? 'Mark untrusted' : 'Mark trusted',
            icon: ShieldCheck,
            onSelect: () =>
              updateDevice.mutate(
                { targetId: device.id, input: { trusted: !device.trusted } },
                { onError: (err) => toast.error(getErrorMessage(err)) }
              ),
          },
          { label: 'Remove', icon: Trash2, variant: 'danger', onSelect: () => void handleDelete(device) },
        ]}
      />

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add device manually">
        <Form
          form={addForm}
          onSubmit={async (values) => {
            await createDevice.mutateAsync(values);
            toast.success('Device added');
            addForm.reset();
            setAddOpen(false);
          }}
        >
          <FormField
            control={addForm.control}
            name="customName"
            render={(field) => <Input {...field} label="Device name" placeholder="e.g. Living Room TV" />}
          />
          <FormField
            control={addForm.control}
            name="ip"
            rules={{ required: 'Enter an IPv4 address' }}
            render={(field) => <Input {...field} label="IP Address" required placeholder="192.168.1.20" />}
          />
          <FormField
            control={addForm.control}
            name="mac"
            rules={{ required: 'Enter a MAC address' }}
            render={(field) => <Input {...field} label="MAC Address" required placeholder="AA:BB:CC:DD:EE:FF" />}
          />
          <FormField
            control={addForm.control}
            name="deviceType"
            render={(field) => (
              <Dropdown<DeviceType>
                {...field}
                label="Device type"
                value={field.value ?? 'other'}
                onChange={(v) => field.onChange(v ?? 'other')}
                options={DEVICE_TYPES}
              />
            )}
          />
          <FormField
            control={addForm.control}
            name="ssid"
            render={(field) => <Input {...field} label="SSID / Segment" placeholder="Airtel_WiFi_5G" />}
          />
          <FormActions submitLabel="Save device" onCancel={() => setAddOpen(false)} />
        </Form>
      </Modal>

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title="Edit device">
        <Form
          form={editForm}
          onSubmit={async (values) => {
            if (!editing) return;
            await updateDevice.mutateAsync({ targetId: editing.id, input: values });
            toast.success('Device updated');
            setEditing(null);
          }}
        >
          <FormField
            control={editForm.control}
            name="customName"
            render={(field) => <Input {...field} label="Display name" placeholder="Friendly device name" />}
          />
          <FormField
            control={editForm.control}
            name="deviceType"
            render={(field) => (
              <Dropdown<DeviceType>
                {...field}
                label="Device type"
                value={field.value ?? 'other'}
                onChange={(v) => field.onChange(v ?? 'other')}
                options={DEVICE_TYPES}
              />
            )}
          />
          <FormField
            control={editForm.control}
            name="ssid"
            render={(field) => <Input {...field} label="SSID / Network" />}
          />
          <FormField
            control={editForm.control}
            name="trusted"
            render={(field) => (
              <Switch
                label="Trusted device"
                description="Known household device on your Airtel LAN"
                value={Boolean(field.value)}
                onChange={field.onChange}
              />
            )}
          />
          <FormField
            control={editForm.control}
            name="notes"
            render={(field) => <Textarea {...field} label="Notes" rows={3} />}
          />
          <FormActions submitLabel="Save changes" onCancel={() => setEditing(null)} />
        </Form>
      </Modal>
    </PageContainer>
  );
}
