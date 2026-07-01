import http from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { createSocketServer } from './plugins/socket.js';
import { startWorkers } from './jobs/worker.js';

const app = createApp();
const server = http.createServer(app);
const io = createSocketServer(server);
app.set('io', io);

if (process.env.ORBIT_WORKERS !== 'false') {
  startWorkers();
}

server.listen(env.API_PORT, () => {
  console.log(`Orbit API listening on http://localhost:${env.API_PORT}`);
});
