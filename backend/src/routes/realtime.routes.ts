import { Router } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { issueRealtimeTicket } from '../services/realtime.service.js';

const router = Router();
router.use(requireAuth);

router.post('/ticket', (req: AuthenticatedRequest, res) => {
  const ticket = issueRealtimeTicket(req.auth?.sub || 'anonymous');
  res.json({ ticket });
});

export default router;
