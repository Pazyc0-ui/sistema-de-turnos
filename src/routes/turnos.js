import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { assertArea, assertPrioridad, assertEstado } from '../utils/validate.js';
import { moveTempToTurno } from '../services/storage.js';
import { nextConsecutivo, pickNextSuggestion, registerServed } from '../services/queue.js';
import { requireAuth } from '../mw/auth.js';

const router = express.Router();

const MAX_FILES = Number(process.env.MAX_FILES_PER_TURNO || 5);
const MAX_SIZE_MB = Number(process.env.MAX_FILE_SIZE_MB || 10);
const DATA_DIR = process.env.DATA_DIR || './data';

const upload = multer({
  dest: path.join(DATA_DIR, 'tmp'),
  limits: { files: MAX_FILES, fileSize: MAX_SIZE_MB * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype !== 'application/pdf' && !file.originalname.toLowerCase().endsWith('.pdf')) {
      return cb(new Error('Sólo se permiten PDFs'));
    }
    cb(null, true);
  }
});

// Crear turno: ahora inicia en EN_COLA (no aparece en pantalla cliente)
router.post('/', upload.array('pdfs', MAX_FILES), (req, res, next) => {
  try {
    const db = req.db;
    const io = req.app.get('io');
    const { area, prioridad, nota, created_by } = req.body;

    assertArea(area);
    const prio = assertPrioridad(prioridad);

    const consecutivo = nextConsecutivo(db);

    const info = db.prepare(`
      INSERT INTO turnos (consecutivo, area, prioridad, nota, estado, created_by)
      VALUES (@consecutivo, @area, @prioridad, @nota, 'EN_COLA', @created_by)
    `).run({ consecutivo, area, prioridad: prio, nota: (nota||'').toString(), created_by: created_by||null });

    const turnoId = info.lastInsertRowid;

    const files = req.files || [];
    const saved = [];
    for (const f of files) {
      const rec = moveTempToTurno(f.path, turnoId, f.originalname);
      db.prepare(`
        INSERT INTO turno_adjuntos (turno_id, filename, mime, size_bytes, stored_path)
        VALUES (@turno_id, @filename, @mime, @size_bytes, @stored_path)
      `).run({ turno_id: turnoId, ...rec });
      saved.push(rec);
    }

    const turno = db.prepare('SELECT * FROM turnos WHERE id = ?').get(turnoId);

    io.to('almacen').emit('turnos:created', turno);
    io.to('mostrador').emit('turnos:created', turno);
    // OJO: no lo emitimos a 'public' si tu pantalla cliente escucha todo; la vista cliente de todos modos filtrará EN_COLA

    res.status(201).json({ ok: true, turno, adjuntos: saved.length });
  } catch (err) {
    for (const f of req.files || []) { try { fs.unlinkSync(f.path); } catch {} }
    err.status = err.status || 500;
    next(err);
  }
});

// Listado; incluye nombre del operador (para lock visual)
router.get('/', (req, res) => {
  const db = req.db;
  const { estado, area, prioridad } = req.query;

  const where = [];
  const params = {};
  if (estado)    { where.push('t.estado = @estado'); params.estado = estado; }
  if (area)      { where.push('t.area = @area'); params.area = area; }
  if (prioridad) { where.push('t.prioridad = @prioridad'); params.prioridad = Number(prioridad); }

  const sql = `
    SELECT t.*,
      (SELECT COUNT(*) FROM turno_adjuntos a WHERE a.turno_id = t.id) AS pdf_count,
      u.name AS handled_by_name
    FROM turnos t
    LEFT JOIN users u ON u.id = t.handled_by_user_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY 
      CASE 
        WHEN t.estado='EN_COLA' THEN 0
        WHEN t.estado='ARMANDO' THEN 1
        WHEN t.estado='ATENDIENDO' THEN 2
        ELSE 3
      END,
      t.prioridad ASC, t.created_at ASC
    LIMIT 500
  `;
  const rows = db.prepare(sql).all(params);
  res.json({ ok: true, data: rows });
});

