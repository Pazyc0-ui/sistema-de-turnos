/* Utiliza la tabla serving_state para recordar el último área servida por prioridad
   y contadores de atención para anti-starvation. */

const AREAS = ['MOSTRADOR','MAYOREO','PROYECTOS'];

function getState(db, key, def = null) {
  const row = db.prepare('SELECT value FROM serving_state WHERE key = ?').get(key);
  return row ? JSON.parse(row.value) : def;
}
function setState(db, key, val) {
  db.prepare('INSERT INTO serving_state(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value')
    .run(key, JSON.stringify(val));
}

export function pickNextSuggestion(db) {
  // Cola por prioridad con order FIFO
  const cola = db.prepare(`
    SELECT * FROM turnos
    WHERE estado = 'ARMANDO'
    ORDER BY prioridad ASC, created_at ASC
  `).all();

  const byPrio = new Map([[1,[]],[2,[]],[3,[]]]);
  for (const t of cola) byPrio.get(t.prioridad).push(t);

  // Anti-starvation: contadores
  const counters = getState(db, 'counters', { total: 0, p1: 0 });
  // Si cumplimos regla, forzamos prioridad 2 o 3 si hay
  const forceP2 = (counters.p1 >= 3) && byPrio.get(2).length > 0;
  const forceP3 = (counters.total >= 5) && byPrio.get(3).length > 0;

  const priorities = forceP3 ? [3,1,2] : forceP2 ? [2,1,3] : [1,2,3];

  for (const prio of priorities) {
    const list = byPrio.get(prio);
    if (!list || !list.length) continue;

    const lastArea = getState(db, `lastArea_p${prio}`, null);
    const startIdx = lastArea ? (AREAS.indexOf(lastArea) + 1) % AREAS.length : 0;

    for (let k = 0; k < AREAS.length; k++) {
      const area = AREAS[(startIdx + k) % AREAS.length];
      const cand = list.find(t => t.area === area);
      if (cand) return cand; // sólo sugerencia
    }
  }
  return null;
}

/* Llamar cuando se pasa a ATENDIENDO para actualizar estado compartido */
export function registerServed(db, turno) {
  const prio = turno.prioridad;
  const lastAreaKey = `lastArea_p${prio}`;
  setState(db, lastAreaKey, turno.area);

  const counters = getState(db, 'counters', { total: 0, p1: 0 });
  counters.total += 1;
  if (prio === 1) counters.p1 += 1; else counters.p1 = 0; // resetea racha de p1 al servir otra prio
  // Al cumplir umbrales, se “consumen” en pickNext con orden alterado; aquí no hace falta más.
  setState(db, 'counters', counters);
}

/* Genera el siguiente consecutivo global (atómico) */
export function nextConsecutivo(db) {
  const row = db.prepare('SELECT next_val FROM seq_consecutivo WHERE id=1').get();
  const next = row.next_val;
  db.prepare('UPDATE seq_consecutivo SET next_val = ? WHERE id=1').run(next + 1);
  return next;
}
