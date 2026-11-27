import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { Device } from '../models/Device.js';
import { DnsQuery } from '../models/DnsQuery.js';
import { broadcastRealtime } from '../services/realtime.service.js';

const router = Router();
router.use(requireAuth);

router.get('/', async (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const status = typeof req.query.status === 'string' ? req.query.status : '';
  const deviceIp = typeof req.query.deviceIp === 'string' ? req.query.deviceIp : '';
  const category = typeof req.query.category === 'string' ? req.query.category : '';
  const page = Math.max(1, Number(req.query.page || 1));
  const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize || 30)));

  const filter: Record<string, unknown> = {};
  if (status === 'allowed' || status === 'blocked') filter.status = status;
  if (deviceIp) filter.deviceIp = deviceIp;
  if (category) filter.category = category;
  if (search) {
    const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ domain: regex }, { deviceName: regex }, { deviceIp: regex }, { category: regex }];
  }

  const [items, total, blockedCount, allowedCount, deviceOptions] = await Promise.all([
    DnsQuery.find(filter)
      .sort({ timestamp: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean(),
    DnsQuery.countDocuments(filter),
    DnsQuery.countDocuments({ status: 'blocked' }),
    DnsQuery.countDocuments({ status: 'allowed' }),
    Device.find().select('ip customName hostname').sort({ ip: 1 }).lean(),
  ]);

  res.json({
    items: items.map((q) => ({ ...q, id: q._id.toString() })),
    total,
    page,
    pageSize,
    summary: { totalQueries: allowedCount + blockedCount, allowedCount, blockedCount },
    devices: deviceOptions.map((d) => ({
      ip: d.ip,
      name: d.customName || d.hostname || d.ip,
    })),
  });
});

router.get('/stats', async (_req, res) => {
  const [topDomains, topBlocked, byCategory, byDevice] = await Promise.all([
    DnsQuery.aggregate([
      { $group: { _id: '$domain', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 8 },
    ]),
    DnsQuery.aggregate([
      { $match: { status: 'blocked' } },
      { $group: { _id: '$domain', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 8 },
    ]),
    DnsQuery.aggregate([
      { $group: { _id: '$category', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 6 },
    ]),
    DnsQuery.aggregate([
      { $group: { _id: '$deviceName', count: { $sum: 1 }, blocked: { $sum: { $cond: [{ $eq: ['$status', 'blocked'] }, 1, 0] } } } },
      { $sort: { count: -1 } },
      { $limit: 8 },
    ]),
  ]);

  res.json({
    topDomains: topDomains.map((d) => ({ label: String(d._id), value: Number(d.count) })),
    topBlocked: topBlocked.map((d) => ({ label: String(d._id), value: Number(d.count) })),
    byCategory: byCategory.map((c) => ({ name: String(c._id || 'general'), value: Number(c.count) })),
    byDevice: byDevice.map((d) => ({
      label: String(d._id || 'Unknown'),
      values: { total: Number(d.count), blocked: Number(d.blocked) },
    })),
  });
});

const createDnsSchema = z.object({
  domain: z.string().min(3),
  queryType: z.string().optional().default('A'),
  deviceIp: z.string().min(7),
  status: z.enum(['allowed', 'blocked']).optional().default('allowed'),
  category: z.string().optional().default('general'),
  responseTimeMs: z.number().optional().default(14),
});

router.post('/', requireRole('admin', 'editor'), async (req, res) => {
  const parsed = createDnsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ message: 'Invalid DNS log input' });
    return;
  }

  const device = await Device.findOne({ ip: parsed.data.deviceIp }).lean();
  const created = await DnsQuery.create({
    ...parsed.data,
    deviceId: device?._id || null,
    deviceMac: device?.mac || '',
    deviceName: device ? device.customName || device.hostname || device.ip : parsed.data.deviceIp,
    source: 'system',
    timestamp: new Date(),
  });

  broadcastRealtime('dns.changed', { id: created._id.toString() });
  res.status(201).json({ ...created.toObject(), id: created._id.toString() });
});

export default router;