// Cambiar estado + bloqueo por dueño cuando está ATENDIENDO
router.patch('/:id/estado', requireAuth(['ALMACEN','ADMIN']), express.json(), (req, res, next) => {
  try {
    const db = req.db;
    const io = req.app.get('io');
    const id = Number(req.params.id);
    const { estado } = req.body;
    const version = Number(req.body.version);

    assertEstado(estado);

    const current = db.prepare('SELECT * FROM turnos WHERE id = ?').get(id);
    if (!current) { const err = new Error('Turno no existe'); err.status=404; throw err; }
    if (version !== current.version) { const err = new Error('Conflicto de versión'); err.status=409; throw err; }

    // Bloqueo solo cuando está ATENDIENDO
    if (current.estado === 'ATENDIENDO') {
      const isOwner = current.handled_by_user_id && req.user?.id === current.handled_by_user_id;
      const isAdmin = req.user?.role === 'ADMIN';
      const pedirReabrir = (estado === 'ARMANDO');
      if (!isOwner && !isAdmin && !pedirReabrir) {
        const owner = db.prepare('SELECT name FROM users WHERE id = ?').get(current.handled_by_user_id);
        const msg = `Turno en atención por ${owner?.name || 'otro usuario'}`;
        const err = new Error(msg); err.status = 423; throw err;
      }
    }

    const nowISO = new Date().toISOString();

    const updates = {
      estado,
      started_at: current.started_at,
      closed_at: current.closed_at,
      handled_by: current.handled_by,
      handled_by_user_id: current.handled_by_user_id
    };

    // Transiciones:
    // EN_COLA -> ARMANDO (lo toma un operador)
    if (current.estado === 'EN_COLA' && estado === 'ARMANDO') {
      updates.handled_by = req.user?.name || null;
      updates.handled_by_user_id = req.user?.id || null;
      // (NO ponemos started_at aún; lo pondremos al pasar a ATENDIENDO como antes)
    }

    // ARMANDO -> ATENDIENDO (comienza la preparación real)
    if (current.estado === 'ARMANDO' && estado === 'ATENDIENDO') {
      updates.started_at = nowISO;
      updates.handled_by = req.user?.name || updates.handled_by || null;
      updates.handled_by_user_id = req.user?.id || updates.handled_by_user_id || null;
    }

    // Cierre
    if (estado === 'CERRADO') {
      updates.closed_at = nowISO;
    }

    // Reabrir vuelve a EN_COLA o a ARMANDO? — pediste que EN_COLA sea la cola previa a tomarlo
    // Dejamos "reabrir" a EN_COLA para devolverlo a la cola
    if (estado === 'EN_COLA') {
      updates.started_at = null;
      updates.closed_at = null;
      updates.handled_by = null;
      updates.handled_by_user_id = null;
    }

    const stmt = db.prepare(`
      UPDATE turnos
      SET
        estado = @estado,
        started_at = @started_at,
        closed_at = @closed_at,
        handled_by = @handled_by,
        handled_by_user_id = @handled_by_user_id,
        version = version + 1
      WHERE id = @id AND version = @expectedVersion
    `);
    const info = stmt.run({ id, expectedVersion: current.version, ...updates });
    if (info.changes === 0) { const err = new Error('Conflicto de versión'); err.status=409; throw err; }

    const updated = db.prepare('SELECT * FROM turnos WHERE id = ?').get(id);

    // eventos
    const log = db.prepare('INSERT INTO turno_events (turno_id, user_id, event) VALUES (?,?,?)');
    if (current.estado === 'EN_COLA' && updated.estado === 'ARMANDO') log.run(updated.id, req.user?.id || null, 'TOMADO');
    if (updated.estado === 'ATENDIENDO') log.run(updated.id, req.user?.id || null, 'ATENDIENDO');
    if (updated.estado === 'CERRADO')    log.run(updated.id, req.user?.id || null, 'CERRADO');
    if (updated.estado === 'EN_COLA' && current.estado !== 'EN_COLA') log.run(updated.id, req.user?.id || null, 'REABIERTO');

    if (updated.estado === 'ATENDIENDO') registerServed(db, updated);

    // sockets
    io.to('public').emit('turnos:updated', updated);
    io.to('almacen').emit('turnos:updated', updated);
    io.to('mostrador').emit('turnos:updated', updated);

    res.json({ ok: true, turno: updated });
  } catch (err) {
    err.status = err.status || 500;
    next(err);
  }
});

// Sugerencia (ahora sugiere desde EN_COLA preferentemente)
router.get('/siguiente', (req, res) => {
  const db = req.db;
  // Si tu pickNextSuggestion ya usaba ARMANDO, ajusta a EN_COLA dentro de ese servicio.
  const cand = pickNextSuggestion(db); 
  res.json({ ok: true, siguiente: cand });
});

// Adjuntos
router.get('/:id/adjuntos', (req, res) => {
  const db = req.db;
  const id = Number(req.params.id);
  const rows = db.prepare(`
    SELECT id, filename, size_bytes, uploaded_at FROM turno_adjuntos WHERE turno_id = ?
  `).all(id);
  res.json({ ok: true, files: rows });
});

// errores
router.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({ ok: false, error: err.message });
});

export default router;
