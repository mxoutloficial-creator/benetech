const DEFAULT_LOGIN_DOMAIN = '@benetech.com';
const SESSION_CACHE_KEY = 'benetech_os_session_v1';
let currentSessionUser = null;

function resolveEmail(usernameInput) {
  const clean = String(usernameInput || '').trim().toLowerCase();
  if (!clean) return '';
  return clean.includes('@') ? clean : `${clean}${DEFAULT_LOGIN_DOMAIN}`;
}

function buildUserProfile(supaUser) {
  if (!supaUser) return null;
  const email = supaUser.email || '';
  const rawName = supaUser.user_metadata?.name || email.split('@')[0] || 'Gestão';
  const formattedName = rawName.charAt(0).toUpperCase() + rawName.slice(1);

  return {
    id: supaUser.id,
    email,
    name: formattedName,
    role: 'admin'
  };
}

function saveCachedSession(user) {
  try {
    if (!user) {
      localStorage.removeItem(SESSION_CACHE_KEY);
      return;
    }
    localStorage.setItem(SESSION_CACHE_KEY, JSON.stringify(user));
  } catch (err) {
    console.error('Erro ao salvar sessão local:', err);
  }
}

function readCachedSession() {
  try {
    const raw = localStorage.getItem(SESSION_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && parsed.id && parsed.role ? parsed : null;
  } catch (err) {
    console.error('Erro ao ler sessão local:', err);
    return null;
  }
}

const AuthService = {
  async login(username, password) {
    if (typeof db === 'undefined' || !db.auth) {
      return { ok: false, error: 'Serviço de autenticação indisponível.' };
    }

    const email = resolveEmail(username);
    const { data, error } = await db.auth.signInWithPassword({
      email,
      password
    });

    if (error || !data?.user) {
      currentSessionUser = null;
      saveCachedSession(null);
      return { ok: false, error: 'Acesso restrito à gestão. Usuário ou senha incorretos.' };
    }

    currentSessionUser = buildUserProfile(data.user);
    saveCachedSession(currentSessionUser);
    return { ok: true, user: currentSessionUser };
  },

  async logout() {
    currentSessionUser = null;
    saveCachedSession(null);
    if (typeof db !== 'undefined' && db.auth && navigator.onLine) {
      try {
        await db.auth.signOut();
      } catch (err) {
        console.error('Erro ao encerrar sessão no servidor:', err);
      }
    }
  },

  async getUser() {
    if (currentSessionUser) return currentSessionUser;

    const cachedSession = readCachedSession();

    if (!navigator.onLine) {
      if (cachedSession) {
        currentSessionUser = cachedSession;
        return currentSessionUser;
      }
      return null;
    }

    if (typeof db === 'undefined' || !db.auth) {
      return cachedSession;
    }

    try {
      const { data, error } = await db.auth.getSession();
      if (error || !data?.session?.user) {
        currentSessionUser = null;
        saveCachedSession(null);
        return null;
      }

      currentSessionUser = buildUserProfile(data.session.user);
      saveCachedSession(currentSessionUser);
      return currentSessionUser;
    } catch (err) {
      if (cachedSession) {
        currentSessionUser = cachedSession;
        return currentSessionUser;
      }
      return null;
    }
  },

  async isAuthenticated() {
    return this.isAdmin();
  },

  async isAdmin() {
    const user = await this.getUser();
    return Boolean(user && user.role === 'admin');
  }
};