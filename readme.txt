Borra el fallback equivocado si existe:
localStorage.removeItem('API_BASE');

ip del servidor
localStorage.setItem('API_BASE', 'http://192.168.100.95:3000');
location.reload();

valida
[API_BASE] http://192.168.100.95:3000
