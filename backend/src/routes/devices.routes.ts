import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { Device } from '../models/Device.js';
import { DnsQuery } from '../models/DnsQuery.js';
import { NetworkLog } from '../models/NetworkLog.js';
import { broadcastRealtime } from '../services/realtime.service.js';
import { runNetworkSync } from '../services/syncEngine.service.js';
import { inferDeviceType, lookupVendor, normalizeMac } from '../utils/oui.js';

const router = Router();
router.use(requireAuth);

router.get('/', async (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const status = typeof req.query.status === 'string' ? req.query.status : '';
  const ssid = typeof req.query.ssid === 'string' ? req.query.ssid : '';
  const deviceType = typeof req.query.deviceType === 'string' ? req.query.deviceType : '';
  const band = typeof req.query.band === 'string' ? req.query.band : '';
  const page = Math.max(1, Number(req.query.page || 1));
  const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize || 25)));
  const sortField = typeof req.query.sort === 'string' ? req.query.sort : 'lastSeen';
  const sortOrder = req.query.order === 'asc' ? 1 : -1;

  const filter: Record<string, unknown> = {};
  if (status === 'online' || status === 'offline') filter.status = status;
  if (ssid) filter.ssid = ssid;
  if (deviceType) filter.deviceType = deviceType;
  if (band) filter.band = band;
  if (search) {
    const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ customName: regex }, { hostname: regex }, { ip: regex }, { mac: regex }, { vendor: regex }, { ssid: regex }];
  }

  const allowedSorts = new Set(['lastSeen', 'firstSeen', 'ip', 'customName', 'status', 'ssid', 'vendor']);
  const sortKey = allowedSorts.has(sortField) ? sortField : 'lastSeen';

  const [items, total, ssids, onlineCount, offlineCount] = await Promise.all([
    Device.find(filter)
      .sort({ [sortKey]: sortOrder, ip: 1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean(),
    Device.countDocuments(filter),
    Device.distinct('ssid'),
    Device.countDocuments({ status: 'online' }),
    Device.countDocuments({ status: 'offline' }),
  ]);

  res.json({
    items: items.map((d) => ({ ...d, id: d._id.toString() })),
    total,
    page,
    pageSize,
    summary: { onlineCount, offlineCount, totalCount: onlineCount + offlineCount, ssids },
  });
});

router.get('/:id', async (req, res) => {
  const device = await Device.findById(req.params.id).lean();
  if (!device) {
    res.status(404).json({ message: 'Device not found' });
    return;
  }

  const [recentDns, recentLogs, domainSummary] = await Promise.all([
    DnsQuery.find({ $or: [{ deviceId: device._id }, { deviceIp: device.ip }] })
      .sort({ timestamp: -1 })
      .limit(50)
      .lean(),
    NetworkLog.find({ $or: [{ deviceId: device._id }, { deviceMac: device.mac }] })
      .sort({ timestamp: -1 })
      .limit(25)
      .lean(),
    DnsQuery.aggregate([
      { $match: { $or: [{ deviceId: device._id }, { deviceIp: device.ip }] } },
      {
        $group: {
          _id: '$domain',
          hits: { $sum: 1 },
          blockedHits: { $sum: { $cond: [{ $eq: ['$status', 'blocked'] }, 1, 0] } },
          category: { $first: '$category' },
          lastVisited: { $max: '$timestamp' },
        },
      },
      { $sort: { hits: -1, lastVisited: -1 } },
      { $limit: 20 },
    ]),
  ]);

  res.json({
    device: { ...device, id: device._id.toString() },
    recentDns: recentDns.map((q) => ({ ...q, id: q._id.toString() })),
    recentLogs: recentLogs.map((l) => ({ ...l, id: l._id.toString() })),
    topDomains: domainSummary.map((d) => ({
      domain: String(d._id),
      hits: Number(d.hits),
      blockedHits: Number(d.blockedHits),
      category: String(d.category || 'general'),
      lastVisited: d.lastVisited,
    })),
  });
});

const createDeviceSchema = z.object({
  mac: z.string().regex(/^([0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}$/, 'Enter a valid MAC address'),
  ip: z.string().regex(/^\d{1,3}(\.\d{1,3}){3}$/, 'Enter a valid IPv4 address'),
  customName: z.string().optional().default(''),
  hostname: z.string().optional().default(''),
  ssid: z.string().optional().default('Airtel Fiber LAN'),
  deviceType: z.enum(['phone', 'laptop', 'desktop', 'tablet', 'tv', 'iot', 'router', 'other']).optional(),
  trusted: z.boolean().optional().default(false),
  notes: z.string().optional().default(''),
});

router.post('/', requireRole('admin', 'editor'), async (req, res) => {
  const parsed = createDeviceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ message: parsed.error.issues[0]?.message || 'Invalid device fields' });
    return;
  }

  const mac = normalizeMac(parsed.data.mac);
  const exists = await Device.findOne({ mac });
  if (exists) {
    res.status(409).json({ message: 'A device with this MAC address already exists' });
    return;
  }

  const vendor = lookupVendor(mac);
  const device = await Device.create({
    ...parsed.data,
    mac,
    vendor,
    deviceType: parsed.data.deviceType || inferDeviceType(parsed.data.hostname, vendor, parsed.data.ip),
    source: 'manual',
    status: 'online',
    firstSeen: new Date(),
    lastSeen: new Date(),
  });

  broadcastRealtime('devices.changed', { id: device._id.toString() });
  res.status(201).json({ ...device.toObject(), id: device._id.toString() });
});

