/**
 * auth.js — Gestão de sessão: login, logout, perfil, sidebar, lock screen.
 * Lê/escreve token e user no localStorage.
 */

const AUTH_KEY   = 'fuel_token';
const USER_KEY   = 'fuel_user';
const PAGES_BY_ROLE = {
  owner:        ['dashboard', 'fuel', 'analysis', 'investigation', 'reports', 'ai', 'ceo', 'admin', 'vehicles-admin'],
  admin:        ['dashboard', 'fuel', 'analysis', 'investigation', 'reports', 'ai', 'ceo', 'admin', 'vehicles-admin'],
  relatorista:  ['dashboard', 'fuel', 'analysis', 'reports', 'ai'],
  chefia:       ['dashboard', 'analysis', 'reports', 'ceo'],
  visualizador: ['dashboard', 'analysis'],
};

function getToken()    { return localStorage.getItem(AUTH_KEY); }
function getUser()     { try { return JSON.parse(localStorage.getItem(USER_KEY)); } catch { return null; } }
function isLoggedIn()  { return !!getToken(); }

async function login(username, password) {
  const data = await api.post('/auth/login', { username, password });
  localStorage.setItem(AUTH_KEY, data.token);
  localStorage.setItem(USER_KEY, JSON.stringify(data.user));
  return data.user;
}

function logout() {
  localStorage.removeItem(AUTH_KEY);
  localStorage.removeItem(USER_KEY);
  window.location.href = '/index.html';
}

function requireAuth() {
  if (!isLoggedIn()) {
    window.location.href = '/index.html';
    return null;
  }
  return getUser();
}

/** Preenche info do utilizador na sidebar. */
function renderUserInfo() {
  const user = getUser();
  if (!user) return;
  const el = document.getElementById('user-name-display');
  const pel = document.getElementById('user-perfil-display');
  if (el)  el.textContent = user.name;
  if (pel) pel.textContent = user.role.charAt(0).toUpperCase() + user.role.slice(1);
}

/** Mostra/oculta links de navegação baseado no perfil. */
function applyNavPermissions() {
  const user = getUser();
  if (!user) return;
  const allowed = PAGES_BY_ROLE[user.role] || [];

  // Secção admin na sidebar
  const adminSection = document.getElementById('admin-section-sidebar');
  if (adminSection) {
    adminSection.style.display = ['admin','owner'].includes(user.role) ? '' : 'none';
  }

  // Ocultar links de ações que o perfil não pode fazer
  document.querySelectorAll('[data-require-role]').forEach(el => {
    const required = el.dataset.requireRole.split(',');
    el.style.display = required.includes(user.role) ? '' : 'none';
  });

  // Coluna ações nas tabelas
  document.querySelectorAll('#acoes-header, #inv-acoes-header').forEach(th => {
    th.style.display = ['admin','owner'].includes(user.role) ? '' : 'none';
  });
}

/** Toggle da sidebar mobile. */
function toggleSidebar() {
  document.getElementById('sidebar')?.classList.toggle('open');
  document.getElementById('sidebarOverlay')?.classList.toggle('show');
}

/** Toggle da sidebar compacta (desktop). */
function toggleSidebarCompact() {
  const sidebar = document.getElementById('sidebar');
  if (!sidebar) return;
  const isCollapsed = sidebar.classList.toggle('collapsed');
  localStorage.setItem('fuel_sidebar_collapsed', isCollapsed);
}

/** Aplica estado inicial da sidebar. */
function applySidebarState() {
  const sidebar = document.getElementById('sidebar');
  if (!sidebar) return;
  const saved = localStorage.getItem('fuel_sidebar_collapsed') === 'true';
  if (saved) sidebar.classList.add('collapsed');
}

/** Toggle do menu de utilizador no rodapé. */
function toggleUserMenu() {
  const menu = document.getElementById('sidebarUserMenu');
  const toggle = document.querySelector('.sidebar-user-toggle');
  if (menu && toggle) {
    menu.classList.toggle('collapsed');
    toggle.classList.toggle('active');
  }
}



/** Bloquear ecrã. */
function bloquearEcra(motivo = 'manual') {
  const user = getUser();
  const modal = document.getElementById('lockModal');
  if (!modal) return;
  document.getElementById('lock-utilizador').textContent = user?.name || '';
  document.getElementById('lock-motivo').textContent =
    motivo === 'manual' ? 'Ecrã bloqueado manualmente' : 'Sessão inactiva — bloqueio automático';
  modal.style.display = 'flex';
  document.getElementById('lock-senha').focus();
}

async function desbloquearEcra() {
  const senha = document.getElementById('lock-senha').value;
  const errEl = document.getElementById('lock-erro');
  try {
    await api.post('/auth/unlock', { password: senha });
    document.getElementById('lockModal').style.display = 'none';
    document.getElementById('lock-senha').value = '';
    errEl.textContent = '';
  } catch (err) {
    errEl.textContent = err.message || 'Senha incorrecta.';
  }
}

function sairDoLock() {
  logout();
}

// Inactividade — bloquear após 30 min
let _inactivityTimer;
function resetInactivity() {
  clearTimeout(_inactivityTimer);
  _inactivityTimer = setTimeout(() => bloquearEcra('inativo'), 30 * 60 * 1000);
}
['mousemove','keydown','click','touchstart'].forEach(e => {
  document.addEventListener(e, resetInactivity, { passive: true });
});

// Exportar globais
window.login         = login;
window.logout        = logout;
window.requireAuth   = requireAuth;
window.getUser       = getUser;
window.getToken      = getToken;
window.isLoggedIn    = isLoggedIn;
window.renderUserInfo     = renderUserInfo;
window.applyNavPermissions = applyNavPermissions;
window.toggleSidebar = toggleSidebar;
window.toggleSidebarCompact = toggleSidebarCompact;
window.bloquearEcra  = bloquearEcra;
window.desbloquearEcra = desbloquearEcra;
window.sairDoLock    = sairDoLock;
window.toggleUserMenu = toggleUserMenu;

// Iniciar estado
applySidebarState();
