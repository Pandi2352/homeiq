import http from 'node:http';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { env } from './config/env.js';
import agentRoutes from './routes/agent.routes.js';
import authRoutes from './routes/auth.routes.js';
import dashboardRoutes from './routes/dashboard.routes.js';
import devicesRoutes from './routes/devices.routes.js';
import dnsRoutes from './routes/dns.routes.js';
import logsRoutes from './routes/logs.routes.js';
import meRoutes from './routes/me.routes.js';
import notificationsRoutes from './routes/notifications.routes.js';
import realtimeRoutes from './routes/realtime.routes.js';
import routerRoutes from './routes/router.routes.js';
import { ensureInitialSetup } from './scripts/seed.js';
import { startBuiltInDnsProxy } from './services/dnsProxy.service.js';
import { attachWebSocketServer } from './services/realtime.service.js';
import { startSyncScheduler } from './services/syncEngine.service.js';

const app = express();

app.use(helmet());
app.use(
  cors({
    origin: env.corsOrigin,
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'homenet-iq-backend',
    dbState: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/me', meRoutes);
app.use('/api/devices', devicesRoutes);
app.use('/api/dns', dnsRoutes);
app.use('/api/logs', logsRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/router', routerRoutes);
app.use('/api/agent', agentRoutes);
app.use('/api/realtime', realtimeRoutes);

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[HomeNet IQ Error]', err);
  res.status(500).json({ message: 'Internal server error' });
});

async function bootstrap(): Promise<void> {
  await mongoose.connect(env.mongodbUri);
  console.log(`[HomeNet IQ] Connected to MongoDB at ${env.mongodbUri}`);

  await ensureInitialSetup();

  const server = http.createServer(app);
  attachWebSocketServer(server);

  server.listen(env.port, () => {
    console.log(`[HomeNet IQ] Backend listening on http://localhost:${env.port}`);
    void startSyncScheduler();
    startBuiltInDnsProxy();
  });
}

bootstrap().catch((err) => {
  console.error('[HomeNet IQ] Failed to start backend:', err);
  process.exit(1);
});
