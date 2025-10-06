import React, { useState } from 'react';
import { login } from '../api.js';

export default function LoginAlmacen({ onLogged }) {
const [username, setUsername] = useState('');
const [pin, setPin] = useState('');
const [loading, setLoading] = useState(false);
const [err, setErr] = useState('');

async function onSubmit(e) {
    e.preventDefault();
    setErr('');
    try {
    setLoading(true);
    const res = await login({ username, pin });
    onLogged?.(res.user);
    } catch (e) {
    setErr(e.message);
    } finally {
    setLoading(false);
    }
}

return (
    <div className="card" style={{maxWidth:380, margin:'40px auto'}}>
    <div className="h2">Ingresar — Almacén</div>
    <div className="subtle" style={{marginBottom:12}}>Escribe tu usuario y PIN.</div>
    <form onSubmit={onSubmit} className="grid">
        <div>
        <label>Usuario</label>
        <input value={username} onChange={e=>setUsername(e.target.value)} placeholder="carla" autoFocus />
        </div>
        <div>
        <label>PIN</label>
        <input value={pin} onChange={e=>setPin(e.target.value)} placeholder="••••" type="password" inputMode="numeric" />
        </div>
        <button className="primary" disabled={loading}>{loading?'Entrando…':'Entrar'}</button>
        {err && <div className="subtle" style={{color:'#ff3b30'}}>{err}</div>}
    </form>
    </div>
);
}
