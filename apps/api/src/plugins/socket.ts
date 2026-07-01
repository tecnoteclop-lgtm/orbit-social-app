import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { env } from '../config/env.js';

export function createSocketServer(server: HttpServer) {
  const io = new Server(server, {
    cors: { origin: env.WEB_ORIGIN, credentials: true },
  });

  io.on('connection', socket => {
    socket.on('user:join', (userId: string) => socket.join(`user:${userId}`));
    socket.on('feed:join', () => socket.join('feed:global'));
  });

  return io;
}
