/**
 * investigation.js — Auditoria de desvios
 */
let _invData = null;
let _invSubtab = 'todos';

document.addEventListener('DOMContentLoaded', async () => {
  requireAuth();
  renderUserInfo();
  applyNavPermissions();
  loadInvestigation();
});

async function loadInvestigation() {
  const period = document.getElementById('inv-periodo')?.value || 'tudo';
  try {
    const res = await api.get('/fuel/investigation', { period });
    _invData = res.data;
    renderInvKPIs(_invData);
    renderSubtab(_invSubtab);
  } catch (err) { showToast(err.message, 'error'); }
}

function setInvSubtab(tab, btn) {
  _invSubtab = tab;
  document.querySelectorAll('.inv-subtab-btn').forEach(b => b.classList.remove('inv-subtab-active'));
  if (btn) btn.classList.add('inv-subtab-active');
  renderSubtab(tab);
}

function renderInvKPIs(data) {
  document.getElementById('inv-stat-desvios').textContent  = data.desvios?.length || 0;
  document.getElementById('inv-stat-perda').textContent    = formatAOA(data.perdaTotal || 0);
  document.getElementById('inv-stat-viaturas').textContent = data.totalVehicles || 0;
  document.getElementById('inv-stat-motoristas').textContent = data.totalDrivers || 0;
}

function renderSubtab(tab) {
  const container = document.getElementById('inv-content');
  if (!_invData) { container.innerHTML = '<div class="empty-state"><i class="fas fa-spinner fa-spin"></i><p>A carregar...</p></div>'; return; }

  switch(tab) {
    case 'todos':      renderTodosDesvios(_invData.desvios || []); break;
    case 'veiculo':    renderByGroup(_invData.byVehicle || [], 'Viatura', 'plate', 'brand'); break;
    case 'motorista':  renderByGroup(_invData.byDriver  || [], 'Motorista', 'name'); break;
    case 'rota':       renderByGroup(_invData.byRoute   || [], 'Rota/Destino', 'destination'); break;
    case 'padroes':    renderPadroes(_invData); break;
  }
}

