/**
 * fuel.js — Novo Lançamento + Histórico
 */

const PRECO = 400;
let _page = 1;
let _vehicles = [];
let _drivers  = [];

document.addEventListener('DOMContentLoaded', async () => {
  requireAuth();
  renderUserInfo();
  applyNavPermissions();

  // Data padrão = hoje
  document.getElementById('f-data').value = new Date().toISOString().split('T')[0];

  await loadLists();
  loadHistorico();
});

// ── Listas (frota + equipa) ────────────────────────────────────────────────────
async function loadLists() {
  const [vRes, dRes] = await Promise.all([
    api.get('/vehicles'),
    api.get('/drivers'),
  ]).catch(() => [{data:[]},{data:[]}]);

  _vehicles = vRes.data || [];
  _drivers  = dRes.data || [];

  const frotaDl = document.getElementById('frota-list');
  _vehicles.forEach(v => {
    const o = document.createElement('option');
    o.value = v.plate;
    o.dataset.marca = v.brand;
    o.textContent = `${v.plate} (${v.brand})`;
    frotaDl.appendChild(o);
  });

  const equipaDl = document.getElementById('equipa-list');
  _drivers.forEach(d => {
    const o = document.createElement('option');
    o.value = d.name;
    equipaDl.appendChild(o);
  });

  // Rotas hardcoded (podem vir da API no futuro)
  const rotasDl = document.getElementById('rotas-list');
  ['Chibia','Namibe','Porto Alexandre','Lubango','Benguela','Huambo','Luanda','Sumbe',
   'Menongue','Cuito','Tombwa','Lucira','Bibala','Armazém Central','Base Operacional',
   'Obra Chibia','Obra Namibe','Pedreira Chibia'].forEach(r => {
    const o = document.createElement('option');
    o.value = r;
    rotasDl.appendChild(o);
  });
}

// ── Placa change → buscar marca + último KM ────────────────────────────────────
async function onPlacaChange() {
  const plate = document.getElementById('f-placa').value.trim().toUpperCase();
  const v = _vehicles.find(v => v.plate === plate);
  if (v) document.getElementById('f-marca').value = v.brand;

  const banner = document.getElementById('ultimo-km-banner');
  if (!v) { banner.style.display = 'none'; return; }

  try {
    const res = await api.get(`/fuel/last-km/${v.id}`);
    if (res.data) {
      document.getElementById('ultimo-km-val').textContent = Number(res.data.km).toLocaleString('pt-AO');
      document.getElementById('ultimo-km-data').textContent = formatDate(res.data.date);
      banner.style.display = 'flex';
    } else {
      banner.style.display = 'none';
    }
  } catch { banner.style.display = 'none'; }
}

// ── Cálculo do preço ──────────────────────────────────────────────────────────
function calcPreco() {
  const litros = parseFloat(document.getElementById('f-litros').value) || 0;
  document.getElementById('f-valor').value = (litros * PRECO).toFixed(0);
}

function calcEditPreco() {
  const litros = parseFloat(document.getElementById('edit-litros').value) || 0;
  document.getElementById('edit-valor').value = (litros * PRECO).toFixed(0);
}

// ── Salvar registo ────────────────────────────────────────────────────────────
async function salvar() {
  const plate      = document.getElementById('f-placa').value.trim().toUpperCase();
  const brand      = document.getElementById('f-marca').value.trim().toUpperCase();
  const driverName = document.getElementById('f-moto').value.trim();
  const date       = document.getElementById('f-data').value;
  const time       = document.getElementById('f-hora').value;
  const destination= document.getElementById('f-destino').value.trim();
  const km         = parseFloat(document.getElementById('f-km').value);
  const liters     = parseFloat(document.getElementById('f-litros').value);
  const valueAoa   = parseFloat(document.getElementById('f-valor').value);

  if (!plate || !driverName || !date || !km || !liters) {
    showToast('Preencha todos os campos obrigatórios.', 'error');
    return;
  }

  const btn = document.getElementById('btnSalvar');
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span> A guardar...';

  try {
    await api.post('/fuel', { plate, brand, driverName, date, time, destination, km, liters, valueAoa });
    showToast('Registo guardado com sucesso!', 'success');
    clearForm();
    loadHistorico();
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fas fa-save"></i> Salvar Registo';
  }
}

function clearForm() {
  ['f-placa','f-marca','f-moto','f-destino','f-km','f-litros','f-valor'].forEach(id => {
    document.getElementById(id).value = '';
  });
  document.getElementById('f-hora').value = '';
  document.getElementById('f-data').value = new Date().toISOString().split('T')[0];
  document.getElementById('ultimo-km-banner').style.display = 'none';
}

