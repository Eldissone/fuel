/**
 * analysis.js — Exploração detalhada de métricas
 */

let _chartEvolution, _chartBrand;

document.addEventListener('DOMContentLoaded', async () => {
  requireAuth();
  renderUserInfo();
  applyNavPermissions();
  
  // Carregar filtros (veículos e motoristas)
  await Promise.all([
    loadVehiclesFilter(),
    loadDriversFilter()
  ]);

  loadAnalysis();
});

async function loadVehiclesFilter() {
  const res = await api.get('/vehicles');
  const select = document.getElementById('filter-vehicle');
  if (!select) return;
  
  res.data.forEach(v => {
    const opt = document.createElement('option');
    opt.value = v.id;
    opt.textContent = `${v.plate} (${v.brand})`;
    select.appendChild(opt);
  });
}

async function loadDriversFilter() {
  const res = await api.get('/drivers');
  const select = document.getElementById('filter-driver');
  if (!select) return;

  res.data.forEach(d => {
    const opt = document.createElement('option');
    opt.value = d.id;
    opt.textContent = d.name;
    select.appendChild(opt);
  });
}

function toggleCustomDates() {
  const period = document.getElementById('filter-period').value;
  const box = document.getElementById('custom-dates-box');
  if (box) box.style.display = period === 'custom' ? 'grid' : 'none';
}

async function loadAnalysis() {
  const period = document.getElementById('filter-period').value;
  const vehicleId = document.getElementById('filter-vehicle').value;
  const driverId = document.getElementById('filter-driver').value;
  
  const params = { period };
  if (vehicleId) params.vehicleId = vehicleId;
  if (driverId)  params.driverId  = driverId;
  
  if (period === 'custom') {
    params.startDate = document.getElementById('filter-ini').value;
    params.endDate   = document.getElementById('filter-fim').value;
  }

  showLoading(true);
  try {
    const res = await api.get('/reports/analysis', params);
    
    renderEvolutionChart(res.evolution || []);
    renderBrandChart(res.byBrand || []);
    renderTable(res.records || []);
    
  } catch (err) {
    showToast('Erro ao carregar análise', 'error');
  } finally {
    showLoading(false);
  }
}

function renderEvolutionChart(data) {
  const canvas = document.getElementById('chartEvolution');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (_chartEvolution) _chartEvolution.destroy();

  _chartEvolution = new Chart(ctx, {
    type: 'line',
    data: {
      labels: data.map(d => d.label),
      datasets: [{
        label: 'Consumo Médio (L/100km)',
        data: data.map(d => d.avg),
        borderColor: '#ea580c',
        backgroundColor: 'rgba(234, 88, 12, 0.1)',
        fill: true,
        tension: 0.4,
        pointRadius: 4,
        pointHoverRadius: 6
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { 
        legend: { display: false },
        tooltip: {
          backgroundColor: '#0f172a',
          titleFont: { size: 13, family: 'Outfit' },
          bodyFont: { size: 12 },
          padding: 10,
          displayColors: false,
          callbacks: {
            label: (ctx) => `Consumo: ${ctx.raw} L/100km`
          }
        }
      },
      scales: { 
        y: { 
          beginAtZero: false, 
          grid: { color: 'rgba(255,255,255,0.05)' },
          ticks: { color: 'rgba(255,255,255,0.5)' }
        },
        x: {
          grid: { display: false },
          ticks: { color: 'rgba(255,255,255,0.5)' }
        }
      }
    }
  });
}

function renderBrandChart(data) {
  const canvas = document.getElementById('chartBrand');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (_chartBrand) _chartBrand.destroy();

  _chartBrand = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: data.map(d => d.brand),
      datasets: [{
        label: 'L/100km Médio',
        data: data.map(d => d.avg),
        backgroundColor: data.map((_, i) => {
          const colors = ['#0f172a', '#ea580c', '#0d9488', '#2563eb', '#8b5cf6'];
          return colors[i % colors.length];
        }),
        borderRadius: 6
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { 
        legend: { display: false },
        tooltip: { backgroundColor: '#0f172a' }
      },
      scales: {
        y: { 
          beginAtZero: true,
          grid: { color: 'rgba(255,255,255,0.05)' },
          ticks: { color: 'rgba(255,255,255,0.5)' }
        },
        x: {
          grid: { display: false },
          ticks: { color: 'rgba(255,255,255,0.5)' }
        }
      }
    }
  });
}

function renderTable(records) {
  const tbody = document.querySelector('#tableAnalysis tbody');
  if (!tbody) return;
  
  if (!records.length) {
    tbody.innerHTML = '<tr><td colspan="8"><div class="empty-state"><i class="fas fa-search"></i><p>Nenhum registo encontrado.</p></div></td></tr>';
    return;
  }

  tbody.innerHTML = records.map(r => {
    const cls = classifyConsumption(r.consumption, r.vehicle.brand, r.destination);
    const badgeClass = getBadgeClass(cls.status, r.isEdited);
    
    return `
      <tr>
        <td>${formatDate(r.date)}</td>
        <td><b style="color:var(--text-primary)">${r.vehicle.plate}</b></td>
        <td>${r.driver.name}</td>
        <td style="font-family:'JetBrains Mono'">${r.km.toLocaleString()}</td>
        <td style="font-family:'JetBrains Mono'">${r.liters.toLocaleString()} L</td>
        <td style="font-family:'JetBrains Mono'"><b>${r.consumption?.toFixed(1) || '--'}</b></td>
        <td>${formatAOA(r.valueAoa)}</td>
        <td><span class="badge ${badgeClass}">${cls.status}</span></td>
      </tr>
    `;
  }).join('');
}

function exportToCSV() {
  const table = document.getElementById('tableAnalysis');
  if (!table) return;
  
  let csv = [];
  const rows = table.querySelectorAll("tr");
  
  for (let i = 0; i < rows.length; i++) {
    let row = [], cols = rows[i].querySelectorAll("td, th");
    for (let j = 0; j < cols.length; j++) 
      row.push('"' + cols[j].innerText + '"');
    csv.push(row.join(","));
  }

  const csvFile = new Blob([csv.join("\n")], {type: "text/csv"});
  const downloadLink = document.createElement("a");
  downloadLink.download = "analise-consumo.csv";
  downloadLink.href = window.URL.createObjectURL(csvFile);
  downloadLink.style.display = "none";
  document.body.appendChild(downloadLink);
  downloadLink.click();
  showToast('Exportação concluída!', 'success');
}

function showLoading(show) {
  const btn = document.querySelector('button[onclick="loadAnalysis()"]');
  if (btn) {
    if (show) {
      btn.disabled = true;
      btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> A carregar...';
    } else {
      btn.disabled = false;
      btn.innerHTML = '<i class="fas fa-search"></i> Atualizar Análise';
    }
  }
}

// Global exposure
window.loadAnalysis = loadAnalysis;
window.toggleCustomDates = toggleCustomDates;
window.exportToCSV = exportToCSV;
