/**
 * admin.js — Gestão de utilizadores, acessos, configurações
 */
document.addEventListener('DOMContentLoaded', async () => {
  requireAuth();
  renderUserInfo();
  applyNavPermissions();
  loadAdmins();
  loadAccessLogs();
  loadBrandTargets();
  loadSystemConfig();
  loadSpecialRoutes();
});

function switchAdminTab(tabId, btn) {
  // Ocultar todos os conteúdos
  document.querySelectorAll('.admin-tab-content').forEach(el => el.style.display = 'none');
  // Remover classe active de todos os botões
  document.querySelectorAll('.tab-btn').forEach(el => el.classList.remove('active'));

  // Mostrar conteúdo selecionado
  document.getElementById(`tab-${tabId}`).style.display = 'block';
  // Ativar botão
  btn.classList.add('active');
}


// ── Utilizadores ──────────────────────────────────────────────────────────────
async function loadAdmins() {
  const res = await api.get('/users').catch(() => ({data:[]}));
  const users = res.data || [];
  const tbody = document.getElementById('admins-tbody');
  if (!tbody) return;

  if (!users.length) { tbody.innerHTML = '<tr><td colspan="6"><div class="empty-state"><i class="fas fa-users"></i><p>Sem utilizadores.</p></div></td></tr>'; return; }
  tbody.innerHTML = users.map(u => {
    const locked = u.lockedUntil && new Date(u.lockedUntil) > new Date();
    const badge = !u.active ? '<span class="status-badge danger">Inativo</span>' :
      locked ? '<span class="status-badge warning">Bloqueado</span>' :
      '<span class="status-badge success">Ativo</span>';
    const roleLabel = { owner:'Owner', admin:'Admin', relatorista:'Relatorista', chefia:'Chefia', visualizador:'Visualizador' }[u.role] || u.role;
    return `<tr>
      <td><b>${u.name}</b></td>
      <td style="font-family:'JetBrains Mono',monospace">${u.username}</td>
      <td><span class="kpi-badge">${roleLabel}</span></td>
      <td>${badge}</td>
      <td>${u.lastLogin ? formatDate(u.lastLogin) : '--'}</td>
      <td>
        <button class="action-btn edit" onclick="openEditAdmin('${u.id}','${u.name}','${u.role}','${u.username}')"><i class="fas fa-edit"></i></button>
        <button class="action-btn delete" onclick="deactivateAdmin('${u.id}')"><i class="fas fa-ban"></i></button>
      </td>
    </tr>`;
  }).join('');
}

function openModalAdmin() {
  document.getElementById('adminModal').style.display = 'flex';
  document.getElementById('admin-modal-title').textContent = 'Novo Administrador';
  document.getElementById('admin-btn-save').innerHTML = '<i class="fas fa-plus"></i> Criar Utilizador';
  document.getElementById('admin-id').value = '';
  document.getElementById('admin-username').value = '';
  document.getElementById('admin-name').value = '';
  document.getElementById('admin-password').value = '';
  document.getElementById('admin-role').value = 'admin';
  document.getElementById('admin-username').disabled = false;
}

function closeModalAdmin() {
  document.getElementById('adminModal').style.display = 'none';
}

let _editAdminId = null;
function openEditAdmin(id, name, role, username) {
  _editAdminId = id;
  document.getElementById('adminModal').style.display = 'flex';
  document.getElementById('admin-modal-title').textContent = 'Editar Utilizador';
  document.getElementById('admin-btn-save').innerHTML = '<i class="fas fa-save"></i> Guardar Alterações';
  document.getElementById('admin-id').value = id;
  document.getElementById('admin-name').value = name;
  document.getElementById('admin-username').value = username || '';
  document.getElementById('admin-role').value = role;
  document.getElementById('admin-password').value = '';
  document.getElementById('admin-username').disabled = true;
}

