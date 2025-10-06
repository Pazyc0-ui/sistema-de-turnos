import React, { useEffect, useRef, useState } from 'react';
import { listarTurnos } from '../api.js';
import { makeSocket } from '../socket.js';

const socket = makeSocket('public');

function useBeep() {
  const ctxRef = useRef(null);
  function init() {
    if (!ctxRef.current) ctxRef.current = new (window.AudioContext || window.webkitAudioContext)();
  }
  function beep() {
    try {
      init();
      const ctx = ctxRef.current;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = 880;
      o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.25);
      o.start(); o.stop(ctx.currentTime + 0.26);
    } catch {}
  }
  return beep;
}

export default function Cliente() {
  const [ahora, setAhora] = useState(null);
  const [siguientes, setSiguientes] = useState([]);
  const [clock, setClock] = useState(new Date());
  const prevIdRef = useRef(null);
  const beep = useBeep();

  async function load() {
    const at = await listarTurnos({ estado:'ATENDIENDO' });
    const enAt = at.data.sort((a,b)=> (b.started_at||'').localeCompare(a.started_at||''));
    const nuevoAhora = enAt[0] || null;

    // Beep si cambió el turno actual
    if ((nuevoAhora?.id || null) !== (prevIdRef.current || null)) {
      if (prevIdRef.current !== null) beep(); // evita sonar al primer render
      prevIdRef.current = nuevoAhora?.id || null;
    }
    setAhora(nuevoAhora);

    const arm = await listarTurnos({ estado:'ARMANDO' });
    setSiguientes(arm.data.slice(0, 8));
  }

  useEffect(()=>{ load(); },[]);
  useEffect(()=>{
    const onChange = ()=> load();
    socket.on('turnos:created', onChange);
    socket.on('turnos:updated', onChange);
    return ()=>{ socket.off('turnos:created', onChange); socket.off('turnos:updated', onChange); };
  },[]);

  useEffect(()=>{
    const t = setInterval(()=>setClock(new Date()), 1000);
    return ()=>clearInterval(t);
  },[]);

  function toggleFullscreen() {
    const el = document.documentElement;
    if (!document.fullscreenElement) el.requestFullscreen?.();
    else document.exitFullscreen?.();
  }

  return (
    <div className="screen">
      <div className="screen-top">
        <div className="brand">Turnos</div>
        <div className="clock">{clock.toLocaleTimeString()}</div>
        <button className="fsbtn" onClick={toggleFullscreen} title="Pantalla completa (F)">⤢</button>
      </div>

      <div className="screen-body">
        <div className="now">
          <div className="label">Ahora atendiendo</div>
          <div className="value">{ahora ? `#${ahora.consecutivo}` : '—'}</div>
          <div className="area">{ahora ? ahora.area : ''}</div>
        </div>

        <div className="next">
          <div className="label">Turnos siguientes</div>
          <div className="list-next">
            {siguientes.map(t => (
              <div key={t.id} className="row-next">
                <div className="num">#{t.consecutivo}</div>
                <div className="area">{t.area}</div>
                <div className="status">● {t.estado.toLowerCase()}</div>
              </div>
            ))}
            {!siguientes.length && <div className="row-next">—</div>}
          </div>
        </div>
      </div>
      <div className="screen-footer">Gracias por su preferencia</div>
    </div>
  );
}

/* Tips de uso:
   - Presiona "F" para pantalla completa (añade este listener en web/src/main.jsx si lo deseas):
   window.addEventListener('keydown', e => { if (e.key.toLowerCase()==='f') document.documentElement.requestFullscreen?.(); });
*/
