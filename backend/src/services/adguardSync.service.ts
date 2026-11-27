import { Device } from '../models/Device.js';
import { DnsQuery } from '../models/DnsQuery.js';
import { broadcastRealtime } from './realtime.service.js';

interface AdGuardQueryEntry {
  time?: string;
  question?: { name?: string; type?: string };
  client?: string;
  reason?: string;
  status?: string;
  elapsedMs?: string | number;
}

export async function syncAdGuardQueryLog(adguardUrl: string): Promise<number> {
  const baseUrl = adguardUrl.trim().replace(/\/+$/, '');
  if (!baseUrl) return 0;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`${baseUrl}/control/querylog?limit=100`, { signal: controller.signal });
    if (!res.ok) return 0;

    const json = (await res.json()) as { data?: AdGuardQueryEntry[] };
    const rows = Array.isArray(json.data) ? json.data : [];
    if (rows.length === 0) return 0;

    const latestExisting = await DnsQuery.findOne({ source: 'adguard' }).sort({ timestamp: -1 }).lean();
    const cutoff = latestExisting ? latestExisting.timestamp.getTime() : 0;

    const devices = await Device.find().select('_id ip mac customName hostname').lean();
    const byIp = new Map(devices.map((d) => [d.ip, d]));

    let inserted = 0;
    for (const row of rows) {
      const domain = row.question?.name?.replace(/\.$/, '').toLowerCase();
      const ts = row.time ? new Date(row.time) : new Date();
      if (!domain || Number.isNaN(ts.getTime()) || ts.getTime() <= cutoff) continue;

      const clientIp = (row.client || '').trim();
      const dev = byIp.get(clientIp);
      const isBlocked = /Filtered|Blocked/i.test(row.reason || '') || /Filtered/i.test(row.status || '');

      await DnsQuery.create({
        domain,
        queryType: (row.question?.type || 'A').toUpperCase(),
        deviceId: dev?._id || null,
        deviceIp: clientIp,
        deviceMac: dev?.mac || '',
        deviceName: dev ? dev.customName || dev.hostname || dev.ip : clientIp || 'AdGuard Client',
        status: isBlocked ? 'blocked' : 'allowed',
        category: isBlocked ? 'filtered' : 'general',
        responseTimeMs: row.elapsedMs !== undefined ? Math.round(Number(row.elapsedMs)) : null,
        source: 'adguard',
        timestamp: ts,
      });
      inserted += 1;
    }

    if (inserted > 0) {
      broadcastRealtime('dns.changed', { source: 'adguard', inserted });
      broadcastRealtime('dashboard.changed', { source: 'adguard' });
    }
    return inserted;
  } catch {
    return 0;
  } finally {
    clearTimeout(timer);
  }
}
