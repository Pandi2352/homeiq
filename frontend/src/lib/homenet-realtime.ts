import { env } from '@/config/env';
import { createRealtime } from '@/lib/realtime';
import { api } from '@/services/api';

export const homenetRealtime = createRealtime({
  getUrl: async () => {
    const { ticket } = await api.post<{ ticket: string }>('/realtime/ticket');
    return `${env.wsUrl}?ticket=${encodeURIComponent(ticket)}`;
  },
});
