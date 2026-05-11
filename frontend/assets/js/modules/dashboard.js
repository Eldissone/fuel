/**
 * dashboard.js — Lógica do Painel Geral
 */

let _period = 'mes';
let chartTrend, chartStatus, chartDrivers;

// ── Init ──────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  requireAuth();
  renderUserInfo();
  applyNavPermissions();
  loadDashboard();
});

function setPeriod(p, btn) {
  _period = p;
  document.querySelectorAll('.dash-filter-bar .btn').forEach(b => {
    b.className = b.className.replace('btn-primary', 'btn-ghost');
  });
  if (btn) { btn.className = btn.className.replace('btn-ghost', 'btn-primary'); }

  const customDates = document.getElementById('custom-dates');
  if (p === 'personalizado') {
    customDates.style.display = 'flex';
  } else {
    customDates.style.display = 'none';
    loadDashboard();
  }
}

async function loadDashboard() {
  const params = { period: _period };
  if (_period === 'personalizado') {
    params.startDate = document.getElementById('dash-ini').value;
    params.endDate   = document.getElementById('dash-fim').value;
    if (!params.startDate || !params.endDate) return;
  }

  try {
    const res  = await api.get('/fuel/stats', params);
    const data = res.data;
    renderStats(data);
    renderCharts(data);
    renderRankCards(data.topDrivers || []);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ── Stats ─────────────────────────────────────────────────────────────────────
function renderStats(data) {
  document.getElementById('stat-gasto').innerHTML =
    `${Number(data.totalGasto||0).toLocaleString('pt-AO',{maximumFractionDigits:0})} <small>AOA</small>`;
  document.getElementById('stat-desvios').textContent = data.desvios || 0;
  document.getElementById('stat-media').innerHTML =
    data.avgConsumption
      ? `${Number(data.avgConsumption).toFixed(1)} <small>L/100</small>`
      : `-- <small>L/100</small>`;
  document.getElementById('stat-total').textContent = data.totalRecords || 0;
}

// ── Charts ────────────────────────────────────────────────────────────────────
function renderCharts(data) {
  const isDark  = document.documentElement.classList.contains('dark');
  const grid    = isDark ? '#1e293b' : '#e2e8f0';
  const txtCol  = isDark ? '#94a3b8' : '#475569';

  // Trend chart
  const trend = data.trend || {};
  const months = Object.keys(trend).sort();
  const gastos = months.map(m => trend[m].gasto);

  if (chartTrend) chartTrend.destroy();
  chartTrend = new Chart(document.getElementById('chartTrend'), {
    type: 'line',
    data: {
      labels: months.map(m => { const [y,mo]=m.split('-'); return `${mo}/${y}`; }),
      datasets: [{
        label: 'Gasto (AOA)',
        data: gastos,
        borderColor: '#ea580c',
        backgroundColor: 'rgba(234,88,12,0.08)',
        fill: true,
        tension: 0.4,
        pointRadius: 4,
        pointBackgroundColor: '#ea580c',
      }],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { color: grid }, ticks: { color: txtCol, font: { size: 11 } } },
        y: { grid: { color: grid }, ticks: { color: txtCol, font: { size: 11 }, callback: v => (v/1000).toFixed(0)+'K' } },
      },
    },
  });

  // Status donut
  const statusCounts = { OK: 0, ALTO: 0, CRITICO: 0, ROUBO: 0, PRIMEIRO: 0 };
  // Nota: precisamos de uma chamada extra ou usar os registos — usaremos topDrivers para status aproximado
  // Por ora mostramos totais do período
  const statuses = ['OK','ALTO','CRITICO','ROUBO'];
  if (chartStatus) chartStatus.destroy();
  chartStatus = new Chart(document.getElementById('chartStatus'), {
    type: 'doughnut',
    data: {
      labels: ['OK','ALTO','CRÍTICO','ROUBO'],
      datasets: [{
        data: [1, 1, 1, 1], // placeholder até termos dados por status
        backgroundColor: ['#059669','#d97706','#dc2626','#18181b'],
        borderWidth: 0,
      }],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { position: 'bottom', labels: { color: txtCol, font: { size: 11 } } } },
      cutout: '68%',
    },
  });

  // Top drivers bar
  const top = (data.topDrivers || []).slice(0, 10);
  if (chartDrivers) chartDrivers.destroy();
  chartDrivers = new Chart(document.getElementById('chartDrivers'), {
    type: 'bar',
    data: {
      labels: top.map(d => d.name.split(' ').slice(0,2).join(' ')),
      datasets: [{
        label: 'L/100km',
        data: top.map(d => d.avg?.toFixed(1)),
        backgroundColor: top.map(d =>
          d.avg > 88 ? '#18181b' : d.avg > 68 ? '#dc2626' : d.avg > 55 ? '#d97706' : '#059669'
        ),
        borderRadius: 6,
      }],
    },
    options: {
      indexAxis: 'y',
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { color: grid }, ticks: { color: txtCol, font: { size: 11 } } },
        y: { grid: { color: 'transparent' }, ticks: { color: txtCol, font: { size: 11 } } },
      },
    },
  });
}

