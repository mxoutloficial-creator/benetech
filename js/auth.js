const SESSION_KEY = 'operacional_os_session';

const USERS = [
  { username: 'aryane', password: '123', name: 'Aryane', role: 'admin' },
  { username: 'operacional', password: '123', name: 'Operacional', role: 'operacional' }
];

const AuthService = {
  login(username, password, responsibleName = '') {
    const found = USERS.find(
      u => u.username.toLowerCase() === username.trim().toLowerCase() && u.password === password
    );

    if (!found) {
      return { ok: false, error: 'Usuário ou senha incorretos.' };
    }

    const cleanResponsible = responsibleName.trim();
    if (found.role === 'operacional' && !cleanResponsible) {
      return { ok: false, error: 'Informe seu nome/responsável para ver suas OS.' };
    }

    localStorage.setItem(SESSION_KEY, JSON.stringify({
      username: found.username,
      name: found.role === 'operacional' ? cleanResponsible : found.name,
      role: found.role,
      loggedAt: new Date().toISOString()
    }));

    return { ok: true };
  },

  logout() {
    localStorage.removeItem(SESSION_KEY);
  },

  getUser() {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  },

  isAuthenticated() {
    return this.getUser() !== null;
  },

  isAdmin() {
    const user = this.getUser();
    return Boolean(user && user.role === 'admin');
  }
};