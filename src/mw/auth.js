import jwt from 'jsonwebtoken';

export function signToken(user) {
  const exp = process.env.JWT_EXPIRES || '7d';
  return jwt.sign({ sub: user.id, role: user.role, name: user.name }, process.env.JWT_SECRET, { expiresIn: exp });
}

export function requireAuth(roles = []) {
  return function (req, res, next) {
    try {
      const hdr = req.headers.authorization || '';
      const token = hdr.startsWith('Bearer ') ? hdr.slice(7) : null;
      if (!token) return res.status(401).json({ ok:false, error:'No auth' });
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      req.user = { id: payload.sub, role: payload.role, name: payload.name };
      if (roles.length && !roles.includes(req.user.role)) return res.status(403).json({ ok:false, error:'No permiso' });
      next();
    } catch (e) {
      return res.status(401).json({ ok:false, error:'Token inválido' });
    }
  }
}
