const SESSION_KEY = 'operacional_os_session';

const USERS = [
  { username: 'aryane', password: '123', name: 'Aryane', role: 'admin' }
];

const AuthService = {
  login(username, password) {
    const found = USERS.find(
      u =>
        u.username.toLowerCase() === String(username || '').trim().toLowerCase() &&
        u.password === password &&
        u.role === 'admin'
    );

    if (!found) {
      return { ok: false, error: 'Acesso restrito à gestão. Usuário ou senha incorretos.' };
    }

    localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({
        username: found.username,
        name: found.name,
        role: found.role,
        loggedAt: new Date().toISOString()
      })
    );

    return { ok: true };
  },

  logout() {
    localStorage.removeItem(SESSION_KEY);
  },

  getUser() {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;

    try {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.role === 'admin') {
        return parsed;
      }
      localStorage.removeItem(SESSION_KEY);
      return null;
    } catch {
      localStorage.removeItem(SESSION_KEY);
      return null;
    }
  },

  isAuthenticated() {
    return this.isAdmin();
  },

  isAdmin() {
    const user = this.getUser();
    return Boolean(user && user.role === 'admin');
  }
};