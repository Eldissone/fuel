/**
 * vehicles-admin.js — Gestão de Frota e Auditoria por Viatura
 */
let _page = 1;
let _limit = 15;
let _allVehicles = []; // Mantido para compatibilidade de busca local se necessário, mas agora usamos API
let _activeAuditVehicleId = null;
let _activeAuditTab = 'active';

document.addEventListener('DOMContentLoaded', async () => {
  requireAuth();
  renderUserInfo();
  applyNavPermissions();
  loadVehicles();
});

async function loadVehicles() {
  const tbody = document.getElementById('vehicles-tbody');
  if (!tbody) return;

  const search = document.getElementById('search-vehicle')?.value || '';

  try {
    const res = await api.get('/vehicles', { page: _page, limit: _limit, search }).catch(() => ({data:[]}));
    const vehicles = res.data || [];
    const totalPages = res.totalPages || 1;

    renderVehiclesTable(vehicles);
    renderPagination('vehicles-pagination', _page, totalPages, (p) => {
      _page = p;
      loadVehicles();
    });
  } catch (err) {
    showToast('Erro ao carregar frota.', 'error');
  }
}

function renderVehiclesTable(vehicles) {
  const tbody = document.getElementById('vehicles-tbody');
  if (!vehicles.length) {
    tbody.innerHTML = `<tr><td colspan="6"><div class="empty-state"><i class="fas fa-truck"></i><p>Nenhuma viatura encontrada.</p></div></td></tr>`;
    return;
  }

  const baseIdx = (_page - 1) * _limit;

  tbody.innerHTML = vehicles.map((v, i) => `
    <tr>
      <td style="color:var(--text-muted); font-size:12px;">${baseIdx + i + 1}</td>
      <td><b style="color:var(--text-primary)">${v.plate}</b></td>
      <td><span class="kpi-badge info">${v.brand}</span></td>
      <td><span class="status-badge ${v.active ? 'success' : 'danger'}">${v.active ? 'Ativa' : 'Inativa'}</span></td>
      <td style="color:var(--text-muted)">${v.fuelRecords?.length ? formatDate(v.fuelRecords[0].date) : '--'}</td>
      <td>
        <button class="action-btn info" title="Editar Dados" onclick="openModalEditVehicle('${v.id}')"><i class="fas fa-edit"></i></button>
        <button class="action-btn success" title="Ver Histórico/Auditoria" onclick="openModalAudit('${v.id}')"><i class="fas fa-search"></i> Auditoria</button>
        <button class="action-btn delete" title="Desativar" onclick="deactivateVehicle('${v.id}')"><i class="fas fa-ban"></i></button>
      </td>
    </tr>
  `).join('');
}


// ── Auditoria / Histórico ─────────────────────────────────────────────────────

async function openModalAudit(vehicleId) {
  _activeAuditVehicleId = vehicleId;
  _activeAuditTab = 'active';
  document.getElementById('modalVehicleAudit').style.display = 'flex';
  
  // Buscar placa para o título (pode ser necessário buscar da lista atual)
  const res = await api.get(`/vehicles/${vehicleId}`);
  const vehicle = res.data;
  document.getElementById('audit-title').textContent = `Histórico: ${vehicle ? vehicle.plate : ''}`;
  
  switchAuditTab('active');
}

function closeModalAudit() {
  document.getElementById('modalVehicleAudit').style.display = 'none';
  _activeAuditVehicleId = null;
}

function switchAuditTab(tab) {
  _activeAuditTab = tab;
  
  // Update Buttons
  document.getElementById('btn-audit-active').classList.toggle('active', tab === 'active');
  document.getElementById('btn-audit-deleted').classList.toggle('active', tab === 'deleted');
  
  loadAuditRecords();
}

