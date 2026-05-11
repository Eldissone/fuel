/**
 * reports.js — Geração de relatórios PDF/Excel/CSV
 */
let _reportData = null;
let _selectedType = 'executivo';

document.addEventListener('DOMContentLoaded', () => {
  requireAuth();
  renderUserInfo();
  applyNavPermissions();
  initDates();
});

function initDates() {
  const now = new Date();
  // Primeiro dia do mês atual
  const first = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
  // Hoje
  const last  = now.toISOString().split('T')[0];
  
  const iniEl = document.getElementById('rep-ini');
  const fimEl = document.getElementById('rep-fim');
  if (iniEl) iniEl.value = first;
  if (fimEl) fimEl.value = last;
}

function selectReportType(type, el) {
  _selectedType = type;
  document.querySelectorAll('.report-type-card').forEach(c => c.classList.remove('selected'));
  el.classList.add('selected');
}

async function gerarRelatorio() {
  const ini = document.getElementById('rep-ini').value;
  const fim = document.getElementById('rep-fim').value;
  
  if (!ini || !fim) { showToast('Selecione um intervalo de datas.', 'warning'); return; }

  const body = {
    type:      _selectedType,
    startDate: ini,
    endDate:   fim,
    motorista: document.getElementById('rep-motorista')?.value || '',
    viatura:   document.getElementById('rep-viatura')?.value  || '',
    marca:     document.getElementById('rep-marca')?.value    || '',
    gravidade: document.getElementById('rep-gravidade')?.value || 'todos',
  };

  const btn = document.getElementById('btn-gerar');
  btn.disabled = true;
  const originalHtml = btn.innerHTML;
  btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> A gerar...';

  try {
    const res  = await api.post('/reports/generate', body);
    _reportData = res.data;
    
    renderReportPreview(_reportData);
    
    const exportSection = document.getElementById('export-section');
    if (exportSection) {
      exportSection.style.display = 'block';
      exportSection.scrollIntoView({ behavior: 'smooth' });
    }
    
    showToast('Relatório gerado com sucesso!', 'success');
  } catch (err) {
    showToast(err.message || 'Erro ao gerar relatório', 'error');
  } finally {
    btn.disabled = false;
    btn.innerHTML = originalHtml;
  }
}

function renderReportPreview(data) {
  // KPIs
  const gastoEl = document.getElementById('rep-total-gasto');
  const litrosEl = document.getElementById('rep-total-litros');
  const prejEl = document.getElementById('rep-total-prej');
  const desviosEl = document.getElementById('rep-total-desvios');

  if (gastoEl) gastoEl.textContent = formatAOA(data.totalGasto || 0);
  if (litrosEl) litrosEl.textContent = (data.totalLitros || 0).toLocaleString() + ' L';
  if (prejEl) prejEl.textContent = formatAOA(data.totalPrejuizo || 0);
  if (desviosEl) desviosEl.textContent = data.desvios || 0;

  const tbody = document.getElementById('rep-tbody');
  if (!tbody) return;

  const records = data.records || [];
  if (!records.length) {
    tbody.innerHTML = '<tr><td colspan="9"><div class="empty-state"><i class="fas fa-inbox"></i><p>Nenhum registo encontrado para os filtros aplicados.</p></div></td></tr>';
    return;
  }

  // Preview limitado a 100 para performance
  const previewRows = records.slice(0, 100);
  
  tbody.innerHTML = previewRows.map(r => {
    const cls = classifyConsumption(r.consumption, r.vehicle?.brand, r.destination);
    const bc = getBadgeClass(cls.status, r.isEdited);
    
    return `
      <tr class="${getRowClass(cls.status, r.isEdited)}">
        <td>${formatDate(r.date)}</td>
        <td><b>${r.vehicle?.plate || '--'}</b></td>
        <td>${r.vehicle?.brand || '--'}</td>
        <td>${r.driver?.name || '--'}</td>
        <td><small>${r.destination || '--'}</small></td>
        <td style="font-family:'JetBrains Mono', monospace; font-weight:700">${r.consumption?.toFixed(1) || '--'}</td>
        <td style="font-family:'JetBrains Mono', monospace">${formatAOA(r.valueAoa)}</td>
        <td style="font-family:'JetBrains Mono', monospace; color:var(--danger)">${formatAOA(r.prejudice || 0)}</td>
        <td><span class="badge ${bc}">${cls.status}</span></td>
      </tr>
    `;
  }).join('');
}

function exportarCSV() {
  if (!_reportData || !_reportData.records) return;
  
  const records = _reportData.records;
  const header = ['Data', 'Viatura', 'Marca', 'Motorista', 'Destino', 'Consumo (L/100km)', 'Gasto (AOA)', 'Prejuizo (AOA)', 'Status'];
  
  const csvRows = [
    header.join(';'),
    ...records.map(r => [
      formatDate(r.date),
      r.vehicle?.plate || '',
      r.vehicle?.brand || '',
      r.driver?.name || '',
      r.destination || '',
      r.consumption?.toFixed(2) || '0',
      r.valueAoa,
      r.prejudice || 0,
      r.status
    ].join(';'))
  ];

  const csvContent = "\uFEFF" + csvRows.join("\n");
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", `relatorio_${_selectedType}_${new Date().toISOString().split('T')[0]}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function exportarExcel() {
  if (!_reportData || !_reportData.records) return;
  if (typeof XLSX === 'undefined') {
    showToast('Biblioteca de Excel não carregada.', 'error');
    return;
  }

  const records = _reportData.records;
  const data = records.map(r => ({
    'Data': formatDate(r.date),
    'Viatura': r.vehicle?.plate || '',
    'Marca': r.vehicle?.brand || '',
    'Motorista': r.driver?.name || '',
    'Destino': r.destination || '',
    'Consumo (L/100km)': r.consumption || 0,
    'Gasto (AOA)': r.valueAoa,
    'Prejuízo (AOA)': r.prejudice || 0,
    'Status': r.status
  }));

  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Relatório");
  
  XLSX.writeFile(wb, `relatorio_${_selectedType}_${new Date().toISOString().split('T')[0]}.xlsx`);
}

// Global exposure
window.gerarRelatorio = gerarRelatorio;
window.selectReportType = selectReportType;
window.exportarCSV = exportarCSV;
window.exportarExcel = exportarExcel;
