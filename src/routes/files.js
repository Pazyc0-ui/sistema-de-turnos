import express from 'express';
import fs from 'fs';
import path from 'path';

const router = express.Router();

// Descargar o abrir PDF por id
router.get('/:fileId', (req, res, next) => {
  try {
    const db = req.db;
    const fid = Number(req.params.fileId);
    const row = db.prepare('SELECT * FROM turno_adjuntos WHERE id = ?').get(fid);
    if (!row) { const err = new Error('Archivo no encontrado'); err.status=404; throw err; }

    // Seguridad mínima: sólo PDFs
    const isPdf = row.filename.toLowerCase().endsWith('.pdf');
    if (!isPdf) { const err = new Error('Archivo no permitido'); err.status=400; throw err; }

    if (!fs.existsSync(row.stored_path)) {
      const err = new Error('Archivo no disponible en disco'); err.status=410; throw err;
    }

    const stat = fs.statSync(row.stored_path);
    const forceDownload = req.query.download === '1' || req.query.download === 'true';

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Length', String(stat.size));
    // Exponer nombre de archivo (CORS ya expone este header en index.js)
    const disposition = forceDownload ? 'attachment' : 'inline';
    // filename* maneja UTF-8 correctamente
    res.setHeader('Content-Disposition', `${disposition}; filename="${encodeURIComponent(row.filename)}"; filename*=UTF-8''${encodeURIComponent(row.filename)}`);
    res.setHeader('Cache-Control', 'private, max-age=0, must-revalidate');

    const stream = fs.createReadStream(row.stored_path);
    stream.on('error', next);
    stream.pipe(res);
  } catch (err) {
    err.status = err.status || 500;
    next(err);
  }
});

// errores
router.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({ ok: false, error: err.message });
});

export default router;
