import { io } from 'socket.io-client';
const BASE = import.meta.env.VITE_API_BASE || 'http://localhost:3000';

export function makeSocket(role='public') {
  return io(BASE, { query: { role } });
}
