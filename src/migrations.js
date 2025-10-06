export function runMigrations(db) {
  // 1) Tablas base (excepto 'turnos' que puede requerir recreación)
  db.exec(`
    CREATE TABLE IF NOT EXISTS turno_adjuntos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      turno_id INTEGER NOT NULL REFERENCES turnos(id) ON DELETE CASCADE,
      filename TEXT NOT NULL,
      mime TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      stored_path TEXT NOT NULL,
      uploaded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );

    CREATE TABLE IF NOT EXISTS serving_state (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS seq_consecutivo (
      id INTEGER PRIMARY KEY CHECK (id=1),
      next_val INTEGER NOT NULL
    );
    INSERT OR IGNORE INTO seq_consecutivo (id, next_val) VALUES (1, 1);

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      username TEXT NOT NULL UNIQUE,
      role TEXT NOT NULL CHECK(role IN ('ALMACEN','MOSTRADOR','ADMIN')),
      pin_hash TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );

    CREATE TABLE IF NOT EXISTS turno_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      turno_id INTEGER NOT NULL REFERENCES turnos(id) ON DELETE CASCADE,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      event TEXT NOT NULL CHECK(event IN ('CREADO','ATENDIENDO','CERRADO','REABIERTO','TOMADO')),
      at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
  `);

  // 2) Crear 'turnos' si no existe (ya con EN_COLA)
  const table = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='turnos'").get();
  if (!table) {
    db.exec(`
      CREATE TABLE turnos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        consecutivo INTEGER NOT NULL UNIQUE,
        area TEXT NOT NULL CHECK(area IN ('MOSTRADOR','MAYOREO','PROYECTOS')),
        prioridad INTEGER NOT NULL CHECK(prioridad IN (1,2,3)),
        nota TEXT,
        estado TEXT NOT NULL CHECK(estado IN ('EN_COLA','ARMANDO','ATENDIENDO','CERRADO')) DEFAULT 'EN_COLA',
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
        started_at TEXT,
        closed_at TEXT,
        created_by TEXT,
        handled_by TEXT,
        handled_by_user_id INTEGER REFERENCES users(id),
        version INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX idx_turnos_estado ON turnos(estado);
      CREATE INDEX idx_turnos_prioridad ON turnos(prioridad, created_at);
    `);
  } else {
    // 3) Si existe, verificar si el CHECK ya incluye EN_COLA; si no, recrear
    const pragma = db.prepare("PRAGMA table_info('turnos')").all();
    const estadoCol = pragma.find(c => c.name === 'estado');
    // No hay una forma directa de leer el CHECK, así que recreamos de forma segura si falta cualquier columna nueva o si sospechamos del CHECK
    const needsHandledByUserId = !pragma.some(c => c.name === 'handled_by_user_id');
    const recreate = true; // fuerza recreación para asegurar CHECK con EN_COLA

    if (recreate) {
      db.exec('BEGIN');
      try {
        db.exec(`
          CREATE TABLE turnos__new (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            consecutivo INTEGER NOT NULL UNIQUE,
            area TEXT NOT NULL CHECK(area IN ('MOSTRADOR','MAYOREO','PROYECTOS')),
            prioridad INTEGER NOT NULL CHECK(prioridad IN (1,2,3)),
            nota TEXT,
            estado TEXT NOT NULL CHECK(estado IN ('EN_COLA','ARMANDO','ATENDIENDO','CERRADO')) DEFAULT 'EN_COLA',
            created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
            started_at TEXT,
            closed_at TEXT,
            created_by TEXT,
            handled_by TEXT,
            handled_by_user_id INTEGER REFERENCES users(id),
            version INTEGER NOT NULL DEFAULT 0
          );
        `);

        // copiar datos (mapea cualquier estado inválido a EN_COLA)
        db.exec(`
          INSERT INTO turnos__new
          (id, consecutivo, area, prioridad, nota, estado, created_at, started_at, closed_at, created_by, handled_by, handled_by_user_id, version)
          SELECT
            id, consecutivo, area, prioridad, nota,
            CASE WHEN estado IN ('EN_COLA','ARMANDO','ATENDIENDO','CERRADO') THEN estado ELSE 'EN_COLA' END,
            created_at, started_at, closed_at, created_by, handled_by, handled_by_user_id, version
          FROM turnos;
        `);

        db.exec(`DROP TABLE turnos;`);
        db.exec(`ALTER TABLE turnos__new RENAME TO turnos;`);

        // Re-crear índices
        db.exec(`
          CREATE INDEX IF NOT EXISTS idx_turnos_estado ON turnos(estado);
          CREATE INDEX IF NOT EXISTS idx_turnos_prioridad ON turnos(prioridad, created_at);
        `);

        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    }
  }
}
