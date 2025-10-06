import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import http from 'http';
import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import { Server } from 'socket.io';
import authRouter from './routes/auth.js';
import { getDb } from './db.js';
import { runMigrations } from './migrations.js';
import turnosRouter from './routes/turnos.js';
import filesRouter from './routes/files.js';
import reportRouter from './routes/report.js';

const PORT = process.env.PORT || 3000;
const HOST = '0.0.0.0'; // salida a la red
const DATA_DIR = process.env.DATA_DIR || './data';

for (const dir of [DATA_DIR, path.join(DATA_DIR, 'tmp'), path.join(DATA_DIR, 'uploads')]) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } }); // en LAN, luego se puede restringir

app.set('io', io);

app.use(cors({
  origin: true,
  credentials: false,
  exposedHeaders: ['Content-Disposition'] // <-- importante para descargas con nombre
}));
app.use(express.json());
app.use(morgan('dev'));
app.use('/api/auth', (req,res,next)=>{ req.db = db; next(); }, authRouter);
app.use('/api/report', (req,res,next)=>{ req.db = db; next(); }, reportRouter);

// DB init
const db = getDb(path.join(DATA_DIR, 'turnos.sqlite'));
runMigrations(db);

// Rooms por rol (simple)
io.on('connection', socket => {
  const role = (socket.handshake.query?.role || 'public').toString();
  const room = role === 'almacen' ? 'almacen' : role === 'mostrador' ? 'mostrador' : 'public';
  socket.join(room);
});

// Rutas API
app.use('/api/turnos', (req, res, next) => { req.db = db; next(); }, turnosRouter);
app.use('/api/files',  (req, res, next) => { req.db = db; next(); }, filesRouter);

// Ping
app.get('/api/health', (_req, res) => res.json({ ok: true }));

server.listen(PORT, () => {
  console.log(`Servidor listo en http://localhost:${PORT}`);
});

