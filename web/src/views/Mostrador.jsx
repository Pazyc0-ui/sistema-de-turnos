import React, { useState } from 'react';
import { crearTurno } from '../api.js';
import { makeSocket } from '../socket.js';

const socket = makeSocket('mostrador');

export default function Mostrador() {
  const [area, setArea] = useState('MOSTRADOR');
  const [prioridad, setPrioridad] = useState(1);
  const [nota, setNota] = useState('');
  const [pdfs, setPdfs] = useState([]);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');

  async function onSubmit(e) {
    e.preventDefault();
    try {
      setSaving(true);
      await crearTurno({ area, prioridad, nota, pdfFiles: Array.from(pdfs) });
      setNota('');
      setPdfs([]);
      setToast('Turno creado ✔');
      setTimeout(() => setToast(''), 1500);
    } catch (e) {
      alert(e.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="card">
      <div className="h2">Alta de turno</div>
      <div className="subtle" style={{ marginBottom: 12 }}>
        Crea el pedido y adjunta PDF(s) si aplica.
      </div>

      <form onSubmit={onSubmit} className="grid cols2">
        <div>
          <label>Área</label>
          <select value={area} onChange={(e) => setArea(e.target.value)}>
            <option>MOSTRADOR</option>
            <option>MAYOREO</option>
            <option>PROYECTOS</option>
          </select>
        </div>

        <div>
          <label>Prioridad</label>
          <select
            value={prioridad}
            onChange={(e) => setPrioridad(Number(e.target.value))}
          >
            <option value={1}>1 (alta)</option>
            <option value={2}>2 (media)</option>
            <option value={3}>3 (baja)</option>
          </select>
        </div>

        <div className="grid" style={{ gridColumn: '1 / -1' }}>
          <label>Pedido / Nota</label>
          <textarea
            rows={4}
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            placeholder="Ej. 5 pzas M8, kit etc."
          />
        </div>

        <div style={{ gridColumn: '1 / -1' }}>
          <label>Adjuntar PDF(s)</label>
          <input
            type="file"
            accept="application/pdf"
            multiple
            onChange={(e) => setPdfs(e.target.files)}
          />
        </div>

        <div style={{ gridColumn: '1 / -1' }}>
          <button className="primary" disabled={saving}>
            {saving ? 'Enviando…' : 'Enviar turno'}
          </button>
          {toast && (
            <span className="subtle" style={{ marginLeft: 12 }}>
              {toast}
            </span>
          )}
        </div>
      </form>
    </div>
  );
}