function renderTodosDesvios(desvios) {
  const container = document.getElementById('inv-content');
  if (!desvios.length) { container.innerHTML = '<div class="empty-state"><i class="fas fa-check-circle"></i><p>Sem desvios no período.</p></div>'; return; }

  const user = getUser();
  const canJustify = ['admin','owner','relatorista'].includes(user?.role);

  container.innerHTML = `
  <div class="table-wrap">
    <div class="table-scroll">
      <table>
        <thead><tr>
          <th>Data</th><th>Viatura</th><th>Marca</th><th>Motorista</th><th>Destino</th>
          <th>L/100km</th><th>Prejuízo</th><th>Status</th>
          ${canJustify ? '<th>Ações</th>' : ''}
        </tr></thead>
        <tbody>
          ${desvios.map(r => {
            const bc = getBadgeClass(r.status, r.isEdited);
            const justified = r.isJustified ? '<span class="hash-badge"><i class="fas fa-check"></i> Justificado</span>' : '';
            const justBtn = canJustify && !r.isJustified ? `<button class="action-btn edit" onclick="openJustifyModal('${r.id}')"><i class="fas fa-comment"></i> Justificar</button>` : '';
            return `<tr class="${getRowClass(r.status, r.isEdited)}">
              <td>${formatDate(r.date)}</td>
              <td><b>${r.vehicle?.plate||'--'}</b></td>
              <td>${r.vehicle?.brand||'--'}</td>
              <td>${r.driver?.name||'--'}</td>
              <td>${r.destination||'--'}</td>
              <td style="font-family:'JetBrains Mono',monospace;font-weight:700">${formatL100(r.consumption)}</td>
              <td style="font-family:'JetBrains Mono',monospace;color:var(--danger)">${formatAOA(r.prejudice)}</td>
              <td><span class="badge ${bc}">${r.status}</span> ${justified}</td>
              ${canJustify ? `<td>${justBtn}</td>` : ''}
            </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>
  </div>`;
}

function renderByGroup(items, label, keyField, subField) {
  const container = document.getElementById('inv-content');
  if (!items.length) { container.innerHTML = '<div class="empty-state"><i class="fas fa-check-circle"></i><p>Sem dados.</p></div>'; return; }

  container.innerHTML = `
  <div class="rank-grid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:16px;">
    ${items.map((item, i) => {
      const val = item[keyField] || '--';
      const sub = subField ? item[subField] : '';
      const avg = item.avg?.toFixed(1) || '--';
      const status = item.avg > 88 ? 'ROUBO' : item.avg > 68 ? 'CRITICO' : item.avg > 55 ? 'ALTO' : 'OK';
      const bc = getBadgeClass(status);
      return `
      <div class="admin-card">
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:14px">
          <div style="width:32px;height:32px;border-radius:50%;background:var(--accent);display:flex;align-items:center;justify-content:center;color:white;font-weight:700;font-size:13px">${i+1}</div>
          <div>
            <div style="font-weight:700;font-size:15px">${val}</div>
            ${sub ? `<div style="font-size:11px;color:var(--text-muted)">${sub}</div>` : ''}
          </div>
          <span class="badge ${bc}" style="margin-left:auto">${status}</span>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;font-size:12px;text-align:center">
          <div style="background:var(--bg-page);border-radius:8px;padding:8px"><div style="color:var(--text-muted);margin-bottom:2px">Consumo</div><div style="font-weight:700;font-family:'JetBrains Mono',monospace">${avg}</div></div>
          <div style="background:var(--bg-page);border-radius:8px;padding:8px"><div style="color:var(--text-muted);margin-bottom:2px">Desvios</div><div style="font-weight:700;color:var(--danger)">${item.desvios||0}</div></div>
          <div style="background:var(--bg-page);border-radius:8px;padding:8px"><div style="color:var(--text-muted);margin-bottom:2px">Prejuízo</div><div style="font-weight:700;color:var(--danger);font-size:10px">${formatAOA(item.prejudice||0)}</div></div>
        </div>
      </div>`;
    }).join('')}
  </div>`;
}

function renderPadroes(data) {
  const container = document.getElementById('inv-content');
  const months = data.monthMap || {};
  const entries = Object.entries(months).sort(([a],[b]) => a.localeCompare(b));
  const max = Math.max(...Object.values(months), 1);

  container.innerHTML = `
  <div class="card" style="margin-bottom:0">
    <div class="card-title"><i class="fas fa-chart-bar"></i>Desvios por Mês</div>
    <div style="display:flex;flex-direction:column;gap:12px;margin-top:16px">
      ${entries.map(([m, count]) => {
        const [y, mo] = m.split('-');
        const pct = ((count/max)*100).toFixed(0);
        const color = count > 10 ? 'var(--danger)' : count > 5 ? 'var(--warning)' : 'var(--accent)';
        return `
        <div style="display:flex;align-items:center;gap:12px">
          <div style="width:60px;font-size:12px;color:var(--text-muted);text-align:right">${mo}/${y}</div>
          <div style="flex:1;height:28px;background:var(--border);border-radius:6px;overflow:hidden">
            <div style="height:100%;width:${pct}%;background:${color};border-radius:6px;display:flex;align-items:center;padding:0 10px;transition:width .5s ease">
              <span style="color:white;font-size:12px;font-weight:700">${count}</span>
            </div>
          </div>
        </div>`;
      }).join('')}
    </div>
  </div>`;
}

// ── Justify Modal ─────────────────────────────────────────────────────────────
let _justifyId = null;
function openJustifyModal(id) {
  _justifyId = id;
  document.getElementById('justifyModal').style.display = 'flex';
  document.getElementById('just-motive').value = '';
  document.getElementById('just-obs').value = '';
}
async function salvarJustificacao() {
  const motive = document.getElementById('just-motive').value.trim();
  const obs    = document.getElementById('just-obs').value.trim();
  if (!motive) { showToast('Motivo obrigatório.', 'error'); return; }
  try {
    await api.post(`/fuel/${_justifyId}/justify`, { motive, observation: obs });
    showToast('Desvio justificado.', 'success');
    document.getElementById('justifyModal').style.display = 'none';
    loadInvestigation();
  } catch (err) { showToast(err.message, 'error'); }
}

window.loadInvestigation = loadInvestigation;
window.setInvSubtab = setInvSubtab;
window.openJustifyModal = openJustifyModal;
window.salvarJustificacao = salvarJustificacao;