async function loadAuditRecords() {
  const tbody = document.getElementById('audit-tbody');
  if (!tbody) return;
  
  tbody.innerHTML = '<tr><td colspan="6"><div class="loading-pulse"><span class="spinner"></span> a carregar...</div></td></tr>';
  
  try {
    const params = { vehicleId: _activeAuditVehicleId, limit: 100 };
    if (_activeAuditTab === 'deleted') params.deleted = true;

    const res = await api.get('/fuel', params).catch(() => ({data:[]}));
    const records = res.data || [];
    
    if (!records.length) {
      tbody.innerHTML = `<tr><td colspan="6"><div class="empty-state"><i class="fas fa-inbox"></i><p>Nenhum registo ${_activeAuditTab === 'deleted' ? 'na lixeira' : 'ativo'}.</p></div></td></tr>`;
      return;
    }
    
    tbody.innerHTML = records.map(r => {
      const bc = getBadgeClass(r.status, r.isEdited);
      return `
        <tr class="${getRowClass(r.status, r.isEdited)}">
          <td>${formatDate(r.date)}</td>
          <td>${r.driver?.name || '--'}</td>
          <td style="font-family:'JetBrains Mono'">${Number(r.km).toLocaleString('pt-AO')}</td>
          <td style="font-family:'JetBrains Mono'">${formatL100(r.consumption)}</td>
          <td><span class="badge ${bc}">${r.status}</span></td>
          <td>
            ${_activeAuditTab === 'active' 
              ? `
                <button class="action-btn info" title="Editar Lançamento" onclick="openModalEditRecord('${r.id}')"><i class="fas fa-edit"></i></button>
                <button class="action-btn delete" title="Mover para lixeira" onclick="deleteAuditRecord('${r.id}')"><i class="fas fa-trash"></i></button>
              `
              : `<button class="action-btn edit" title="Restaurar" onclick="restoreAuditRecord('${r.id}')"><i class="fas fa-trash-restore"></i></button>`
            }
          </td>
        </tr>
      `;
    }).join('');
    
  } catch (err) {
    tbody.innerHTML = '<tr><td colspan="6" class="text-danger">Erro ao carregar dados.</td></tr>';
  }
}

let _sessionDeletedCount = 0;
let _pendingDeleteId = null;

async function deleteAuditRecord(id) {
  if (_sessionDeletedCount >= 50) return showToast('Limite de apagamentos por sessão atingido (50).', 'error');
  _pendingDeleteId = id;
  openModalConfirmDelete();
}

function openModalConfirmDelete() {
  document.getElementById('modalConfirmDelete').style.display = 'flex';
  document.getElementById('confirm-del-pass').value = '';
  document.getElementById('session-del-count-modal').textContent = _sessionDeletedCount;
}

function closeModalConfirmDelete() {
  document.getElementById('modalConfirmDelete').style.display = 'none';
  _pendingDeleteId = null;
}

