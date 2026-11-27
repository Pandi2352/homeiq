import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { RefreshCw, Router, Wifi } from 'lucide-react';
import { Form, FormActions, FormField } from '@/components/form';
import { AsyncView } from '@/components/shared/states';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input, NumberInput, PasswordInput, Switch } from '@/components/ui/fields';
import { FormSkeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { appConfig } from '@/config/app.config';
import { getErrorMessage } from '@/services/api-error';
import {
  useRouterConfig,
  useSyncRouterNow,
  useTestRouterConnection,
  useUpdateRouterConfig,
} from '../hooks/useRouterSettings';

interface RouterFormValues {
  routerUrl: string;
  routerModel: string;
  username: string;
  password: string;
  subnetCidr: string;
  pollIntervalSeconds: number;
  adguardUrl: string;
  autoScanEnabled: boolean;
}

export function RouterSettingsTab() {
  const configQuery = useRouterConfig();
  const saveConfig = useUpdateRouterConfig();
  const testConn = useTestRouterConnection();
  const syncNow = useSyncRouterNow();

  const form = useForm<RouterFormValues>({
    defaultValues: {
      routerUrl: 'http://192.168.1.1',
      routerModel: 'ZTE F670S',
      username: 'admin',
      password: '',
      subnetCidr: '192.168.1.0/24',
      pollIntervalSeconds: 30,
      adguardUrl: '',
      autoScanEnabled: true,
    },
  });

  useEffect(() => {
    if (!configQuery.data) return;
    form.reset({
      routerUrl: configQuery.data.routerUrl,
      routerModel: configQuery.data.routerModel,
      username: configQuery.data.username,
      password: '',
      subnetCidr: configQuery.data.subnetCidr,
      pollIntervalSeconds: configQuery.data.pollIntervalSeconds,
      adguardUrl: configQuery.data.adguardUrl,
      autoScanEnabled: configQuery.data.autoScanEnabled,
    });
  }, [configQuery.data, form]);

  const handleTest = () => {
    const values = form.getValues();
    testConn.mutate(
      {
        routerUrl: values.routerUrl,
        username: values.username,
        ...(values.password ? { password: values.password } : {}),
      },
      {
        onSuccess: (res) => {
          if (res.authenticated) {
            toast.success(`Connected to ${res.model}: ${res.deviceCount} devices reported`);
          } else if (res.reachable) {
            toast.error(res.error || 'Router reached, but login failed');
          } else {
            toast.error(res.error || 'Router is unreachable');
          }
        },
        onError: (err) => toast.error(getErrorMessage(err)),
      }
    );
  };

  const handleSync = () => {
    syncNow.mutate(undefined, {
      onSuccess: (res) => toast.success(`Synced: ${res.onlineCount} online, ${res.discoveredCount} active`),
      onError: (err) => toast.error(getErrorMessage(err)),
    });
  };

  return (
    <Card
      title="Airtel Fiber Router (192.168.1.1)"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" leftIcon={Wifi} isLoading={testConn.isPending} onClick={handleTest}>
            Test login
          </Button>
          <Button variant="secondary" size="sm" leftIcon={RefreshCw} isLoading={syncNow.isPending} onClick={handleSync}>
            Sync now
          </Button>
        </div>
      }
    >
      <AsyncView
        data={configQuery.data}
        isLoading={configQuery.isPending}
        error={configQuery.error ? getErrorMessage(configQuery.error) : undefined}
        onRetry={() => void configQuery.refetch()}
        loader={<FormSkeleton fields={6} />}
      >
        {(cfg) => (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Badge
                variant={cfg.lastSyncStatus === 'ok' ? 'success' : cfg.lastSyncStatus === 'error' ? 'danger' : 'neutral'}
                icon={Router}
              >
                {cfg.routerModel}
              </Badge>
              <Badge variant={cfg.hasPassword ? 'info' : 'warning'}>
                {cfg.hasPassword ? 'Password saved (AES encrypted)' : 'Password not set'}
              </Badge>
              {cfg.lastSyncAt && (
                <span className="text-muted">
                  Last sync: {new Date(cfg.lastSyncAt).toLocaleString(appConfig.locale)}
                </span>
              )}
            </div>

            {cfg.lastSyncError && <Alert variant="warning">{cfg.lastSyncError}</Alert>}

            <Form
              form={form}
              onSubmit={async (values) => {
                await saveConfig.mutateAsync({
                  routerUrl: values.routerUrl,
                  routerModel: values.routerModel,
                  username: values.username,
                  ...(values.password ? { password: values.password } : {}),
                  subnetCidr: values.subnetCidr,
                  pollIntervalSeconds: values.pollIntervalSeconds,
                  adguardUrl: values.adguardUrl,
                  autoScanEnabled: values.autoScanEnabled,
                });
                toast.success('Router settings saved');
                form.setValue('password', '');
              }}
            >
              <FormField
                control={form.control}
                name="routerUrl"
                rules={{ required: 'Enter router URL' }}
                render={(field) => <Input {...field} label="Router URL" required placeholder="http://192.168.1.1" />}
              />
              <FormField
                control={form.control}
                name="routerModel"
                render={(field) => <Input {...field} label="Router model" placeholder="ZTE F670S" />}
              />
              <FormField
                control={form.control}
                name="username"
                rules={{ required: 'Enter router username' }}
                render={(field) => <Input {...field} label="Router admin username" required autoComplete="off" />}
              />
              <FormField
                control={form.control}
                name="password"
                render={(field) => (
                  <PasswordInput
                    {...field}
                    label="Router admin password"
                    helperText={cfg.hasPassword ? 'Leave blank to keep the existing encrypted password' : 'Stored encrypted on your local MongoDB'}
                    autoComplete="new-password"
                    placeholder={cfg.hasPassword ? '••••••••' : 'Enter router password'}
                  />
                )}
              />
              <FormField
                control={form.control}
                name="subnetCidr"
                render={(field) => <Input {...field} label="LAN Subnet CIDR" placeholder="192.168.1.0/24" />}
              />
              <FormField
                control={form.control}
                name="pollIntervalSeconds"
                render={(field) => (
                  <NumberInput
                    {...field}
                    label="Auto-scan interval (seconds)"
                    min={15}
                    max={3600}
                    value={field.value ?? 30}
                    onChange={(v) => field.onChange(v ?? 30)}
                  />
                )}
              />
              <FormField
                control={form.control}
                name="adguardUrl"
                render={(field) => (
                  <Input
                    {...field}
                    label="AdGuard Home URL (optional)"
                    helperText="If you run AdGuard Home on your LAN, HomeNet IQ imports per-device DNS history from it"
                    placeholder="http://192.168.1.6:3000"
                  />
                )}
              />
              <FormField
                control={form.control}
                name="autoScanEnabled"
                render={(field) => (
                  <Switch
                    label="Enable automatic router & LAN discovery"
                    description="Periodically syncs Airtel router clients and Windows ARP table"
                    value={Boolean(field.value)}
                    onChange={field.onChange}
                  />
                )}
              />
              <FormActions submitLabel="Save router settings" />
            </Form>
          </div>
        )}
      </AsyncView>
    </Card>
  );
}
