import React from 'react';
import { Routes, Route, NavLink } from 'react-router-dom';
import Mostrador from './views/Mostrador.jsx';
import Almacen from './views/Almacen.jsx';
import Cliente from './views/Cliente.jsx';
import Dashboard from './views/Dashboard.jsx';

export default function App() {
  return (
    <div className="app">
      <nav className="topbar">
        <h1>Turnos</h1>
        <div className="navlinks">
          <NavLink to="/mostrador">Mostrador</NavLink>
          <NavLink to="/almacen">Almacén</NavLink>
          <NavLink to="/cliente">Pantalla</NavLink>
          <NavLink to="/dashboard">Dashboard</NavLink> 
        </div>
      </nav>

      <div className="page">
        <Routes>
          <Route path="/" element={<Mostrador />} />
          <Route path="/mostrador" element={<Mostrador />} />
          <Route path="/almacen" element={<Almacen />} />
          <Route path="/cliente" element={<Cliente />} />
          <Route path="/dashboard" element={<Dashboard />} /> 
        </Routes>
      </div>
    </div>
  );
}
