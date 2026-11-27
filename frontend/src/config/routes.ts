// Every path in the app. Never write a path as a string elsewhere.
export const ROUTES = {
  home: '/',
  devices: '/devices',
  deviceDetail: '/devices/:id',
  dnsHistory: '/dns-history',
  networkLogs: '/network-logs',
  analytics: '/analytics',
  login: '/login',
  register: '/register',
  verifyEmail: '/verify-email',
  forgotPassword: '/forgot-password',
  resetPassword: '/reset-password',
  profile: '/profile',
  notifications: '/notifications',
  settings: '/settings',
} as const;

export const deviceDetailPath = (id: string) => `/devices/${encodeURIComponent(id)}`;
