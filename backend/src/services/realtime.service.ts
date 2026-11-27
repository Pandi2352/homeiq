import crypto from 'node:crypto';
import type { Server as HttpServer } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';

interface TicketEntry {
  userId: string;
  expiresAt: number;
}

const tickets = new Map<string, TicketEntry>();
let wss: WebSocketServer | null = null;

export function issueRealtimeTicket(userId: string): string {
  const now = Date.now();
  for (const [key, entry] of tickets.entries()) {
    if (entry.expiresAt < now) tickets.delete(key);
  }
  const ticket = crypto.randomBytes(24).toString('hex');
  tickets.set(ticket, { userId, expiresAt: now + 60_000 });
  return ticket;
}

export function attachWebSocketServer(server: HttpServer): WebSocketServer {
  wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (socket, req) => {
    const url = new URL(req.url || '/ws', 'http://localhost');
    const ticket = url.searchParams.get('ticket') || '';
    const entry = tickets.get(ticket);

    if (!entry || entry.expiresAt < Date.now()) {
      tickets.delete(ticket);
      socket.close(4001, 'Invalid or expired ticket');
      return;
    }

    tickets.delete(ticket);
    socket.send(JSON.stringify({ type: 'connected', data: { userId: entry.userId } }));
  });

  return wss;
}

export function broadcastRealtime(type: string, data?: unknown): void {
  if (!wss) return;
  const payload = JSON.stringify({ type, data });
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
    }
  }
}
