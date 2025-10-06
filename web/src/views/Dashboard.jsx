import React, { useEffect, useMemo, useState } from 'react';
import { me } from '../api.js';
import { reportSummary, reportLeaderboard, reportDaily, reportExportCsvUrl } from '../api.js';
import LoginAlmacen from './LoginAlmacen.jsx';

function today() { return new Date().toISOString().slice(0,10); }
function monthStart() {
  const d = new Date(); d.setDate(1);
  return d.toISOString().slice(0,10);
}

export default function Dashboard() {
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(today());
  const [area, setArea] = useState('TODAS');
  const [prio, setPrio] = useState('TODAS');

  const [sum, setSum] = useState(null);
  const [lb, setLb] = useState([]);
  const [series, setSeries] = useState([]);
  const [loading, setLoading] = useState(false);
  const params = useMemo(()=>({
    from, to,
    ...(area!=='TODAS'?{area}:{ }),
    ...(prio!=='TODAS'?{prioridad:Number(prio)}:{})
  }), [from,to,area,prio]);

  useEffect(()=>{ (async ()=>{
    const u = await me(); if (u) setUser(u); setAuthChecked(true);
  })(); },[]);

  async function load() {
    setLoading(true);
    try {
      const [s, l, d] = await Promise.all([
        reportSummary(params), reportLeaderboard(params), reportDaily(params)
      ]);
      setSum(s); setLb(l); setSeries(d);
    } catch (e) {
      alert(e.message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(()=>{ if (user) load(); }, [user, params.from, params.to, params.area, params.prioridad]);

  if (!authChecked) return <div className="card">Cargando…</div>;
  if (!user) return <LoginAlmacen onLogged={setUser} />;

  // Simple sparkline SVG
  const maxY = Math.max(1, ...series.map(s=>s.total));
  const points = series.map((s,i)=>{
    const x = (i/(Math.max(1,series.length-1))) * 100;
    const y = 100 - (s.total/maxY)*100;
    return `${x},${y}`;
  }).join(' ');

  return (
    <div className="page">
      <div className="card">
        <div className="h2">Dashboard</div>
        <div className="subtle">Rango y filtros</div>
        <div className="row" style={{gap:10, flexWrap:'wrap', marginTop:10}}>
          <div>Desde <input type="date" value={from} onChange={e=>setFrom(e.target.value)} /></div>
          <div>Hasta <input type="date" value={to} onChange={e=>setTo(e.target.value)} /></div>
          <div>Área
            <select value={area} onChange={e=>setArea(e.target.value)} style={{marginLeft:8}}>
              <option>TODAS</option><option>MOSTRADOR</option><option>MAYOREO</option><option>PROYECTOS</option>
            </select>
          </div>
          <div>Prioridad
            <select value={prio} onChange={e=>setPrio(e.target.value)} style={{marginLeft:8}}>
              <option>TODAS</option><option value="1">1</option><option value="2">2</option><option value="3">3</option>
            </select>
          </div>
          <button className="ghost" onClick={load} disabled={loading}>Aplicar</button>
          <a className="link" href={reportExportCsvUrl(params)} target="_blank" rel="noopener">Exportar CSV</a>
        </div>
      </div>

      <div className="grid cols2">
        <div className="card">
          <div className="h2">KPIs</div>
          {!sum ? 'Cargando…' : (
            <div className="grid" style={{gridTemplateColumns:'1fr 1fr 1fr 1fr', gap:14}}>
              <div className="card" style={{padding:'10px'}}>
                <div className="subtle">Cerrados</div>
                <div className="big">{sum.total_cerrados}</div>
              </div>
              <div className="card" style={{padding:'10px'}}>
                <div className="subtle">Espera prom.</div>
                <div className="big">{sum.espera_min_prom}m</div>
              </div>
              <div className="card" style={{padding:'10px'}}>
                <div className="subtle">Atención prom.</div>
                <div className="big">{sum.atencion_min_prom}m</div>
              </div>
              <div className="card" style={{padding:'10px'}}>
                <div className="subtle">Atención p90</div>
                <div className="big">{sum.atencion_p90}m</div>
              </div>
            </div>
          )}
        </div>

        <div className="card">
          <div className="h2">Turnos por día</div>
          <div className="subtle">{series.length} días</div>
          <div style={{height:160, marginTop:10, background:'#fff', border:'1px solid var(--line)', borderRadius:12, padding:8}}>
            {series.length ? (
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{width:'100%', height:'100%'}}>
                <polyline fill="none" stroke="currentColor" strokeWidth="1.5" points={points} />
              </svg>
            ) : 'Sin datos'}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="h2">Ranking por usuario</div>
        {!lb.length ? 'Sin datos' : (
          <div className="list" style={{maxHeight:'50vh'}}>
            {lb.map((r,i)=>(
              <div key={r.user_id} className="row" style={{justifyContent:'space-between', padding:'10px 0', borderBottom:'1px solid var(--line)'}}>
                <div className="row" style={{gap:10}}>
                  <span className="badge">{i+1}</span>
                  <strong>{r.name}</strong>
                </div>
                <div className="row" style={{gap:20}}>
                  <span className="subtle">Turnos: <strong>{r.total}</strong></span>
                  <span className="subtle">Espera: <strong>{r.espera_min}m</strong></span>
                  <span className="subtle">Atención: <strong>{r.atencion_min}m</strong></span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
