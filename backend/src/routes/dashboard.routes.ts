import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { Device } from '../models/Device.js';
import { DnsQuery } from '../models/DnsQuery.js';
import { NetworkLog } from '../models/NetworkLog.js';
import { getOrCreateRouterConfig } from '../services/syncEngine.service.js';

const router = Router();
router.use(requireAuth);

function getPeriodWindow(period: string): { days: number; buckets: number } {
  if (period === '30d') return { days: 30, buckets: 10 };
  if (period === '12m') return { days: 365, buckets: 12 };
  return { days: 7, buckets: 7 };
}

router.get('/', async (req, res) => {
  const period = typeof req.query.period === 'string' ? req.query.period : '7d';
  const { days, buckets } = getPeriodWindow(period);
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  const [
    totalDevices,
    onlineDevices,
    offlineDevices,
    dnsTotal,
    dnsBlocked,
    recentAlertsCount,
    devicesBySsid,
    recentDevices,
    recentLogs,
    routerConfig,
    dnsEvents,
  ] = await Promise.all([
    Device.countDocuments(),
    Device.countDocuments({ status: 'online' }),
    Device.countDocuments({ status: 'offline' }),
    DnsQuery.countDocuments({ timestamp: { $gte: since } }),
    DnsQuery.countDocuments({ timestamp: { $gte: since }, status: 'blocked' }),
    NetworkLog.countDocuments({ timestamp: { $gte: since }, severity: { $in: ['warning', 'critical'] } }),
    Device.aggregate([{ $group: { _id: '$ssid', count: { $sum: 1 } } }, { $sort: { count: -1 } }, { $limit: 6 }]),
    Device.find().sort({ status: -1, lastSeen: -1 }).limit(8).lean(),
    NetworkLog.find().sort({ timestamp: -1 }).limit(8).lean(),
    getOrCreateRouterConfig(),
    DnsQuery.find({ timestamp: { $gte: since } }).select('status timestamp').lean(),
  ]);

  const bucketMs = (Date.now() - since.getTime()) / buckets;
  const trendMap = new Map<string, { allowed: number; blocked: number }>();
  const labels: string[] = [];

  for (let i = 0; i < buckets; i++) {
    const dt = new Date(since.getTime() + bucketMs * (i + 1));
    const label =
      period === '12m'
        ? dt.toLocaleDateString('en-IN', { month: 'short' })
        : dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
    labels.push(label);
    if (!trendMap.has(label)) trendMap.set(label, { allowed: 0, blocked: 0 });
  }

  for (const ev of dnsEvents) {
    const idx = Math.min(buckets - 1, Math.max(0, Math.floor((ev.timestamp.getTime() - since.getTime()) / bucketMs)));
    const label = labels[idx];
    const bucket = trendMap.get(label);
    if (bucket) {
      if (ev.status === 'blocked') bucket.blocked += 1;
      else bucket.allowed += 1;
    }
  }

  const trend = [...trendMap.entries()].map(([label, values]) => ({ label, values }));

  res.json({
    period,
    metrics: {
      totalDevices,
      onlineDevices,
      offlineDevices,
      dnsTotal,
      dnsBlocked,
      recentAlertsCount,
    },
    router: {
      url: routerConfig.routerUrl,
      model: routerConfig.routerModel,
      lastSyncAt: routerConfig.lastSyncAt,
      lastSyncStatus: routerConfig.lastSyncStatus,
      lastSyncError: routerConfig.lastSyncError,
      wanIp: routerConfig.wanIp,
      uptime: routerConfig.routerUptime,
    },
    trend,
    ssidBreakdown: devicesBySsid.map((s) => ({
      label: String(s._id || 'Airtel Fiber LAN'),
      value: Number(s.count),
    })),
    recentDevices: recentDevices.map((d) => ({
      id: d._id.toString(),
      name: d.customName || d.hostname || d.ip,
      ip: d.ip,
      mac: d.mac,
      ssid: d.ssid,
      band: d.band,
      status: d.status,
      vendor: d.vendor,
      lastSeen: d.lastSeen,
    })),
    recentAlerts: recentLogs.map((l) => ({
      id: l._id.toString(),
      type: l.type,
      severity: l.severity,
      message: l.message,
      deviceName: l.deviceName,
      timestamp: l.timestamp,
    })),
  });
});

router.get('/analytics', async (req, res) => {
  const period = typeof req.query.period === 'string' ? req.query.period : '7d';
  const { days } = getPeriodWindow(period);
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  const [byType, byBand, byVendor, dnsByCategory, topTalkers, logsBySeverity] = await Promise.all([
    Device.aggregate([{ $group: { _id: '$deviceType', count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
    Device.aggregate([{ $group: { _id: '$band', count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
    Device.aggregate([{ $group: { _id: '$vendor', count: { $sum: 1 } } }, { $sort: { count: -1 } }, { $limit: 6 }]),
    DnsQuery.aggregate([
      { $match: { timestamp: { $gte: since } } },
      { $group: { _id: '$category', allowed: { $sum: { $cond: [{ $eq: ['$status', 'allowed'] }, 1, 0] } }, blocked: { $sum: { $cond: [{ $eq: ['$status', 'blocked'] }, 1, 0] } } } },
      { $sort: { allowed: -1 } },
      { $limit: 6 },
    ]),
    DnsQuery.aggregate([
      { $match: { timestamp: { $gte: since } } },
      { $group: { _id: '$deviceName', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 6 },
    ]),
    NetworkLog.aggregate([
      { $match: { timestamp: { $gte: since } } },
      { $group: { _id: '$severity', count: { $sum: 1 } } },
    ]),
  ]);

  res.json({
    byType: byType.map((t) => ({ label: String(t._id || 'other'), value: Number(t.count) })),
    byBand: byBand.map((b) => ({ label: String(b._id || 'Unknown'), value: Number(b.count) })),
    byVendor: byVendor.map((v) => ({ label: String(v._id || 'Unknown'), value: Number(v.count) })),
    dnsByCategory: dnsByCategory.map((c) => ({
      label: String(c._id || 'general'),
      values: { allowed: Number(c.allowed), blocked: Number(c.blocked) },
    })),
    topTalkers: topTalkers.map((t) => ({ label: String(t._id || 'Unknown'), value: Number(t.count) })),
    logsBySeverity: logsBySeverity.map((s) => ({ label: String(s._id || 'info'), value: Number(s.count) })),
  });
});

export default router;
