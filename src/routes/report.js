import express from 'express';
import { requireAuth } from '../mw/auth.js';

const router = express.Router();

// Aplica el rol que prefieras:
// - Solo ADMIN:  requireAuth(['ADMIN'])
// - Lectura para ALMACEN también: requireAuth(['ADMIN','ALMACEN'])
const guard = requireAuth(['ADMIN']);

function parseFilters(q) {
  const from = q.from || new Date().toISOString().slice(0,10); // hoy
  const to   = q.to   || from;
  const area = ['MOSTRADOR','MAYOREO','PROYECTOS'].includes(q.area) ? q.area : null;
  const prio = [1,2,3].includes(Number(q.prioridad)) ? Number(q.prioridad) : null;
  return { from, to, area, prio };
}

function whereAndParams({from,to,area,prio}) {
  const wh = ["t.estado='CERRADO'", "date(t.closed_at) BETWEEN date(@from) AND date(@to)"];
  const params = { from, to };
  if (area) { wh.push("t.area=@area"); params.area = area; }
  if (prio) { wh.push("t.prioridad=@prio"); params.prio = prio; }
  return { sql: 'WHERE ' + wh.join(' AND '), params };
}

// KPIs: totales y promedios (espera/atención) + p50/p90
router.get('/summary', guard, (req, res) => {
  const f = parseFilters(req.query);
  const { sql, params } = whereAndParams(f);
  const db = req.db;

  const row = db.prepare(`
    SELECT
      COUNT(*) AS total_cerrados,
      AVG((julianday(t.started_at)-julianday(t.created_at))*24*60) AS espera_min_prom,
      AVG((julianday(t.closed_at)-julianday(t.started_at))*24*60) AS atencion_min_prom
    FROM turnos t ${sql}
  `).get(params);

  // percentiles simples por aproximación (orden + selección)
  const p50 = db.prepare(`
    SELECT
      (julianday(t.closed_at)-julianday(t.started_at))*24*60 AS m
    FROM turnos t ${sql} AND t.started_at IS NOT NULL
    ORDER BY m
    LIMIT 1 OFFSET (SELECT CAST(COUNT(*)*0.5 AS INTEGER) FROM turnos t ${sql})
  `).get(params);

  const p90 = db.prepare(`
    SELECT
      (julianday(t.closed_at)-julianday(t.started_at))*24*60 AS m
    FROM turnos t ${sql} AND t.started_at IS NOT NULL
    ORDER BY m
    LIMIT 1 OFFSET (SELECT CAST(COUNT(*)*0.9 AS INTEGER) FROM turnos t ${sql})
  `).get(params);

  res.json({ ok:true, summary: {
    total_cerrados: row.total_cerrados || 0,
    espera_min_prom: row.espera_min_prom ? Number(row.espera_min_prom.toFixed(1)) : 0,
    atencion_min_prom: row.atencion_min_prom ? Number(row.atencion_min_prom.toFixed(1)) : 0,
    atencion_p50: p50?.m ? Number(p50.m.toFixed(1)) : 0,
    atencion_p90: p90?.m ? Number(p90.m.toFixed(1)) : 0,
  }});
});

// Ranking por usuario
router.get('/leaderboard', guard, (req, res) => {
  const f = parseFilters(req.query);
  const { sql, params } = whereAndParams(f);
  const rows = req.db.prepare(`
    SELECT u.name, u.id as user_id,
      COUNT(*) AS total,
      AVG((julianday(t.started_at)-julianday(t.created_at))*24*60) AS espera_min,
      AVG((julianday(t.closed_at)-julianday(t.started_at))*24*60) AS atencion_min
    FROM turnos t
    JOIN users u ON u.id = t.handled_by_user_id
    ${sql}
    GROUP BY u.id
    ORDER BY total DESC, u.name ASC
  `).all(params).map(r => ({
    user_id: r.user_id, name: r.name,
    total: r.total,
    espera_min: r.espera_min ? Number(r.espera_min.toFixed(1)) : 0,
    atencion_min: r.atencion_min ? Number(r.atencion_min.toFixed(1)) : 0
  }));
  res.json({ ok:true, rows });
});

// Serie diaria
router.get('/daily', guard, (req, res) => {
  const f = parseFilters(req.query);
  const { sql, params } = whereAndParams(f);
  const rows = req.db.prepare(`
    SELECT date(t.closed_at) AS d, COUNT(*) AS total
    FROM turnos t
    ${sql}
    GROUP BY d
    ORDER BY d
  `).all(params);
  res.json({ ok:true, rows });
});

// Export CSV
router.get('/export.csv', guard, (req, res) => {
  const f = parseFilters(req.query);
  const { sql, params } = whereAndParams(f);
  const rows = req.db.prepare(`
    SELECT
    t.id, t.consecutivo, t.area, t.prioridad, t.nota,
    t.created_at, t.started_at, t.closed_at,
    u.name AS atendido_por
    FROM turnos t
    LEFT JOIN users u ON u.id = t.handled_by_user_id
    ${sql}
    ORDER BY t.closed_at
`).all(params);

const header = ['id','consecutivo','area','prioridad','nota','created_at','started_at','closed_at','atendido_por'];
const escape = (v='') => `"${String(v).replace(/"/g,'""')}"`;
const csv = [header.join(',')]
    .concat(rows.map(r=> header.map(k=>escape(r[k])).join(',')))
    .join('\r\n');

res.setHeader('Content-Type','text/csv; charset=utf-8');
res.setHeader('Content-Disposition','attachment; filename="turnos_export.csv"');
res.send(csv);
});

export default router;