async function salvarAdmin() {
  const id       = document.getElementById('admin-id').value;
  const username = document.getElementById('admin-username').value.trim();
  const name     = document.getElementById('admin-name').value.trim();
  const password = document.getElementById('admin-password').value;
  const role     = document.getElementById('admin-role').value;
  if (!name) { showToast('Nome obrigatório.','error'); return; }
  try {
    if (id) {
      const body = { name, role };
      if (password) body.password = password;
      await api.put(`/users/${id}`, body);
    } else {
      if (!username || !password) { showToast('Username e senha obrigatórios.','error'); return; }
      await api.post('/users', { username, name, password, role });
    }
    showToast(id ? 'Utilizador actualizado.' : 'Utilizador criado.', 'success');
    document.getElementById('adminModal').style.display = 'none';
    loadAdmins();
  } catch (err) { showToast(err.message,'error'); }
}

async function deactivateAdmin(id) {
  if (!confirm('Desativar este utilizador?')) return;
  try { await api.delete(`/users/${id}`); showToast('Utilizador desativado.','warning'); loadAdmins(); }
  catch (err) { showToast(err.message,'error'); }
}

// ── Access Logs ───────────────────────────────────────────────────────────────
async function loadAccessLogs() {
  const res = await api.get('/users/access-logs', { limit: 50 }).catch(() => ({data:[]}));
  const logs = res.data || [];
  const tbody = document.getElementById('logs-tbody');
  if (!tbody) return;

  if (!logs.length) { tbody.innerHTML = '<tr><td colspan="5"><div class="empty-state"><i class="fas fa-history"></i><p>Sem registos de acesso.</p></div></td></tr>'; return; }
  tbody.innerHTML = logs.map(l => {
    const badge = l.success ? '<span class="status-badge success">OK</span>' : '<span class="status-badge danger">Falhou</span>';
    const actionIcon = { LOGIN: '🔓', LOGOUT: '🔒', LOGIN_FAIL: '⚠️', LOCK: '🔐' }[l.action] || '📋';
    return `<tr>
      <td>${formatDate(l.createdAt)}</td>
      <td><b>${l.userName}</b></td>
      <td><span class="kpi-badge">${l.profile}</span></td>
      <td>${actionIcon} ${l.action}</td>
      <td>${badge}</td>
    </tr>`;
  }).join('');
}

// ── Brand Targets ─────────────────────────────────────────────────────────────
async function loadBrandTargets() {
  const res = await api.get('/config/brand-targets').catch(() => ({data:[]}));
  const targets = res.data || [];
  const tbody = document.getElementById('metas-tbody');
  if (!tbody) return;
  
  tbody.innerHTML = targets.map(t => `
    <tr>
      <td><b>${t.brand}</b></td>
      <td><input type="number" id="bt-meta-${t.brand}" value="${t.meta}" step="0.5" class="table-input"></td>
      <td><input type="number" id="bt-ok-${t.brand}" value="${t.limOK}" step="0.5" class="table-input"></td>
      <td><input type="number" id="bt-crit-${t.brand}" value="${t.limCritico}" step="0.5" class="table-input"></td>
      <td><input type="number" id="bt-roubo-${t.brand}" value="${t.limRoubo}" step="0.5" class="table-input"></td>
      <td>
        <button class="action-btn edit" onclick="salvarBrandTargets()"><i class="fas fa-save"></i></button>
      </td>
    </tr>`).join('');
  window._brandTargets = targets;
}

async function salvarBrandTargets() {
  const targets = (window._brandTargets || []).map(t => ({
    brand: t.brand,
    meta:       parseFloat(document.getElementById(`bt-meta-${t.brand}`)?.value),
    limOK:      parseFloat(document.getElementById(`bt-ok-${t.brand}`)?.value),
    limCritico: parseFloat(document.getElementById(`bt-crit-${t.brand}`)?.value),
    limRoubo:   parseFloat(document.getElementById(`bt-roubo-${t.brand}`)?.value),
  }));
  try {
    await api.put('/config/brand-targets', { targets });
    showToast('Metas actualizadas!', 'success');
  } catch (err) { showToast(err.message, 'error'); }
}

