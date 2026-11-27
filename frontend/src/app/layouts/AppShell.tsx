import { User } from 'lucide-react';
import { useNavigate } from 'react-router';
import { UserMenu } from '@/components/layout/navbar';
import { ThemeMenu } from '@/components/shared/theme';
import { appConfig } from '@/config/app.config';
import { APP_NAV } from '@/config/navigation';
import type { Permission } from '@/config/permissions';
import { ROUTES } from '@/config/routes';
import { useAuth, usePermission } from '@/features/auth';
import { NotificationBell } from '@/features/notifications/components/NotificationBell';
import { notificationKeys } from '@/features/notifications/hooks/useNotifications';
import { RealtimeContext, useRealtimeConnection, useRealtimeInvalidate } from '@/hooks/useRealtime';
import { homenetRealtime } from '@/lib/homenet-realtime';
import { AppLayout } from './AppLayout';

function RealtimeSync() {
  useRealtimeInvalidate('notification', notificationKeys.all);
  useRealtimeInvalidate('devices.changed', ['devices']);
  useRealtimeInvalidate('dashboard.changed', ['dashboard']);
  useRealtimeInvalidate('dns.changed', ['dns']);
  useRealtimeInvalidate('logs.changed', ['logs']);
  return null;
}

/** The frame around every page: menu, navbar, account, and live WebSocket updates. */
export function AppShell() {
  const { user, signOut } = useAuth();
  const { can } = usePermission();
  const navigate = useNavigate();

  useRealtimeConnection(homenetRealtime);

  return (
    <RealtimeContext value={homenetRealtime}>
      <RealtimeSync />
      <AppLayout
        nav={APP_NAV}
        can={(permission) => can(permission as Permission)}
        header={<span className="truncate font-semibold">{appConfig.name}</span>}
        navbar={{
          right: (
            <>
              <ThemeMenu />
              <NotificationBell />
              {user && (
                <UserMenu
                  user={user}
                  items={[{ label: 'Profile', icon: User, onSelect: () => void navigate(ROUTES.profile) }]}
                  onSignOut={() => void signOut().catch(() => undefined)}
                />
              )}
            </>
          ),
        }}
      />
    </RealtimeContext>
  );
}
