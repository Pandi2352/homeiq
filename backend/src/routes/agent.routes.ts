import { Router } from 'express';
import { z } from 'zod';
import { requireAgentKey } from '../middleware/auth.js';
import { Device } from '../models/Device.js';
import { DnsQuery } from '../models/DnsQuery.js';
import { NetworkLog } from '../models/NetworkLog.js';
import { Notification } from '../models/Notification.js';
import { broadcastRealtime } from '../services/realtime.service.js';
import { inferDeviceType, lookupVendor, normalizeMac } from '../utils/oui.js';

const router = Router();
router.use(requireAgentKey);

const BLOCKED_HINTS = ['doubleclick', 'ads.', 'adservice', 'telemetry', 'tracking', 'analytics', 'pixel.', 'malware', 'phishing'];

function classifyDomain(domain: string): { status: 'allowed' | 'blocked'; category: string } {
  const d = domain.toLowerCase();
  if (BLOCKED_HINTS.some((hint) => d.includes(hint))) {
    return { status: 'blocked', category: 'ads & telemetry' };
  }
  if (d.includes('youtube') || d.includes('netflix') || d.includes('hotstar') || d.includes('spotify')) {
    return { status: 'allowed', category: 'streaming' };
  }
  if (d.includes('github') || d.includes('npmjs') || d.includes('stackoverflow') || d.includes('google')) {
    return { status: 'allowed', category: 'productivity' };
  }
  if (d.includes('whatsapp') || d.includes('instagram') || d.includes('facebook') || d.includes('x.com')) {
    return { status: 'allowed', category: 'social' };
  }
  return { status: 'allowed', category: 'general' };
}

const heartbeatSchema = z.object({
  agentHost: z.string().optional().default('windows-agent'),
  devices: z.array(
    z.object({
      ip: z.string(),
      mac: z.string(),
      hostname: z.string().optional().default(''),
      latencyMs: z.number().nullable().optional(),
    })
  ),
});

router.post('/heartbeat', async (req, res) => {
  const parsed = heartbeatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ message: 'Invalid agent heartbeat payload' });
    return;
  }

  const now = new Date();
  let upserted = 0;

  for (const item of parsed.data.devices) {
    const mac = normalizeMac(item.mac);
    const vendor = lookupVendor(mac);
    const existing = await Device.findOne({ mac });

    if (!existing) {
      const created = await Device.create({
        mac,
        ip: item.ip,
        hostname: item.hostname,
        vendor,
        deviceType: inferDeviceType(item.hostname, vendor, item.ip),
        ssid: 'Airtel Fiber LAN',
        status: 'online',
        firstSeen: now,
        lastSeen: now,
        latencyMs: item.latencyMs ?? null,
        source: 'agent',
      });
      await NetworkLog.create({
        type: 'device_joined',
        severity: 'warning',
        message: `Agent discovered new device: ${item.hostname || item.ip} (${mac})`,
        deviceId: created._id,
        deviceName: item.hostname || item.ip,
        deviceIp: item.ip,
        deviceMac: mac,
      });
    } else {
      existing.ip = item.ip;
      if (item.hostname && !existing.hostname) existing.hostname = item.hostname;
      if (item.latencyMs !== undefined) existing.latencyMs = item.latencyMs;
      existing.status = 'online';
      existing.lastSeen = now;
      existing.source = 'agent';
      await existing.save();
    }
    upserted += 1;
  }

  broadcastRealtime('devices.changed', { source: 'agent', count: upserted });
  broadcastRealtime('dashboard.changed', { source: 'agent' });
  res.json({ ok: true, upserted });
});

const dnsBatchSchema = z.object({
  events: z.array(
    z.object({
      domain: z.string().min(2),
      queryType: z.string().optional().default('A'),
      deviceIp: z.string().optional().default(''),
      deviceMac: z.string().optional().default(''),
      status: z.enum(['allowed', 'blocked']).optional(),
      category: z.string().optional(),
      responseTimeMs: z.number().nullable().optional(),
      timestamp: z.string().optional(),
    })
  ),
});

router.post('/dns', async (req, res) => {
  const parsed = dnsBatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ message: 'Invalid DNS batch payload' });
    return;
  }

  let inserted = 0;
  for (const ev of parsed.data.events) {
    const cleanDomain = ev.domain.replace(/\.$/, '').toLowerCase();
    const classified = classifyDomain(cleanDomain);

    const device = ev.deviceMac
      ? await Device.findOne({ mac: normalizeMac(ev.deviceMac) }).lean()
      : ev.deviceIp
        ? await Device.findOne({ ip: ev.deviceIp }).lean()
        : null;

    const deviceRuleHit = Boolean(
      device?.blockedDomains?.some((rule) => cleanDomain === rule || cleanDomain.endsWith(`.${rule}`))
    );
    const status = ev.status ?? (deviceRuleHit ? 'blocked' : classified.status);
    const category = ev.category ?? (deviceRuleHit ? 'device rule' : classified.category);

    const deviceName = device ? device.customName || device.hostname || device.ip : ev.deviceIp || 'Local PC';
    const ts = ev.timestamp ? new Date(ev.timestamp) : new Date();

    await DnsQuery.create({
      domain: cleanDomain,
      queryType: ev.queryType,
      deviceId: device?._id || null,
      deviceIp: ev.deviceIp || device?.ip || '',
      deviceMac: ev.deviceMac ? normalizeMac(ev.deviceMac) : device?.mac || '',
      deviceName,
      status,
      category,
      responseTimeMs: ev.responseTimeMs ?? null,
      source: 'agent',
      timestamp: Number.isNaN(ts.getTime()) ? new Date() : ts,
    });

    if (status === 'blocked') {
      await NetworkLog.create({
        type: 'dns_blocked',
        severity: 'warning',
        message: `Blocked DNS request to ${cleanDomain} from ${deviceName}`,
        deviceId: device?._id || null,
        deviceName,
        deviceIp: ev.deviceIp || device?.ip || '',
        deviceMac: device?.mac || '',
        timestamp: ts,
      });

      await Notification.create({
        title: `Blocked DNS: ${cleanDomain}`,
        description: `Device ${deviceName} (${category})`,
        link: '/dns-history?status=blocked',
        severity: 'warning',
      });
    }
    inserted += 1;
  }

  broadcastRealtime('dns.changed', { count: inserted });
  broadcastRealtime('dashboard.changed', { source: 'dns' });
  broadcastRealtime('notification', { source: 'dns' });
  res.json({ ok: true, inserted });
});

export default router;