// ── Rank cards ────────────────────────────────────────────────────────────────
function renderRankCards(drivers) {
  const el = document.getElementById('rankMotoristas');
  document.getElementById('rank-count').textContent = `${drivers.length} motoristas`;

  if (!drivers.length) {
    el.innerHTML = '<div class="empty-state" style="grid-column:1/-1"><i class="fas fa-check-circle"></i><p>Sem alertas no período.</p></div>';
    return;
  }

  const colors = ['#18181b','#dc2626','#d97706','#ea580c','#7c3aed','#0891b2','#475569','#64748b','#6b7280','#9ca3af'];
  el.innerHTML = drivers.map((d, i) => {
    const avg = d.avg?.toFixed(1) || '--';
    const status = d.avg > 88 ? 'ROUBO' : d.avg > 68 ? 'CRITICO' : d.avg > 55 ? 'ALTO' : 'OK';
    const statusClass = { ROUBO:'badge-roubo', CRITICO:'badge-critico', ALTO:'badge-alto', OK:'badge-ok' }[status];
    const barClass = status === 'ROUBO' || status === 'CRITICO' ? 'critical' : status === 'ALTO' ? 'warning' : 'ok';
    const barW = Math.min(100, (d.avg / 120) * 100).toFixed(0);

    return `
    <div style="background:var(--bg-card);border:1px solid var(--border);border-radius:var(--radius);overflow:hidden;transition:transform .2s,box-shadow .2s;" onmouseover="this.style.transform='translateY(-2px)';this.style.boxShadow='var(--shadow-md)'" onmouseout="this.style.transform='';this.style.boxShadow=''">
      <div style="display:flex;align-items:center;gap:12px;padding:14px 16px;background:var(--bg-card-alt);border-bottom:1px solid var(--border);">
        <div style="width:32px;height:32px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;color:white;background:${colors[i]||'#6b7280'};">${i+1}</div>
        <div style="flex:1;font-size:14px;font-weight:700;color:var(--text-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${d.name}</div>
        <span class="badge ${statusClass}">${status}</span>
      </div>
      <div style="padding:12px 16px;">
        <div style="display:flex;justify-content:space-between;margin-bottom:8px;">
          <span style="font-size:11px;color:var(--text-muted);text-transform:uppercase;letter-spacing:.6px;">Consumo Médio</span>
          <span style="font-family:'JetBrains Mono',monospace;font-size:13px;font-weight:700;color:${status==='OK'?'var(--success)':status==='ALTO'?'var(--warning)':'var(--danger)'};">${avg} L/100</span>
        </div>
        <div style="display:flex;justify-content:space-between;margin-bottom:8px;">
          <span style="font-size:11px;color:var(--text-muted);text-transform:uppercase;letter-spacing:.6px;">Desvios</span>
          <span style="font-family:'JetBrains Mono',monospace;font-size:13px;font-weight:700;">${d.desvios || 0}</span>
        </div>
        <div style="height:5px;background:var(--border);border-radius:3px;overflow:hidden;margin-top:8px;">
          <div style="height:100%;border-radius:3px;width:${barW}%;background:${barClass==='critical'?'linear-gradient(90deg,#dc2626,#ef4444)':barClass==='warning'?'linear-gradient(90deg,#d97706,#f59e0b)':'linear-gradient(90deg,#059669,#10b981)'}"></div>
        </div>
      </div>
    </div>`;
  }).join('');
}