// ── System Config ─────────────────────────────────────────────────────────────
async function loadSystemConfig() {
  const res = await api.get('/config/system').catch(() => ({data:{}}));
  const cfg  = res.data || {};
  Object.entries(cfg).forEach(([key, val]) => {
    const el = document.getElementById(`cfg-${key.replace(/\./g,'-')}`);
    if (el) el.value = val;
  });
}

async function salvarSystemConfig() {
  const config = {};
  // Apenas elementos que começam com cfg- mas NÃO são special (keywords/factor)
  document.querySelectorAll('[id^="cfg-"]').forEach(el => {
    if (el.id.includes('special')) return; 
    const key = el.id.replace('cfg-','').replace(/-/g,'.');
    config[key] = el.value;
  });
  try {
    await api.put('/config/system', { config });
    showToast('Configurações guardadas!', 'success');
  } catch (err) { showToast(err.message, 'error'); }
}

// ── Special Routes ────────────────────────────────────────────────────────────
async function loadSpecialRoutes() {
  try {
    const res = await api.get('/config/special-routes').catch(() => ({data:[]}));
    const routes = res.data || [];
    const keywords = routes.filter(r => r.active).map(r => r.keyword).join(', ');
    const factor   = routes.length > 0 ? routes[0].factor * 100 : 130;

    const kEl = document.getElementById('cfg-special-keywords');
    const fEl = document.getElementById('cfg-special-factor');
    if (kEl) kEl.value = keywords;
    if (fEl) fEl.value = factor;
  } catch (err) { console.error('Erro ao carregar rotas especiais', err); }
}

async function salvarSpecialRoutes() {
  const keywordsStr = document.getElementById('cfg-special-keywords')?.value || '';
  const factorVal   = parseFloat(document.getElementById('cfg-special-factor')?.value) || 130;

  const keywords = keywordsStr.split(',').map(k => k.trim()).filter(k => k.length > 0);
  const factor   = factorVal / 100;

  try {
    await api.put('/config/special-routes', { keywords, factor });
    showToast('Rotas especiais guardadas!', 'success');
  } catch (err) { showToast(err.message, 'error'); }
}

// ── Backup ────────────────────────────────────────────────────────────────────
async function fazerBackup() {
  try {
    showToast('A preparar backup...', 'info');
    const res = await api.get('/config/backup');
    if (res.success) {
      const dataStr = JSON.stringify(res.data, null, 2);
      const dataBlob = new Blob([dataStr], { type: 'application/json' });
      const url = URL.createObjectURL(dataBlob);
      const link = document.createElement('a');
      const date = new Date().toISOString().split('T')[0];
      link.href = url;
      link.download = `fuel_analytics_pro_backup_${date}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showToast('Backup descarregado!', 'success');
    }
  } catch (err) {
    showToast('Erro ao gerar backup: ' + err.message, 'error');
  }
}

async function importarBackup(event) {
  const file = event.target.files[0];
  if (!file) return;

  if (!confirm('ATENÇÃO: Isto irá APAGAR todos os dados actuais e substituir pelos dados do backup. Continuar?')) {
    event.target.value = '';
    return;
  }

  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const backup = JSON.parse(e.target.result);
      showToast('A restaurar sistema...', 'info');
      const res = await api.post('/config/restore', { backup });
      if (res.success) {
        showToast('Sistema restaurado! A recarregar...', 'success');
        setTimeout(() => location.reload(), 2000);
      }
    } catch (err) {
      showToast('Erro na importação: ' + err.message, 'error');
    } finally {
      event.target.value = '';
    }
  };
  reader.readAsText(file);
}

window.loadAdmins = loadAdmins;
window.openModalAdmin = openModalAdmin;
window.closeModalAdmin = closeModalAdmin;
window.openEditAdmin = openEditAdmin;

window.salvarAdmin = salvarAdmin;
window.deactivateAdmin = deactivateAdmin;
window.loadAccessLogs = loadAccessLogs;
window.salvarBrandTargets = salvarBrandTargets;
window.salvarSystemConfig = salvarSystemConfig;
window.salvarSpecialRoutes = salvarSpecialRoutes;
window.fazerBackup = fazerBackup;
window.importarBackup = importarBackup;
window.switchAdminTab = switchAdminTab;