// ── Histórico ─────────────────────────────────────────────────────────────────
async function loadHistorico() {
  const search = document.getElementById('busca-geral').value.trim();
  const res = await api.get('/fuel', { search, page: _page, limit: 50 }).catch(() => ({ data:[], total:0 }));
  const records = res.data || [];
  const total   = res.total || 0;
  const totalPages = res.totalPages || 1;

  // Progress
  document.getElementById('historico-progress').style.width = total > 0 ? '100%' : '0%';

  const user = getUser();
  const canEdit = ['admin','owner'].includes(user?.role);

  const tbody = document.getElementById('corpoGeral');
  if (!records.length) {
    tbody.innerHTML = '<tr><td colspan="11"><div class="empty-state"><i class="fas fa-inbox"></i><p>Sem registos.</p></div></td></tr>';
    return;
  }

  tbody.innerHTML = records.map(r => {
    const rowClass  = getRowClass(r.status, r.isEdited);
    const badgeClass= getBadgeClass(r.status, r.isEdited);
    const label     = r.isEdited ? 'EDITADO' : (r.status || 'OK');
    const cons      = r.consumption != null ? formatL100(r.consumption) : '--';
    const acoes = canEdit ? `
      <td>
        <button class="action-btn edit" onclick="openEditModal('${r.id}')"><i class="fas fa-edit"></i></button>
        <button class="action-btn delete" onclick="openDeleteModal('${r.id}')"><i class="fas fa-trash"></i></button>
      </td>` : '';
    return `
    <tr class="${rowClass}">
      <td style="color:var(--accent); font-weight:500;">${formatDate(r.date)}</td>
      <td style="color:var(--accent); font-weight:500;">${r.time || '--'}</td>
      <td><b style="color:var(--text-primary); font-size:14px;">${r.vehicle?.plate || '--'}</b></td>
      <td style="color:var(--accent); font-weight:500;">${r.vehicle?.brand || '--'}</td>
      <td style="color:var(--accent); font-weight:500;">${r.driver?.name || '--'}</td>
      <td style="color:var(--accent); font-weight:500;">${r.destination || '--'}</td>
      <td style="font-family:'JetBrains Mono',monospace; color:var(--text-primary); font-weight:600;">${Number(r.km).toLocaleString('pt-AO').replace(/,/g, ' ')}</td>
      <td style="font-family:'JetBrains Mono',monospace; color:var(--accent); font-weight:600;">${cons}</td>
      <td style="font-family:'JetBrains Mono',monospace; color:var(--accent); font-weight:600;">${formatAOA(r.valueAoa)}</td>
      <td><span class="badge ${badgeClass}" style="display:inline-flex; align-items:center; gap:5px;"><i class="fas fa-circle" style="font-size:6px;"></i> ${label}</span></td>
      ${acoes}
    </tr>`;
  }).join('');

  document.getElementById('acoes-header').style.display = canEdit ? '' : 'none';
  renderPagination('historico-paginacao', _page, totalPages, (p) => { _page = p; loadHistorico(); });
}

// ── Edit Modal ────────────────────────────────────────────────────────────────
let _editId = null;
async function openEditModal(id) {
  _editId = id;
  const res = await api.get('/fuel', { page: 1, limit: 1000 }).catch(() => ({data:[]}));
  const r = (res.data || []).find(x => x.id === id);
  if (!r) return;
  document.getElementById('edit-data').value    = r.date?.split('T')[0] || '';
  document.getElementById('edit-hora').value    = r.time || '';
  document.getElementById('edit-km').value      = r.km || '';
  document.getElementById('edit-litros').value  = r.liters || '';
  document.getElementById('edit-valor').value   = r.valueAoa || '';
  document.getElementById('edit-destino').value = r.destination || '';
  document.getElementById('edit-motivo').value  = '';
  document.getElementById('editModal').style.display = 'flex';
}
function closeEditModal() { document.getElementById('editModal').style.display = 'none'; }

async function salvarEdicao() {
  const body = {
    date:      document.getElementById('edit-data').value,
    time:      document.getElementById('edit-hora').value,
    km:        parseFloat(document.getElementById('edit-km').value),
    liters:    parseFloat(document.getElementById('edit-litros').value),
    valueAoa:  parseFloat(document.getElementById('edit-valor').value),
    destination: document.getElementById('edit-destino').value,
    editReason: document.getElementById('edit-motivo').value,
  };
  try {
    await api.put(`/fuel/${_editId}`, body);
    showToast('Registo actualizado.', 'success');
    closeEditModal();
    loadHistorico();
  } catch (err) { showToast(err.message, 'error'); }
}

// ── Delete Modal ──────────────────────────────────────────────────────────────
let _deleteId = null;
function openDeleteModal(id) {
  _deleteId = id;
  document.getElementById('deleteModal').style.display = 'flex';
}
async function confirmarExclusao() {
  try {
    await api.delete(`/fuel/${_deleteId}`);
    showToast('Registo movido para a lixeira.', 'warning');
    document.getElementById('deleteModal').style.display = 'none';
    loadHistorico();
  } catch (err) { showToast(err.message, 'error'); }
}

// ── Export CSV ────────────────────────────────────────────────────────────────
async function exportarCSV() {
  const res = await api.get('/fuel', { limit: 10000 }).catch(() => ({data:[]}));
  const rows = res.data || [];
  const header = ['Data','Hora','Viatura','Marca','Motorista','Destino','Km','L/100km','AOA','Status'];
  const lines  = rows.map(r => [
    formatDate(r.date), r.time||'', r.vehicle?.plate||'', r.vehicle?.brand||'',
    r.driver?.name||'', r.destination||'', r.km, r.consumption?.toFixed(1)||'', r.valueAoa, r.status
  ]);
  const csv = [header, ...lines].map(l => l.join(';')).join('\n');
  const blob = new Blob(['\uFEFF'+csv], {type:'text/csv;charset=utf-8'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `historico_${new Date().toISOString().slice(0,10)}.csv`;
  a.click();
}

window.onPlacaChange = onPlacaChange;
window.calcPreco = calcPreco;
window.calcEditPreco = calcEditPreco;
window.salvar = salvar;
window.loadHistorico = loadHistorico;
window.openEditModal = openEditModal;
window.closeEditModal = closeEditModal;
window.salvarEdicao = salvarEdicao;
window.openDeleteModal = openDeleteModal;
window.confirmarExclusao = confirmarExclusao;
window.exportarCSV = exportarCSV;
