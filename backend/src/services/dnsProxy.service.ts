import dgram from 'node:dgram';
import { env } from '../config/env.js';
import { Device } from '../models/Device.js';
import { DnsQuery } from '../models/DnsQuery.js';
import { NetworkLog } from '../models/NetworkLog.js';
import { Notification } from '../models/Notification.js';
import { broadcastRealtime } from './realtime.service.js';

const BLOCKED_HINTS = ['doubleclick', 'ads.', 'adservice', 'telemetry', 'tracking', 'analytics', 'pixel.', 'malware', 'phishing'];

const QTYPE_NAMES: Record<number, string> = {
  1: 'A',
  2: 'NS',
  5: 'CNAME',
  12: 'PTR',
  15: 'MX',
  16: 'TXT',
  28: 'AAAA',
  33: 'SRV',
  65: 'HTTPS',
};

function classifyDomain(domain: string): { status: 'allowed' | 'blocked'; category: string } {
  const d = domain.toLowerCase();
  if (BLOCKED_HINTS.some((hint) => d.includes(hint))) {
    return { status: 'blocked', category: 'ads & telemetry' };
  }
  if (d.includes('youtube') || d.includes('netflix') || d.includes('hotstar') || d.includes('spotify') || d.includes('primevideo')) {
    return { status: 'allowed', category: 'streaming' };
  }
  if (d.includes('github') || d.includes('npmjs') || d.includes('stackoverflow') || d.includes('google') || d.includes('microsoft')) {
    return { status: 'allowed', category: 'productivity' };
  }
  if (d.includes('whatsapp') || d.includes('instagram') || d.includes('facebook') || d.includes('x.com') || d.includes('twitter')) {
    return { status: 'allowed', category: 'social' };
  }
  return { status: 'allowed', category: 'general' };
}

function parseDnsQuestion(packet: Buffer): { domain: string; qtype: string } | null {
  if (packet.length < 17) return null;
  const qdCount = packet.readUInt16BE(4);
  if (qdCount < 1) return null;

  let offset = 12;
  const labels: string[] = [];
  let jumped = false;
  let guard = 0;

  while (offset < packet.length && guard++ < 64) {
    const len = packet[offset];
    if (len === 0) {
      offset += 1;
      break;
    }
    if ((len & 0xc0) === 0xc0) {
      if (offset + 1 >= packet.length) return null;
      offset = ((len & 0x3f) << 8) | packet[offset + 1];
      jumped = true;
      continue;
    }
    offset += 1;
    if (offset + len > packet.length) return null;
    labels.push(packet.subarray(offset, offset + len).toString('utf8'));
    offset += len;
    if (jumped) break;
  }

  if (labels.length === 0 || offset + 2 > packet.length) return null;
  const qtypeNum = packet.readUInt16BE(offset);
  return {
    domain: labels.join('.').toLowerCase(),
    qtype: QTYPE_NAMES[qtypeNum] || `TYPE${qtypeNum}`,
  };
}

function matchesDeviceBlocklist(domain: string, blockedDomains: string[] = []): boolean {
  const clean = domain.toLowerCase();
  return blockedDomains.some((rule) => {
    const r = rule.toLowerCase();
    return clean === r || clean.endsWith(`.${r}`);
  });
}

function buildNxDomainReply(queryPacket: Buffer): Buffer {
  const reply = Buffer.from(queryPacket);
  if (reply.length >= 4) {
    // Set QR=1 (response), preserve RD, set RA=1 and RCODE=3 (NXDOMAIN)
    const flags = reply.readUInt16BE(2);
    const nextFlags = (flags & 0x0100) | 0x8083;
    reply.writeUInt16BE(nextFlags, 2);
    if (reply.length >= 12) {
      reply.writeUInt16BE(0, 6); // ANCOUNT = 0
      reply.writeUInt16BE(0, 8); // NSCOUNT = 0
      reply.writeUInt16BE(0, 10); // ARCOUNT = 0
    }
  }
  return reply;
}

let proxySocket: dgram.Socket | null = null;

