import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { decryptSecret, encryptSecret } from '../utils/crypto.js';
import { getOrCreateRouterConfig, runNetworkSync, startSyncScheduler } from '../services/syncEngine.service.js';
import { syncZteF670S } from '../services/zteRouter.service.js';

const router = Router();
router.use(requireAuth);

router.get('/config', async (_req, res) => {
  const cfg = await getOrCreateRouterConfig();
  res.json({
    routerUrl: cfg.routerUrl,
    routerModel: cfg.routerModel,
    username: cfg.username,
    hasPassword: Boolean(cfg.passwordEncrypted || env.routerPassword),
    subnetCidr: cfg.subnetCidr,
    pollIntervalSeconds: cfg.pollIntervalSeconds,
    adguardUrl: cfg.adguardUrl,
    autoScanEnabled: cfg.autoScanEnabled,
    lastSyncAt: cfg.lastSyncAt,
    lastSyncStatus: cfg.lastSyncStatus,
    lastSyncError: cfg.lastSyncError,
    wanIp: cfg.wanIp,
    routerUptime: cfg.routerUptime,
    firmwareVersion: cfg.firmwareVersion,
  });
});

const updateConfigSchema = z.object({
  routerUrl: z.string().url('Enter a valid router URL like http://192.168.1.1').optional(),
  routerModel: z.string().min(1).max(60).optional(),
  username: z.string().min(1).max(60).optional(),
  password: z.string().max(120).optional(),
  subnetCidr: z.string().min(7).max(32).optional(),
  pollIntervalSeconds: z.number().int().min(15).max(3600).optional(),
  adguardUrl: z.string().max(200).optional(),
  autoScanEnabled: z.boolean().optional(),
});

router.patch('/config', requireRole('admin'), async (req, res) => {
  const parsed = updateConfigSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ message: parsed.error.issues[0]?.message || 'Invalid router configuration' });
    return;
  }

  const cfg = await getOrCreateRouterConfig();
  if (parsed.data.routerUrl !== undefined) cfg.routerUrl = parsed.data.routerUrl.replace(/\/+$/, '');
  if (parsed.data.routerModel !== undefined) cfg.routerModel = parsed.data.routerModel;
  if (parsed.data.username !== undefined) cfg.username = parsed.data.username;
  if (parsed.data.password && parsed.data.password.trim().length > 0) {
    cfg.passwordEncrypted = encryptSecret(parsed.data.password);
  }
  if (parsed.data.subnetCidr !== undefined) cfg.subnetCidr = parsed.data.subnetCidr;
  if (parsed.data.pollIntervalSeconds !== undefined) cfg.pollIntervalSeconds = parsed.data.pollIntervalSeconds;
  if (parsed.data.adguardUrl !== undefined) cfg.adguardUrl = parsed.data.adguardUrl;
  if (parsed.data.autoScanEnabled !== undefined) cfg.autoScanEnabled = parsed.data.autoScanEnabled;

  await cfg.save();
  await startSyncScheduler();

  res.json({
    routerUrl: cfg.routerUrl,
    routerModel: cfg.routerModel,
    username: cfg.username,
    hasPassword: Boolean(cfg.passwordEncrypted || env.routerPassword),
    subnetCidr: cfg.subnetCidr,
    pollIntervalSeconds: cfg.pollIntervalSeconds,
    adguardUrl: cfg.adguardUrl,
    autoScanEnabled: cfg.autoScanEnabled,
    lastSyncAt: cfg.lastSyncAt,
    lastSyncStatus: cfg.lastSyncStatus,
    lastSyncError: cfg.lastSyncError,
  });
});

router.post('/test', requireRole('admin'), async (req, res) => {
  const cfg = await getOrCreateRouterConfig();
  const routerUrl = typeof req.body?.routerUrl === 'string' && req.body.routerUrl ? req.body.routerUrl : cfg.routerUrl;
  const username = typeof req.body?.username === 'string' && req.body.username ? req.body.username : cfg.username;
  const password =
    typeof req.body?.password === 'string' && req.body.password.length > 0
      ? req.body.password
      : cfg.passwordEncrypted
        ? decryptSecret(cfg.passwordEncrypted)
        : env.routerPassword;

  const result = await syncZteF670S({ routerUrl, username, password });
  res.json({
    reachable: result.reachable,
    authenticated: result.authenticated,
    model: result.model,
    deviceCount: result.devices.length,
    wanIp: result.wanIp,
    error: result.error,
  });
});

router.post('/sync', requireRole('admin', 'editor'), async (_req, res) => {
  const summary = await runNetworkSync({ pingSweep: true, manual: true });
  res.json(summary);
});

export default router;
