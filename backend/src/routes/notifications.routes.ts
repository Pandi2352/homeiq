import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { Notification } from '../models/Notification.js';

const router = Router();
router.use(requireAuth);

router.get('/', async (req, res) => {
  const cursor = typeof req.query.cursor === 'string' && req.query.cursor ? req.query.cursor : null;
  const limit = 20;

  const filter = cursor ? { _id: { $lt: cursor } } : {};
  const [rows, total] = await Promise.all([
    Notification.find(filter).sort({ _id: -1 }).limit(limit + 1).lean(),
    Notification.countDocuments(),
  ]);

  const hasMore = rows.length > limit;
  const items = (hasMore ? rows.slice(0, limit) : rows).map((n) => ({
    id: n._id.toString(),
    title: n.title,
    description: n.description,
    createdAt: n.createdAt.toISOString(),
    read: n.read,
    link: n.link || undefined,
  }));

  res.json({
    items,
    nextCursor: hasMore ? items[items.length - 1]?.id ?? null : null,
    total,
  });
});

router.get('/unread-count', async (_req, res) => {
  const count = await Notification.countDocuments({ read: false });
  res.json({ count });
});

router.post('/:id/read', async (req, res) => {
  await Notification.findByIdAndUpdate(req.params.id, { $set: { read: true } });
  res.status(204).end();
});

router.post('/read-all', async (_req, res) => {
  await Notification.updateMany({ read: false }, { $set: { read: true } });
  res.status(204).end();
});

export default router;
