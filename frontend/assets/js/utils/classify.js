/**
 * classify.js — Espelho client-side da lógica de classificação do backend.
 * Usado para colorir tabelas e calcular status sem chamar a API.
 */

const METAS_MARCA = {
  VOLVO:    { meta: 52, limOK: 55, limCritico: 68, limRoubo: 88 },
  MAN:      { meta: 54, limOK: 58, limCritico: 72, limRoubo: 92 },
  SINOTRUK: { meta: 60, limOK: 65, limCritico: 80, limRoubo: 100 },
  SHACKMAN: { meta: 62, limOK: 68, limCritico: 82, limRoubo: 102 },
  _default: { meta: 55, limOK: 60, limCritico: 75, limRoubo: 95 },
};

const FUEL_PRICE = 400;
const LIMIAR_PREJUIZO = 60;

function getLimiares(brand, destination, specialRoutes = []) {
  const b = (brand || '').toUpperCase();
  const cfg = METAS_MARCA[b] || METAS_MARCA['_default'];
  const dest = (destination || '').toLowerCase();
  const special = specialRoutes.find(s => dest.includes(s.keyword.toLowerCase()));
  if (special) {
    const f = special.factor || 1.3;
    return { meta: cfg.meta*f, limOK: cfg.limOK*f, limCritico: cfg.limCritico*f, limRoubo: cfg.limRoubo*f, especial: true };
  }
  return { ...cfg, especial: false };
}

function classifyConsumption(l100, brand, destination, specialRoutes = []) {
  const lim = getLimiares(brand, destination, specialRoutes);
  const v = Number(l100);
  let status;
  if (lim.especial) {
    if (v > lim.limRoubo)        status = 'PEDREIRA-ROUBO';
    else if (v > lim.limCritico) status = 'PEDREIRA-CRITICO';
    else if (v > lim.limOK)      status = 'PEDREIRA-ALTO';
    else                          status = 'PEDREIRA-OK';
  } else {
    if (v > lim.limRoubo)        status = 'ROUBO';
    else if (v > lim.limCritico) status = 'CRITICO';
    else if (v > lim.limOK)      status = 'ALTO';
    else                          status = 'OK';
  }
  const excess = Math.max(0, v - lim.meta);
  const prejudice = (excess / 100) * FUEL_PRICE;
  return { status, prejudice: prejudice > LIMIAR_PREJUIZO ? prejudice : 0, lim };
}

function getBadgeClass(status, isEdited) {
  if (isEdited) return 'badge-editado';
  const map = {
    'ROUBO':'badge-roubo','CRITICO':'badge-critico','ALTO':'badge-alto',
    'OK':'badge-ok','PRIMEIRO':'badge-primeiro',
    'PEDREIRA-OK':'badge-pedreira-ok','PEDREIRA-ALTO':'badge-pedreira-alto',
    'PEDREIRA-CRITICO':'badge-pedreira-critico','PEDREIRA-ROUBO':'badge-pedreira-roubo',
  };
  return map[status] || 'badge-ok';
}

function getRowClass(status, isEdited) {
  if (isEdited) return 'row-editado';
  if (status === 'ROUBO')   return 'row-roubo';
  if (status === 'CRITICO') return 'row-critico';
  if (status === 'PRIMEIRO') return 'row-primeiro';
  if ((status || '').startsWith('PEDREIRA')) return 'row-pedreira';
  return '';
}

function isDesvioReal(status) {
  return ['ROUBO','CRITICO','ALTO'].includes(status);
}

function formatAOA(v) {
  return Number(v||0).toLocaleString('pt-AO',{maximumFractionDigits:0}) + ' AOA';
}
function formatL100(v) {
  if (v == null) return '--';
  return Number(v).toFixed(1) + ' L/100';
}
function formatDate(d) {
  if (!d) return '--';
  return new Date(d).toLocaleDateString('pt-PT');
}

// Debounce helper
function debounce(fn, ms) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

// Paginação helper
function renderPagination(containerId, page, totalPages, onPage) {
  const el = document.getElementById(containerId);
  if (!el) return;
  if (totalPages <= 1) { el.innerHTML = ''; return; }
  let html = '<div style="display:flex;gap:6px;justify-content:center;padding:14px 0;">';
  for (let i = 1; i <= totalPages; i++) {
    html += `<button onclick="(${onPage.toString()})(${i})" class="btn btn-sm ${i===page?'btn-primary':'btn-ghost'}">${i}</button>`;
  }
  html += '</div>';
  el.innerHTML = html;
}

window.METAS_MARCA = METAS_MARCA;
window.getLimiares = getLimiares;
window.classifyConsumption = classifyConsumption;
window.getBadgeClass = getBadgeClass;
window.getRowClass   = getRowClass;
window.isDesvioReal  = isDesvioReal;
window.formatAOA     = formatAOA;
window.formatL100    = formatL100;
window.formatDate    = formatDate;
window.debounce      = debounce;
window.renderPagination = renderPagination;
