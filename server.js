import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { RoomManager } from './server/rooms.js';

const root = fileURLToPath(new URL('.', import.meta.url));
const types = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8', '.webp':'image/webp', '.svg':'image/svg+xml' };
const server = createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (path === '/health') { res.writeHead(200, {'Content-Type':'text/plain'}).end('ok'); return; }
    const name = path === '/' ? '/index.html' : path;
    if (req.method !== 'GET' && req.method !== 'HEAD' ||
        !/^\/(index\.html|style\.css|src\/[\w.-]+\.js|assets\/[\w.-]+\.(webp|svg))$/.test(name)) {
      res.writeHead(404).end('Not found'); return;
    }
    const file = resolve(root, '.' + name);
    if (!file.startsWith(resolve(root) + sep)) { res.writeHead(403).end(); return; }
    const data = await readFile(file);
    res.writeHead(200, {'Content-Type':types[extname(file)] || 'application/octet-stream',
      'X-Content-Type-Options':'nosniff'}).end(req.method === 'HEAD' ? undefined : data);
  } catch { res.writeHead(404).end('Not found'); }
});
const io = new Server(server, { maxHttpBufferSize: 4096, serveClient: true });
const rooms = new RoomManager(io);
io.on('connection', socket => rooms.attach(socket));
server.listen(Number(process.env.PORT || 3000), '0.0.0.0', () => {
  console.log('Crease Clash listening on ' + (process.env.PORT || 3000));
});
function shutdown() { rooms.close(); io.close(() => process.exit(0)); }
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
