import fs from 'fs';
import path from 'path';
import mime from 'mime';

const DATA_DIR = process.env.DATA_DIR || './data';

export function ensureTurnoDir(turnoId) {
  const dir = path.join(DATA_DIR, 'uploads', String(turnoId));
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function moveTempToTurno(tempPath, turnoId, originalName) {
  ensureTurnoDir(turnoId);
  const safeBase = path.basename(originalName).replace(/[^\w.\- ]+/g, '_');
  const dest = path.join(DATA_DIR, 'uploads', String(turnoId), safeBase);
  fs.renameSync(tempPath, dest);
  const stat = fs.statSync(dest);
  return {
    stored_path: dest,
    filename: safeBase,
    mime: mime.getType(dest) || 'application/pdf',
    size_bytes: stat.size
  };
}
