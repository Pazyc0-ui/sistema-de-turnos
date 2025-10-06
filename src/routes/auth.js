import express from 'express';
import bcrypt from 'bcryptjs';
import { signToken, requireAuth } from '../mw/auth.js';

const router = express.Router();

/* Login por username + PIN (PIN guardado como hash) */
router.post('/login', express.json(), (req, res) => {
  const { username, pin } = req.body || {};
  if (!username || !pin) return res.status(400).json({ ok:false, error:'Faltan datos' });

  const db = req.db;
  const user = db.prepare('SELECT * FROM users WHERE username=? AND active=1').get(username);
  if (!user) return res.status(401).json({ ok:false, error:'Usuario o PIN inválido' });

  const ok = bcrypt.compareSync(String(pin), user.pin_hash);
  if (!ok) return res.status(401).json({ ok:false, error:'Usuario o PIN inválido' });

  const token = signToken(user);
  return res.json({ ok:true, token, user: { id:user.id, name:user.name, role:user.role } });
});

/* Perfil actual */
router.get('/me', requireAuth(), (req, res) => {
  res.json({ ok:true, user: req.user });
});

export default router;

// >>> RUTA TEMPORAL SOLO PARA CREAR UN USUARIO RÁPIDO (BORRAR DESPUÉS) <<<
router.post('/dev-create-user', express.json(), (req, res) => {
  const { name, username, pin, role = 'ALMACEN' } = (req.body || {});
  if (!name || !username || !pin) {
    return res.status(400).json({ ok: false, error: 'Faltan datos' });
  }
  try {
    const pin_hash = bcrypt.hashSync(String(pin), 10); // <-- SIN require()
    req.db.prepare(
      'INSERT INTO users (name, username, role, pin_hash) VALUES (?,?,?,?)'
    ).run(name, username, role, pin_hash);
    return res.json({ ok: true });
  } catch (e) {
    return res.status(400).json({ ok: false, error: e.message });
  }
});
