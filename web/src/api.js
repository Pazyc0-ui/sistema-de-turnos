const BASE = import.meta.env.VITE_API_BASE || 'http://localhost:3000';
let AUTH_TOKEN = localStorage.getItem('AUTH_TOKEN') || '';

export function setAuthToken(t) {
  AUTH_TOKEN = t || '';
  if (t) localStorage.setItem('AUTH_TOKEN', t); else localStorage.removeItem('AUTH_TOKEN');
}

function authHeaders() {
  return AUTH_TOKEN ? { Authorization: `Bearer ${AUTH_TOKEN}` } : {};
}

export async function login({ username, pin }) {
  const r = await fetch(`${BASE}/api/auth/login`, {
    method:'POST', headers:{ 'Content-Type':'application/json' },
    body: JSON.stringify({ username, pin })
  });
  const j = await r.json();
  if (!r.ok || !j.ok) throw new Error(j.error || 'Login failed');
  setAuthToken(j.token);
  return j;
}

export async function me() {
  const r = await fetch(`${BASE}/api/auth/me`, { headers: { ...authHeaders() } });
  if (r.status === 401) return null;
  const j = await r.json();
  return j?.user || null;
}

export async function crearTurno({ area, prioridad, nota, pdfFiles, created_by }) {
  const form = new FormData();
  form.append('area', area); form.append('prioridad', prioridad);
  form.append('nota', nota||''); if (created_by) form.append('created_by', created_by);
  (pdfFiles||[]).forEach(f => form.append('pdfs', f));
  const r = await fetch(`${BASE}/api/turnos`, { method:'POST', body: form });
  if (!r.ok) throw new Error((await r.json()).error || 'Error creando turno');
  return r.json();
}

export async function listarTurnos(params={}) {
  const qs = new URLSearchParams(params).toString();
  const r = await fetch(`${BASE}/api/turnos${qs?`?${qs}`:''}`);
  if (!r.ok) throw new Error('Error listando');
  return r.json();
}

export async function cambiarEstado(id, { estado, version }) {
  const r = await fetch(`${BASE}/api/turnos/${id}/estado`, {
    method:'PATCH',
    headers:{ 'Content-Type':'application/json', ...authHeaders() },
    body: JSON.stringify({ estado, version })
  });
  const j = await r.json();
  if (!r.ok || !j.ok) throw new Error(j.error || 'Error al cambiar estado');
  return j;
}

export async function sugerenciaSiguiente() {
  const r = await fetch(`${BASE}/api/turnos/siguiente`);
  if (!r.ok) throw new Error('Error pidiendo siguiente');
  return r.json();
}

export async function reportSummary(params) {
  const qs = new URLSearchParams(params).toString();
  const r = await fetch(`${BASE}/api/report/summary?${qs}`, { headers: { ...authHeaders() } });
  const j = await r.json(); if (!r.ok || !j.ok) throw new Error(j.error||'Error summary'); return j.summary;
}
export async function reportLeaderboard(params) {
  const qs = new URLSearchParams(params).toString();
  const r = await fetch(`${BASE}/api/report/leaderboard?${qs}`, { headers: { ...authHeaders() } });
  const j = await r.json(); if (!r.ok || !j.ok) throw new Error(j.error||'Error leaderboard'); return j.rows;
}
export async function reportDaily(params) {
  const qs = new URLSearchParams(params).toString();
  const r = await fetch(`${BASE}/api/report/daily?${qs}`, { headers: { ...authHeaders() } });
  const j = await r.json(); if (!r.ok || !j.ok) throw new Error(j.error||'Error daily'); return j.rows;
}
export function reportExportCsvUrl(params) {
  const qs = new URLSearchParams(params).toString();
  return `${BASE}/api/report/export.csv?${qs}`;
}