async function recordDnsLookup(
  clientIp: string,
  domain: string,
  qtype: string,
  responseTimeMs: number,
  device?: { _id: unknown; customName?: string; hostname?: string; ip: string; mac: string; blockedDomains?: string[] } | null
): Promise<boolean> {
  if (!domain || domain.endsWith('.local') || domain.endsWith('.arpa') || domain === 'localhost') return false;

  const cleanIp = clientIp.replace(/^::ffff:/, '');
  const resolvedDevice = device ?? (await Device.findOne({ ip: cleanIp }).lean());
  const deviceRuleHit = matchesDeviceBlocklist(domain, resolvedDevice?.blockedDomains);
  const classified = classifyDomain(domain);
  const status = deviceRuleHit ? 'blocked' : classified.status;
  const category = deviceRuleHit ? 'device rule' : classified.category;
  const deviceName = resolvedDevice ? resolvedDevice.customName || resolvedDevice.hostname || resolvedDevice.ip : cleanIp;

  await DnsQuery.create({
    domain,
    queryType: qtype,
    deviceId: resolvedDevice?._id || null,
    deviceIp: cleanIp,
    deviceMac: resolvedDevice?.mac || '',
    deviceName,
    status,
    category,
    responseTimeMs,
    source: 'router',
    timestamp: new Date(),
  });

  if (status === 'blocked') {
    await NetworkLog.create({
      type: 'dns_blocked',
      severity: 'warning',
      message: `Blocked domain ${domain} requested by ${deviceName}`,
      deviceId: resolvedDevice?._id || null,
      deviceName,
      deviceIp: cleanIp,
      deviceMac: resolvedDevice?.mac || '',
    });
    await Notification.create({
      title: `Blocked DNS: ${domain}`,
      description: `${deviceName} (${cleanIp})`,
      link: `/dns-history?status=blocked`,
      severity: 'warning',
    });
  }

  broadcastRealtime('dns.changed', { domain, clientIp: cleanIp });
  broadcastRealtime('dashboard.changed', { source: 'dns-proxy' });
  return deviceRuleHit;
}

export function startBuiltInDnsProxy(): void {
  if (!env.dnsProxyEnabled) return;
  if (proxySocket) return;

  const socket = dgram.createSocket('udp4');
  proxySocket = socket;

  socket.on('error', (err) => {
    console.warn(`[HomeNet IQ DNS Proxy] Unable to bind UDP ${env.dnsProxyHost}:${env.dnsProxyPort}: ${err.message}`);
    socket.close();
    proxySocket = null;
  });

  socket.on('message', (msg, rinfo) => {
    const question = parseDnsQuestion(msg);
    const startedAt = Date.now();
    const cleanIp = rinfo.address.replace(/^::ffff:/, '');

    void (async () => {
      if (question) {
        const device = await Device.findOne({ ip: cleanIp }).lean();
        if (matchesDeviceBlocklist(question.domain, device?.blockedDomains)) {
          socket.send(buildNxDomainReply(msg), rinfo.port, rinfo.address);
          await recordDnsLookup(rinfo.address, question.domain, question.qtype, Date.now() - startedAt, device);
          return;
        }
      }

      const upstream = dgram.createSocket('udp4');
      const timeout = setTimeout(() => upstream.close(), 3500);

      upstream.on('message', (reply) => {
        clearTimeout(timeout);
        socket.send(reply, rinfo.port, rinfo.address);
        upstream.close();
        if (question) {
          void recordDnsLookup(rinfo.address, question.domain, question.qtype, Date.now() - startedAt).catch(() => undefined);
        }
      });

      upstream.on('error', () => {
        clearTimeout(timeout);
        upstream.close();
      });

      upstream.send(msg, 53, env.upstreamDns);
    })().catch(() => undefined);
  });

  socket.bind(env.dnsProxyPort, env.dnsProxyHost, () => {
    console.log(`[HomeNet IQ DNS Proxy] Listening on UDP ${env.dnsProxyHost}:${env.dnsProxyPort} -> upstream ${env.upstreamDns}`);
  });
}