const updateDeviceSchema = z.object({
  customName: z.string().max(80).optional(),
  deviceType: z.enum(['phone', 'laptop', 'desktop', 'tablet', 'tv', 'iot', 'router', 'other']).optional(),
  ssid: z.string().max(64).optional(),
  trusted: z.boolean().optional(),
  blocked: z.boolean().optional(),
  blockedDomains: z.array(z.string().min(3).max(253)).optional(),
  notes: z.string().max(500).optional(),
});

function normalizeDomain(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .replace(/^\.+|\.+$/g, '');
}

router.patch('/:id', requireRole('admin', 'editor'), async (req, res) => {
  const parsed = updateDeviceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ message: parsed.error.issues[0]?.message || 'Invalid update' });
    return;
  }

  const updatePayload = { ...parsed.data };
  if (updatePayload.blockedDomains) {
    updatePayload.blockedDomains = [...new Set(updatePayload.blockedDomains.map(normalizeDomain).filter(Boolean))];
  }

  const device = await Device.findByIdAndUpdate(req.params.id, { $set: updatePayload }, { new: true }).lean();
  if (!device) {
    res.status(404).json({ message: 'Device not found' });
    return;
  }

  if (typeof parsed.data.blocked === 'boolean') {
    const name = device.customName || device.hostname || device.ip;
    await NetworkLog.create({
      type: 'security_alert',
      severity: parsed.data.blocked ? 'warning' : 'info',
      message: `${name} was ${parsed.data.blocked ? 'flagged as blocked' : 'unblocked'} by admin`,
      deviceId: device._id,
      deviceName: name,
      deviceIp: device.ip,
      deviceMac: device.mac,
    });
  }

  broadcastRealtime('devices.changed', { id: device._id.toString() });
  res.json({ ...device, id: device._id.toString() });
});

router.post('/:id/blocked-domains', requireRole('admin', 'editor'), async (req, res) => {
  const rawDomain = typeof req.body?.domain === 'string' ? req.body.domain : '';
  const domain = normalizeDomain(rawDomain);
  if (!domain || !domain.includes('.')) {
    res.status(422).json({ message: 'Enter a valid domain name such as youtube.com' });
    return;
  }

  const device = await Device.findByIdAndUpdate(
    req.params.id,
    { $addToSet: { blockedDomains: domain } },
    { new: true }
  ).lean();
  if (!device) {
    res.status(404).json({ message: 'Device not found' });
    return;
  }

  const name = device.customName || device.hostname || device.ip;
  await NetworkLog.create({
    type: 'security_alert',
    severity: 'info',
    message: `Added domain block rule "${domain}" for ${name}`,
    deviceId: device._id,
    deviceName: name,
    deviceIp: device.ip,
    deviceMac: device.mac,
  });

  broadcastRealtime('devices.changed', { id: device._id.toString() });
  res.json({ ...device, id: device._id.toString() });
});

router.delete('/:id/blocked-domains', requireRole('admin', 'editor'), async (req, res) => {
  const rawDomain = typeof req.query.domain === 'string' ? req.query.domain : '';
  const domain = normalizeDomain(rawDomain);
  if (!domain) {
    res.status(422).json({ message: 'Domain query parameter is required' });
    return;
  }

  const device = await Device.findByIdAndUpdate(
    req.params.id,
    { $pull: { blockedDomains: domain } },
    { new: true }
  ).lean();
  if (!device) {
    res.status(404).json({ message: 'Device not found' });
    return;
  }

  broadcastRealtime('devices.changed', { id: device._id.toString() });
  res.json({ ...device, id: device._id.toString() });
});

router.delete('/:id', requireRole('admin'), async (req, res) => {
  const deleted = await Device.findByIdAndDelete(req.params.id);
  if (!deleted) {
    res.status(404).json({ message: 'Device not found' });
    return;
  }
  broadcastRealtime('devices.changed', { id: req.params.id });
  res.status(204).end();
});

router.post('/scan', requireRole('admin', 'editor'), async (_req, res) => {
  const summary = await runNetworkSync({ pingSweep: true, manual: true });
  res.json(summary);
});

export default router;
