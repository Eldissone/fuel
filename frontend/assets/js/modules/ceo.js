let _ceoChartGasto, _ceoChartBrand;

document.addEventListener('DOMContentLoaded', () => {
  requireAuth();
  renderUserInfo();
  applyNavPermissions();
  loadCEO('mes');
});

async function loadCEO(period) {
  // Update UI buttons
  document.querySelectorAll('.ceo-period-btn').forEach(b => {
    b.className = b.className.replace('btn-primary', 'btn-ghost');
  });
  const btn = document.getElementById(`ceo-btn-${period}`);
  if (btn) btn.className = btn.className.replace('btn-ghost', 'btn-primary');

  try {
    const res = await api.get('/reports/ceo', { period });
    const data = res.data;
    renderCEOStats(data);
    renderCEOCharts(data);
    renderCEORanking(data.ranking || []);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function renderCEOStats(data) {
  document.getElementById('ceo-gasto').innerHTML = `${Number(data.totalGasto || 0).toLocaleString('pt-AO', { maximumFractionDigits: 0 })} <small>AOA</small>`;
  document.getElementById('ceo-litros').innerHTML = `${Number(data.totalLitros || 0).toFixed(0)} <small>L</small>`;
  document.getElementById('ceo-media').innerHTML = `${Number(data.avg || 0).toFixed(1)} <small>L/100</small>`;
  document.getElementById('ceo-prejuizo').innerHTML = `${Number(data.totalPrejuizo || 0).toLocaleString('pt-AO', { maximumFractionDigits: 0 })} <small>AOA</small>`;

  const devEl = document.getElementById('ceo-desvio-meta');
  if (devEl) {
    const dev = data.desvioVsMeta || 0;
    devEl.innerHTML = `<i class="fas fa-${dev > 0 ? 'arrow-up' : 'arrow-down'}"></i> ${Math.abs(dev).toFixed(1)}% <small>vs meta</small>`;
    devEl.style.color = dev > 0 ? 'var(--danger)' : 'var(--success)';
  }
}

function renderCEOCharts(data) {
  const isDark = document.documentElement.classList.contains('dark');
  const grid = isDark ? '#1e293b' : '#e2e8f0';
  const txt = isDark ? '#94a3b8' : '#475569';

  // Operacional Chart
  const months = Object.keys(data.monthMap || {}).sort();
  const gastos = months.map(m => (data.monthMap[m]?.gasto || 0));

  if (_ceoChartGasto) _ceoChartGasto.destroy();
  _ceoChartGasto = new Chart(document.getElementById('ceoChartGasto'), {
    type: 'bar',
    data: {
      labels: months.map(m => { const [y, mo] = m.split('-'); return `${mo}/${y}`; }),
      datasets: [{
        label: 'Gasto (AOA)',
        data: gastos,
        backgroundColor: 'rgba(234,88,12,0.7)',
        borderRadius: 6
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { color: grid }, ticks: { color: txt, font: { size: 11 } } },
        y: { grid: { color: grid }, ticks: { color: txt, font: { size: 11 }, callback: v => (v / 1000).toFixed(0) + 'K' } }
      }
    }
  });

  // Brand Chart
  const brands = Object.keys(data.brandMap || {});
  const litros = brands.map(b => data.brandMap[b]);
  const colors = ['#ea580c', '#0d9488', '#2563eb', '#7c3aed', '#dc2626'];

  if (_ceoChartBrand) _ceoChartBrand.destroy();
  _ceoChartBrand = new Chart(document.getElementById('ceoChartBrand'), {
    type: 'doughnut',
    data: {
      labels: brands,
      datasets: [{ data: litros, backgroundColor: colors.slice(0, brands.length), borderWidth: 0 }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '70%',
      plugins: { legend: { position: 'bottom', labels: { color: txt, font: { size: 11 }, padding: 20 } } }
    }
  });
}

function renderCEORanking(ranking) {
  const tbody = document.getElementById('ceo-tbody');
  if (!tbody) return;

  if (!ranking.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="text-center">Nenhum dado de performance disponível.</td></tr>';
    return;
  }

  tbody.innerHTML = ranking.map((r, i) => {
    const statusClass = r.avg > 88 ? 'badge-roubo' : r.avg > 68 ? 'badge-critico' : r.avg > 55 ? 'badge-alto' : 'badge-ok';
    const statusLabel = r.avg > 88 ? 'ROUBO' : r.avg > 68 ? 'CRÍTICO' : r.avg > 55 ? 'ALTO' : 'OK';

    return `
      <tr>
        <td style="font-weight:700;color:var(--text-muted)">#${i + 1}</td>
        <td><b>${r.name}</b></td>
        <td>${r.totalRecords || 0}</td>
        <td style="font-family:'JetBrains Mono'">${r.avg?.toFixed(1)} <small>L/100</small></td>
        <td style="font-family:'JetBrains Mono';color:var(--danger)">${formatAOA(r.totalPrejudice)}</td>
        <td><span class="badge ${statusClass}">${statusLabel}</span></td>
      </tr>
    `;
  }).join('');
}

window.loadCEO = loadCEO;
