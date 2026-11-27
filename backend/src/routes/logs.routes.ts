import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { NetworkLog } from '../models/NetworkLog.js';

const router = Router();
router.use(requireAuth);

router.get('/', async (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const type = typeof req.query.type === 'string' ? req.query.type : '';
  const severity = typeof req.query.severity === 'string' ? req.query.severity : '';
  const page = Math.max(1, Number(req.query.page || 1));
  const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize || 30)));

  const filter: Record<string, unknown> = {};
  if (type) filter.type = type;
  if (severity === 'info' || severity === 'warning' || severity === 'critical') filter.severity = severity;
  if (search) {
    const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ message: regex }, { deviceName: regex }, { deviceIp: regex }, { deviceMac: regex }];
  }

  const [items, total, criticalCount, warningCount] = await Promise.all([
    NetworkLog.find(filter)
      .sort({ timestamp: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean(),
    NetworkLog.countDocuments(filter),
    NetworkLog.countDocuments({ severity: 'critical' }),
    NetworkLog.countDocuments({ severity: 'warning' }),
  ]);

  res.json({
    items: items.map((l) => ({ ...l, id: l._id.toString() })),
    total,
    page,
    pageSize,
    summary: { criticalCount, warningCount, totalEvents: total },
  });
});

export default router;