async function processDeleteAuditRecord() {
  const adminPassword = document.getElementById('confirm-del-pass').value;
  if (!adminPassword) return showToast('Senha é obrigatória.', 'warning');

  try {
    await api.delete(`/fuel/${_pendingDeleteId}`, { adminPassword });
    
    _sessionDeletedCount++;
    showToast('Registo movido para a lixeira (48h).', 'warning');
    
    // Atualizar contadores na UI
    const counterModal = document.getElementById('session-del-count-modal');
    if (counterModal) counterModal.textContent = _sessionDeletedCount;
    
    // Se estiver na página admin.html, tenta atualizar o contador lá também
    const counterAdmin = document.getElementById('session-deleted-count');
    if (counterAdmin) counterAdmin.textContent = _sessionDeletedCount;

    closeModalConfirmDelete();
    loadAuditRecords();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function restoreAuditRecord(id) {
  try {
    await api.post(`/fuel/restore/${id}`);
    showToast('Registo restaurado!', 'success');
    loadAuditRecords();
  } catch (err) { showToast(err.message, 'error'); }
}

async function deactivateVehicle(id) {
  if (!confirm('Desativar esta viatura?')) return;
  try {
    await api.put(`/vehicles/${id}`, { active: false });
    showToast('Viatura desativada.', 'warning');
    loadVehicles();
  } catch (err) { showToast(err.message, 'error'); }
}

// ── Novo Veículo ─────────────────────────────────────────────────────────────

function openModalNewVehicle() {
  document.getElementById('modalNewVehicle').style.display = 'flex';
  document.getElementById('new-v-plate').value = '';
  document.getElementById('new-v-brand').value = '';
}

function closeModalNewVehicle() {
  document.getElementById('modalNewVehicle').style.display = 'none';
}

async function saveNewVehicle() {
  const plate = document.getElementById('new-v-plate').value.trim();
  const brand = document.getElementById('new-v-brand').value.trim();

  if (!plate || !brand) return showToast('Preencha todos os campos.', 'error');

  try {
    await api.post('/vehicles', { plate, brand });
    showToast('Viatura adicionada com sucesso!', 'success');
    closeModalNewVehicle();
    loadVehicles();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ── Edição de Veículo ────────────────────────────────────────────────────────
async function openModalEditVehicle(id) {
  try {
    const res = await api.get(`/vehicles/${id}`);
    const v = res.data;
    document.getElementById('edit-v-id').value = v.id;
    document.getElementById('edit-v-plate').value = v.plate;
    document.getElementById('edit-v-brand').value = v.brand;
    document.getElementById('modalEditVehicle').style.display = 'flex';
  } catch (err) { showToast(err.message, 'error'); }
}

function closeModalEditVehicle() {
  document.getElementById('modalEditVehicle').style.display = 'none';
}

async function saveEditVehicle() {
  const id = document.getElementById('edit-v-id').value;
  const plate = document.getElementById('edit-v-plate').value.trim();
  const brand = document.getElementById('edit-v-brand').value.trim();

  try {
    await api.put(`/vehicles/${id}`, { plate, brand });
    showToast('Viatura atualizada!', 'success');
    closeModalEditVehicle();
    loadVehicles();
  } catch (err) { showToast(err.message, 'error'); }
}

// ── Edição de Registo ────────────────────────────────────────────────────────
async function openModalEditRecord(id) {
  try {
    const res = await api.get(`/fuel/${id}`); // Assumindo que o backend suporta GET /fuel/:id (se não, preciso adicionar)
    const r = res.data;
    
    document.getElementById('edit-rec-id').value = r.id;
    document.getElementById('edit-rec-date').value = r.date.split('T')[0];
    document.getElementById('edit-rec-time').value = r.time || '';
    document.getElementById('edit-rec-km').value = r.km;
    document.getElementById('edit-rec-liters').value = r.liters;
    document.getElementById('edit-rec-value').value = r.valueAoa;
    document.getElementById('edit-rec-destination').value = r.destination || '';
    document.getElementById('edit-rec-status').value = r.status;
    document.getElementById('edit-rec-reason').value = '';
    
    await loadDriversForEdit(r.driverId);
    
    document.getElementById('modalEditRecord').style.display = 'flex';
  } catch (err) { 
    // Se GET /fuel/:id falhar, buscamos da lista auditada
    showToast('Erro ao buscar detalhes do registo.', 'error');
  }
}

async function loadDriversForEdit(selectedId) {
  const select = document.getElementById('edit-rec-driver');
  try {
    const res = await api.get('/drivers');
    const drivers = res.data || [];
    select.innerHTML = drivers.map(d => `<option value="${d.id}" ${d.id === selectedId ? 'selected' : ''}>${d.name}</option>`).join('');
  } catch (err) { console.error(err); }
}

function closeModalEditRecord() {
  document.getElementById('modalEditRecord').style.display = 'none';
}

async function saveEditRecord() {
  const id = document.getElementById('edit-rec-id').value;
  const data = {
    date: document.getElementById('edit-rec-date').value,
    time: document.getElementById('edit-rec-time').value,
    driverId: document.getElementById('edit-rec-driver').value,
    km: parseFloat(document.getElementById('edit-rec-km').value),
    liters: parseFloat(document.getElementById('edit-rec-liters').value),
    valueAoa: parseFloat(document.getElementById('edit-rec-value').value),
    destination: document.getElementById('edit-rec-destination').value.trim(),
    status: document.getElementById('edit-rec-status').value,
    editReason: document.getElementById('edit-rec-reason').value.trim()
  };

  if (!data.editReason) return showToast('O motivo da edição é obrigatório.', 'warning');

  try {
    await api.put(`/fuel/${id}`, data);
    showToast('Registo atualizado com sucesso!', 'success');
    closeModalEditRecord();
    loadAuditRecords(); // Recarrega a lista no modal de auditoria
  } catch (err) { showToast(err.message, 'error'); }
}

// Global exposure
window.loadVehicles = loadVehicles;
window.openModalAudit = openModalAudit;
window.closeModalAudit = closeModalAudit;
window.switchAuditTab = switchAuditTab;
window.deleteAuditRecord = deleteAuditRecord;
window.restoreAuditRecord = restoreAuditRecord;
window.deactivateVehicle = deactivateVehicle;
window.openModalNewVehicle = openModalNewVehicle;
window.closeModalNewVehicle = closeModalNewVehicle;
window.saveNewVehicle = saveNewVehicle;

window.openModalEditVehicle = openModalEditVehicle;
window.closeModalEditVehicle = closeModalEditVehicle;
window.saveEditVehicle = saveEditVehicle;
window.openModalEditRecord = openModalEditRecord;
window.closeModalEditRecord = closeModalEditRecord;
window.saveEditRecord = saveEditRecord;

window.openModalConfirmDelete = openModalConfirmDelete;
window.closeModalConfirmDelete = closeModalConfirmDelete;
window.processDeleteAuditRecord = processDeleteAuditRecord;
