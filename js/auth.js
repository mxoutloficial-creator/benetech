const DEFAULT_LOGIN_DOMAIN = '@benetech.com';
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
      return { ok: false, error: 'Acesso restrito à gestão. Usuário ou senha incorretos.' };
    }

    currentSessionUser = buildUserProfile(data.user);
    return { ok: true, user: currentSessionUser };
  },

  async logout() {
    currentSessionUser = null;
    if (typeof db !== 'undefined' && db.auth) {
      await db.auth.signOut();
    }
  },

  async getUser() {
    if (typeof db === 'undefined' || !db.auth) return null;

    if (currentSessionUser) return currentSessionUser;

    const { data, error } = await db.auth.getSession();
    if (error || !data?.session?.user) {
      currentSessionUser = null;
      return null;
    }

    currentSessionUser = buildUserProfile(data.session.user);
    return currentSessionUser;
  },

  async isAuthenticated() {
    return this.isAdmin();
  },

  async isAdmin() {
    const user = await this.getUser();
    return Boolean(user && user.role === 'admin');
  }
};