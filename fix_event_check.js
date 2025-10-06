import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

const DB_FILE = fs.existsSync('./data/turnos.sqlite')
  ? './data/turnos.sqlite'
  : (fs.existsSync('./data/turnos.db') ? './data/turnos.db' : './data/turnos.sqlite');

const db = new Database(DB_FILE);

// 1) Detectar definición actual de turno_events
const row = db.prepare(`SELECT sql FROM sqlite_master WHERE type='table' AND name='turno_events'`).get();
const hasTomado = row?.sql?.includes("'TOMADO'");

if (hasTomado) {
  console.log('La tabla turno_events ya acepta TOMADO. No hay nada que hacer.');
  process.exit(0);
}

console.log('Actualizando CHECK de turno_events para incluir TOMADO...');

db.exec('BEGIN');
try {
  // 2) Crear tabla nueva con CHECK actualizado
  db.exec(`
    CREATE TABLE turno_events__new (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      turno_id INTEGER NOT NULL REFERENCES turnos(id) ON DELETE CASCADE,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      event TEXT NOT NULL CHECK(event IN ('CREADO','ATENDIENDO','CERRADO','REABIERTO','TOMADO')),
      at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
  `);

  // 3) Copiar datos (eventos anteriores siguen válidos)
  db.exec(`
    INSERT INTO turno_events__new (id, turno_id, user_id, event, at)
    SELECT id, turno_id, user_id, event, at FROM turno_events;
  `);

  // 4) Reemplazar tabla
  db.exec(`DROP TABLE turno_events;`);
  db.exec(`ALTER TABLE turno_events__new RENAME TO turno_events;`);

  db.exec('COMMIT');
  console.log('Listo: turno_events ahora acepta TOMADO.');
} catch (e) {
  db.exec('ROLLBACK');
  console.error('Error aplicando parche:', e.message);
  process.exit(1);
} finally {
  db.close();
}
