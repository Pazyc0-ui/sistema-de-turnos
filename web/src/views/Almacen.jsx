import React, { useEffect, useMemo, useRef, useState } from 'react';
import { listarTurnos, cambiarEstado, sugerenciaSiguiente, me, setAuthToken } from '../api.js';
import { makeSocket } from '../socket.js';
import LoginAlmacen from './LoginAlmacen.jsx';

const socket = makeSocket('almacen');

function Modal({ open, onClose, children, title }) {
  if (!open) return null;
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.35)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
      }}
      onClick={onClose}
    >
      <div
        className="card"
        style={{ width: 'min(900px, 92vw)', maxHeight: '90vh', overflow: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <div className="h2" style={{ margin: 0 }}>{title}</div>
          <button className="ghost" onClick={onClose}>✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

function PdfModal({ open, onClose, turno, baseUrl }) {
  const [files, setFiles] = useState([]);
  const [selId, setSelId] = useState(null);

  useEffect(() => {
    if (!open || !turno) return;
    (async () => {
      try {
        const r = await fetch(`${baseUrl}/api/turnos/${turno.id}/adjuntos`);
        const j = await r.json();
        if (j.ok) {
          setFiles(j.files || []);
          setSelId(j.files?.[0]?.id || null);
        } else {
          setFiles([]); setSelId(null);
        }
      } catch {
        setFiles([]); setSelId(null);
      }
    })();
  }, [open, turno, baseUrl]);

  const sel = files.find((f) => f.id === selId);

  return (
    <Modal open={open} onClose={onClose} title={`PDFs del turno #${turno?.consecutivo ?? ''}`}>
      {!files.length ? (
        <div className="subtle">Sin archivos PDF adjuntos.</div>
      ) : (
        <div className="grid" style={{ gridTemplateColumns: '220px 1fr', gap: 16 }}>
          <div>
            {files.map((f) => (
              <div
                key={f.id}
                className="row"
                style={{
                  justifyContent: 'space-between',
                  padding: '8px 0',
                  borderBottom: '1px solid var(--line)',
                  background: selId === f.id ? '#f5f5f7' : 'transparent',
                  borderRadius: 8,
                }}
              >
                <button className="ghost" onClick={() => setSelId(f.id)} style={{ textAlign: 'left' }}>
                  📄 {f.filename}
                </button>
                <div className="row" style={{ gap: 8 }}>
                  <a className="link" target="_blank" rel="noopener" href={`${baseUrl}/api/files/${f.id}`}>👁️ Ver</a>
                  <a className="link" href={`${baseUrl}/api/files/${f.id}?download=1`}>⬇️ Descargar</a>
                </div>
              </div>
            ))}
          </div>
          <div style={{ background: '#fff', border: '1px solid var(--line)', borderRadius: 12, minHeight: 360 }}>
            {sel ? (
              <iframe
                title="preview"
                src={`${baseUrl}/api/files/${sel.id}`}
                style={{ width: '100%', height: '70vh', border: 0, borderRadius: 12 }}
              />
            ) : (
              <div className="subtle" style={{ padding: 16 }}>Selecciona un archivo a la izquierda.</div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}

function TurnoCard({ t, user, onAction, onOpenPdfs, highlightRef, isActive }) {
  const prioClass = t.prioridad === 1 ? 'prio1' : t.prioridad === 2 ? 'prio2' : 'prio3';
  const isMine = t.handled_by_user_id && user && t.handled_by_user_id === user.id;
  const isAdmin = user?.role === 'ADMIN';
  const lockedByOther = t.estado === 'ATENDIENDO' && !isMine && !isAdmin;

  return (
    <div
      ref={highlightRef}
      className={`card ${prioClass}`}
      style={isActive ? { boxShadow: '0 0 0 2px #0a84ff inset' } : null}
    >
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div className="row" style={{ gap: 10 }}>
          <span className="badge">#{t.consecutivo}</span>
          <span className="badge">{t.area}</span>
          <span className="badge">Prio {t.prioridad}</span>
          <span className="subtle" style={{ fontWeight: 600 }}>{t.estado}</span>
          {t.estado !== 'EN_COLA' && t.handled_by_name && (
            <span className="badge">{`Atendiendo: ${t.handled_by_name}`}</span>
          )}
        </div>
        {t.pdf_count > 0 && (
          <button className="ghost" onClick={() => onOpenPdfs(t)}>
            <span className="badge"><span className="dot info"></span> PDF({t.pdf_count})</span>
          </button>
        )}
      </div>

      {lockedByOther && (
        <div className="subtle" style={{ marginTop: 6, color: '#6e6e73' }}>
          🔒 Este turno está siendo atendido por <b>{t.handled_by_name || 'otro usuario'}</b>. Solo esa persona o un ADMIN puede cerrarlo.
        </div>
      )}

      {t.nota && <div style={{ marginTop: 8 }}>{t.nota}</div>}

      <div className="row" style={{ marginTop: 12, gap: 10 }}>
        {/* NUEVO: EN_COLA → ARMANDO (Tomar) */}
        {t.estado === 'EN_COLA' && (
          <button className="primary" onClick={() => onAction(t, 'ARMANDO')}>
            Tomar
          </button>
        )}

        {/* ARMANDO → ATENDIENDO */}
        {t.estado === 'ARMANDO' && (
          <button className="primary" onClick={() => onAction(t, 'ATENDIENDO')}>
            → Atendiendo
          </button>
        )}

        {/* ATENDIENDO → CERRADO (solo dueño o admin) */}
        {t.estado === 'ATENDIENDO' && (
          <button
            className="primary"
            disabled={lockedByOther}
            title={lockedByOther ? 'Solo quien lo atiende o un ADMIN pueden cerrarlo' : ''}
            onClick={() => onAction(t, 'CERRADO')}
          >
            ✓ Cerrar
          </button>
        )}

        {/* Reabrir: vuelve a EN_COLA (según backend) */}
        {t.estado !== 'EN_COLA' && (
          <button
            className="ghost"
            disabled={!isAdmin && t.estado === 'ATENDIENDO' && !isMine}
            title={!isAdmin && t.estado === 'ATENDIENDO' && !isMine ? 'Solo ADMIN puede reabrir mientras otro atiende' : ''}
            onClick={() => onAction(t, 'EN_COLA')}
          >
            ↺ Reponer a cola
          </button>
        )}

        {t.pdf_count > 0 && (
          <button className="ghost" onClick={() => onOpenPdfs(t)}>Ver PDFs…</button>
        )}
      </div>
    </div>
  );
}

export default function Almacen() {
  // --- auth ---
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);

  // filtros/lista
  const [fArea, setFArea] = useState('TODAS');
  const [fEstado, setFEstado] = useState('ABIERTOS'); // ABIERTOS, EN_COLA, ARMANDO, ATENDIENDO, CERRADO
  const [rows, setRows] = useState([]);
  const [next, setNext] = useState(null);

  // mi turno activo
  const [miTurnoId, setMiTurnoId] = useState(null);
  const activeRef = useRef(null);

  // modal pdfs
  const [pdfOpen, setPdfOpen] = useState(false);
  const [pdfTurno, setPdfTurno] = useState(null);
  const apiBase = import.meta.env.VITE_API_BASE || 'http://localhost:3000';

  useEffect(() => {
    (async () => {
      const u = await me();
      if (u) setUser(u);
      setAuthChecked(true);
    })();
  }, []);

  async function load() {
    const params = {};
    if (fEstado === 'EN_COLA') params.estado = 'EN_COLA';
    if (fEstado === 'ARMANDO') params.estado = 'ARMANDO';
    if (fEstado === 'ATENDIENDO') params.estado = 'ATENDIENDO';
    if (fEstado === 'CERRADO') params.estado = 'CERRADO';
    if (fArea !== 'TODAS') params.area = fArea;

    const r = await listarTurnos(params);
    setRows(r.data);

    const s = await sugerenciaSiguiente().catch(() => null);
    setNext(s?.siguiente || null);
  }

  useEffect(() => { if (user) load(); }, [fArea, fEstado, user]);

  useEffect(() => {
    const onAny = () => user && load();
    socket.on('turnos:created', onAny);
    socket.on('turnos:updated', onAny);
    return () => {
      socket.off('turnos:created', onAny);
      socket.off('turnos:updated', onAny);
    };
  }, [user]);

  function openPdfs(turno) {
    setPdfTurno(turno);
    setPdfOpen(true);
  }

  async function onAction(t, nuevoEstado) {
    try {
      if (nuevoEstado === 'ATENDIENDO') setMiTurnoId(t.id);
      await cambiarEstado(t.id, { estado: nuevoEstado, version: t.version });
      if (nuevoEstado === 'CERRADO' && miTurnoId === t.id) setMiTurnoId(null);
    } catch (e) {
      alert(e.message);
      load();
    }
  }

  const filtered = useMemo(() => rows, [rows]);

  useEffect(() => {
    if (!miTurnoId) return;
    const el = activeRef.current;
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [rows, miTurnoId]);

  // gating de auth
  if (!authChecked) return <div className="card">Cargando…</div>;
  if (!user) return <LoginAlmacen onLogged={setUser} />;

  return (
    <div>
      {/* Barra superior */}
      <div className="card row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <div className="kv">
          <div>
            Área:
            <select value={fArea} onChange={(e) => setFArea(e.target.value)} style={{ marginLeft: 8, width: 180 }}>
              <option>TODAS</option>
              <option>MOSTRADOR</option>
              <option>MAYOREO</option>
              <option>PROYECTOS</option>
            </select>
          </div>
          <div>
            Estado:
            <select value={fEstado} onChange={(e) => setFEstado(e.target.value)} style={{ marginLeft: 8, width: 220 }}>
              <option>ABIERTOS</option>
              <option>EN_COLA</option>
              <option>ARMANDO</option>
              <option>ATENDIENDO</option>
              <option>CERRADO</option>
            </select>
          </div>
        </div>
        <div className="row" style={{ gap: 10 }}>
          {miTurnoId && (
            <button
              className="primary"
              onClick={() => {
                setFEstado('ATENDIENDO');
                setTimeout(() => {
                  const el = activeRef.current;
                  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }, 200);
              }}
            >
              ⤺ Volver a mi turno
            </button>
          )}
          <span className="subtle">Atendiendo como: <strong>{user.name}</strong></span>
          <button className="ghost" onClick={() => { setAuthToken(''); setUser(null); }}>Salir</button>
          <button className="ghost" onClick={load}>↻ Actualizar</button>
        </div>
      </div>

      {/* Sugerencia siguiente */}
      {next && (
        <div className="card">
          <div className="subtle">Sugerido siguiente</div>
          <div className="big">#{next.consecutivo} — {next.area} — prio {next.prioridad}</div>
        </div>
      )}

      {/* Listado */}
      <div className="list">
        {filtered.map((t) => {
          const isActive = miTurnoId === t.id && t.estado === 'ATENDIENDO';
          const ref = isActive ? activeRef : null;
          return (
            <TurnoCard
              key={t.id}
              t={t}
              user={user}
              onAction={onAction}
              onOpenPdfs={openPdfs}
              isActive={isActive}
              highlightRef={ref}
            />
          );
        })}
        {!filtered.length && <div className="card">Sin turnos</div>}
      </div>

      {/* Modal PDFs */}
      <PdfModal open={pdfOpen} onClose={() => setPdfOpen(false)} turno={pdfTurno} baseUrl={apiBase} />
    </div>
  );
}
