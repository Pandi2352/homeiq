import { env } from '../config/env.js';
import { Device, type DeviceDocument } from '../models/Device.js';
import { NetworkLog } from '../models/NetworkLog.js';
import { Notification } from '../models/Notification.js';
import { RouterConfig, type RouterConfigDocument } from '../models/RouterConfig.js';
import { decryptSecret, encryptSecret } from '../utils/crypto.js';
import { inferDeviceType, lookupVendor, normalizeMac } from '../utils/oui.js';
import { syncAdGuardQueryLog } from './adguardSync.service.js';
import { discoverLanDevices } from './lanScanner.service.js';
import { broadcastRealtime } from './realtime.service.js';
import { syncZteF670S, type RouterSyncResult } from './zteRouter.service.js';

export interface SyncSummary {
  discoveredCount: number;
  onlineCount: number;
  offlineCount: number;
  routerResult: RouterSyncResult;
  syncedAt: string;
}

let pollTimer: ReturnType<typeof setInterval> | null = null;
let syncInProgress = false;

export async function getOrCreateRouterConfig(): Promise<RouterConfigDocument> {
  let config = await RouterConfig.findOne({ key: 'primary' });
  if (!config) {
    config = await RouterConfig.create({
      key: 'primary',
      routerUrl: env.routerUrl,
      routerModel: env.routerModel,
      username: env.routerUsername,
      passwordEncrypted: env.routerPassword ? encryptSecret(env.routerPassword) : '',
      subnetCidr: env.subnetCidr,
      pollIntervalSeconds: env.pollIntervalSeconds,
      autoScanEnabled: true,
    });
  }
  return config;
}

