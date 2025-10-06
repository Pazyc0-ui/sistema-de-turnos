import fs from 'fs';
import path from 'path';
import Database from 'better-sqlite3';

const DATA_DIR = path.resolve('./data');
const CANDIDATES = [path.join(DATA_DIR, 'turnos.sqlite'), path.join(DATA_DIR, 'turnos.db')];

function pickDbFile() {
  for (const f of CANDIDATES) {
    if (fs.existsSync(f)) return f;
  }
  // si no existe ninguno, usa el que la app normalmente crea
  return path.join(DATA_DIR, 'turnos.sqlite');
}

const DB_FILE = pickDbFile();
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

console.log(`Usando base de datos: ${DB_FILE}`);

const db = new Database(DB_FILE);

function tableExists(name) {
  const row = db.prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name = ?`).get(name);
  return !!row;
}

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = OFF');

console.log('Limpiando datos (turnos, adjuntos, eventos) y dejando sólo usuarios ADMIN…');

db.transaction(() => {
  if (tableExists('turno_adjuntos')) db.exec(`DELETE FROM turno_adjuntos;`);
  if (tableExists('turno_events'))   db.exec(`DELETE FROM turno_events;`);
  if (tableExists('turnos'))         db.exec(`DELETE FROM turnos;`);
  if (tableExists('users'))          db.exec(`DELETE FROM users WHERE role != 'ADMIN';`);

  // reiniciar consecutivo si existe la secuencia
  if (tableExists('seq_consecutivo')) db.exec(`UPDATE seq_consecutivo SET next_val = 1 WHERE id = 1;`);
})();

db.exec('VACUUM;');
db.close();

// Limpieza de archivos subidos (mantener estructura de carpetas)
const uploadsDir = path.join(DATA_DIR, 'uploads');
if (fs.existsSync(uploadsDir)) {
  let removed = 0;
  for (const dir of fs.readdirSync(uploadsDir)) {
    const full = path.join(uploadsDir, dir);
    try {
      // borra todo dentro de cada carpeta de turno
      if (fs.lstatSync(full).isDirectory()) {
        for (const f of fs.readdirSync(full)) {
          fs.unlinkSync(path.join(full, f));
          removed++;
        }
      }
    } catch {}
  }
  console.log(`Archivos en uploads eliminados: ${removed}`);
}

console.log('Reset completado. Solo permanecen usuarios con rol ADMIN.');