export async function runNetworkSync(options: { pingSweep?: boolean; manual?: boolean } = {}): Promise<SyncSummary> {
  if (syncInProgress) {
    const allDevices = await Device.find().lean();
    return {
      discoveredCount: allDevices.length,
      onlineCount: allDevices.filter((d) => d.status === 'online').length,
      offlineCount: allDevices.filter((d) => d.status === 'offline').length,
      routerResult: {
        reachable: true,
        authenticated: false,
        model: env.routerModel,
        wanIp: '',
        uptime: '',
        firmwareVersion: '',
        devices: [],
        error: 'Sync already in progress',
      },
      syncedAt: new Date().toISOString(),
    };
  }

  syncInProgress = true;
  try {
    const config = await getOrCreateRouterConfig();
    const routerPassword = config.passwordEncrypted ? decryptSecret(config.passwordEncrypted) : env.routerPassword;

    const [routerResult, arpDevices] = await Promise.all([
      syncZteF670S({
        routerUrl: config.routerUrl,
        username: config.username,
        password: routerPassword,
      }),
      discoverLanDevices(config.subnetCidr, options.pingSweep ?? false),
    ]);
    if (config.adguardUrl) {
      await syncAdGuardQueryLog(config.adguardUrl);
    }

    const seenMap = new Map<
      string,
      {
        mac: string;
        ip: string;
        hostname: string;
        ssid: string;
        band: '2.4GHz' | '5GHz' | 'Ethernet' | 'Unknown';
        connectionType: 'wifi' | 'ethernet' | 'unknown';
        signalDbm: number | null;
        rxBytes: number;
        txBytes: number;
        source: 'router' | 'arp';
      }
    >();

    for (const arp of arpDevices) {
      const mac = normalizeMac(arp.mac);
      seenMap.set(mac, {
        mac,
        ip: arp.ip,
        hostname: arp.hostname,
        ssid: arp.ip.endsWith('.1') ? 'Airtel Gateway' : 'Airtel Fiber LAN',
        band: arp.ip.endsWith('.1') ? 'Ethernet' : 'Unknown',
        connectionType: arp.ip.endsWith('.1') ? 'ethernet' : 'unknown',
        signalDbm: null,
        rxBytes: 0,
        txBytes: 0,
        source: 'arp',
      });
    }

    for (const rDev of routerResult.devices) {
      const mac = normalizeMac(rDev.mac);
      const prev = seenMap.get(mac);
      seenMap.set(mac, {
        mac,
        ip: rDev.ip || prev?.ip || '0.0.0.0',
        hostname: rDev.hostname || prev?.hostname || '',
        ssid: rDev.ssid || prev?.ssid || 'Airtel Fiber LAN',
        band: rDev.band !== 'Unknown' ? rDev.band : prev?.band || 'Unknown',
        connectionType: rDev.connectionType !== 'unknown' ? rDev.connectionType : prev?.connectionType || 'unknown',
        signalDbm: rDev.signalDbm ?? prev?.signalDbm ?? null,
        rxBytes: rDev.rxBytes || prev?.rxBytes || 0,
        txBytes: rDev.txBytes || prev?.txBytes || 0,
        source: 'router',
      });
    }

    const now = new Date();
    const existingDevices = await Device.find();
    const existingByMac = new Map<string, DeviceDocument>(existingDevices.map((d) => [d.mac, d]));

    let hasChanges = false;

    for (const entry of seenMap.values()) {
      const vendor = lookupVendor(entry.mac);
      const existing = existingByMac.get(entry.mac);

      if (!existing) {
        const deviceType = inferDeviceType(entry.hostname, vendor, entry.ip);
        const displayName = entry.hostname || (entry.ip.endsWith('.1') ? 'Airtel Fiber Router' : `Device ${entry.ip}`);
        const created = await Device.create({
          mac: entry.mac,
          ip: entry.ip,
          hostname: entry.hostname,
          customName: entry.ip.endsWith('.1') ? 'Airtel Fiber ZTE F670S' : '',
          vendor,
          deviceType,
          ssid: entry.ssid,
          band: entry.band,
          connectionType: entry.connectionType,
          status: 'online',
          trusted: entry.ip.endsWith('.1'),
          firstSeen: now,
          lastSeen: now,
          signalDbm: entry.signalDbm,
          rxBytes: entry.rxBytes,
          txBytes: entry.txBytes,
          source: entry.source,
        });

        await NetworkLog.create({
          type: 'device_joined',
          severity: 'warning',
          message: `New device discovered: ${displayName} (${entry.ip})`,
          deviceId: created._id,
          deviceName: displayName,
          deviceIp: entry.ip,
          deviceMac: entry.mac,
          meta: { vendor, source: entry.source },
          timestamp: now,
        });

        await Notification.create({
          title: `New device joined: ${displayName}`,
          description: `IP ${entry.ip} · MAC ${entry.mac} · ${vendor}`,
          link: `/devices/${created._id.toString()}`,
          severity: 'warning',
        });
        hasChanges = true;
      } else {
        const wasOffline = existing.status === 'offline';
        const ipChanged = entry.ip && entry.ip !== '0.0.0.0' && existing.ip !== entry.ip;
        const displayName = existing.customName || existing.hostname || existing.ip;

        if (ipChanged) {
          await NetworkLog.create({
            type: 'ip_changed',
            severity: 'info',
            message: `${displayName} IP changed from ${existing.ip} to ${entry.ip}`,
            deviceId: existing._id,
            deviceName: displayName,
            deviceIp: entry.ip,
            deviceMac: existing.mac,
            meta: { oldIp: existing.ip, newIp: entry.ip },
            timestamp: now,
          });
          existing.ip = entry.ip;
        }

        if (wasOffline) {
          await NetworkLog.create({
            type: 'device_online',
            severity: 'info',
            message: `${displayName} is back online (${existing.ip})`,
            deviceId: existing._id,
            deviceName: displayName,
            deviceIp: existing.ip,
            deviceMac: existing.mac,
            timestamp: now,
          });
        }

        if (entry.hostname && !existing.hostname) existing.hostname = entry.hostname;
        if (existing.vendor === 'Unknown Vendor' && vendor !== 'Unknown Vendor') existing.vendor = vendor;
        if (entry.band !== 'Unknown') existing.band = entry.band;
        if (entry.connectionType !== 'unknown') existing.connectionType = entry.connectionType;
        if (entry.ssid && entry.ssid !== 'Airtel Fiber LAN') existing.ssid = entry.ssid;
        if (entry.signalDbm !== null) existing.signalDbm = entry.signalDbm;
        if (entry.rxBytes > 0) existing.rxBytes = entry.rxBytes;
        if (entry.txBytes > 0) existing.txBytes = entry.txBytes;
        existing.status = 'online';
        existing.lastSeen = now;
        existing.source = entry.source;
        await existing.save();
        if (wasOffline || ipChanged) hasChanges = true;
      }
    }

    // Mark devices not seen for > 3 minutes as offline (skip manually added sample devices only if they were seen >3m ago)
    const offlineCutoff = new Date(now.getTime() - 3 * 60 * 1000);
    for (const dev of existingDevices) {
      if (!seenMap.has(dev.mac) && dev.status === 'online' && dev.lastSeen < offlineCutoff) {
        dev.status = 'offline';
        await dev.save();
        const displayName = dev.customName || dev.hostname || dev.ip;
        await NetworkLog.create({
          type: 'device_offline',
          severity: 'info',
          message: `${displayName} went offline`,
          deviceId: dev._id,
          deviceName: displayName,
          deviceIp: dev.ip,
          deviceMac: dev.mac,
          timestamp: now,
        });
        hasChanges = true;
      }
    }

    config.lastSyncAt = now;
    config.lastSyncStatus = routerResult.error && !routerResult.authenticated && seenMap.size === 0 ? 'error' : 'ok';
    config.lastSyncError = routerResult.error || '';
    if (routerResult.model) config.routerModel = routerResult.model;
    if (routerResult.wanIp) config.wanIp = routerResult.wanIp;
    if (routerResult.uptime) config.routerUptime = routerResult.uptime;
    if (routerResult.firmwareVersion) config.firmwareVersion = routerResult.firmwareVersion;
    await config.save();

    if (options.manual) {
      await NetworkLog.create({
        type: 'router_sync',
        severity: 'info',
        message: `Manual network scan completed (${seenMap.size} active devices detected)`,
        meta: { routerAuthenticated: routerResult.authenticated, arpCount: arpDevices.length },
        timestamp: now,
      });
      hasChanges = true;
    }

    if (hasChanges || options.manual) {
      broadcastRealtime('devices.changed', { syncedAt: now.toISOString() });
      broadcastRealtime('dashboard.changed', { syncedAt: now.toISOString() });
      broadcastRealtime('logs.changed', { syncedAt: now.toISOString() });
      broadcastRealtime('notification', { syncedAt: now.toISOString() });
    }

    const finalDevices = await Device.find().lean();
    return {
      discoveredCount: seenMap.size,
      onlineCount: finalDevices.filter((d) => d.status === 'online').length,
      offlineCount: finalDevices.filter((d) => d.status === 'offline').length,
      routerResult,
      syncedAt: now.toISOString(),
    };
  } finally {
    syncInProgress = false;
  }
}

export async function startSyncScheduler(): Promise<void> {
  if (pollTimer) clearInterval(pollTimer);
  const config = await getOrCreateRouterConfig();
  if (!config.autoScanEnabled) return;

  const intervalMs = Math.max(15, config.pollIntervalSeconds) * 1000;
  // Initial background discovery shortly after boot
  setTimeout(() => {
    void runNetworkSync({ pingSweep: false }).catch(() => undefined);
  }, 1500);

  pollTimer = setInterval(() => {
    void runNetworkSync({ pingSweep: false }).catch(() => undefined);
  }, intervalMs);
}
