/**
 * Formata um número AOA para exibição.
 */
function formatAOA(value) {
  return Number(value || 0).toLocaleString('pt-AO', { minimumFractionDigits: 0, maximumFractionDigits: 0 }) + ' AOA';
}

/**
 * Formata L/100km.
 */
function formatConsumption(value) {
  if (value == null) return '--';
  return Number(value).toFixed(1) + ' L/100km';
}

/**
 * Normaliza nome de motorista (Title Case).
 */
function normalizeDriverName(name) {
  if (!name) return '';
  return name
    .trim()
    .toLowerCase()
    .replace(/\b\w/g, c => c.toUpperCase());
}

/**
 * Normaliza destino (Title Case).
 */
function normalizeDestination(dest) {
  if (!dest) return '';
  return dest
    .trim()
    .toLowerCase()
    .replace(/\b\w/g, c => c.toUpperCase());
}

/**
 * Obtém período de datas a partir de um filtro string.
 */
function getPeriodDates(period) {
  const now = new Date();
  let startDate, endDate;

  endDate = new Date(now);
  endDate.setHours(23, 59, 59, 999);

  switch (period) {
    case '7d':
      startDate = new Date(now);
      startDate.setDate(now.getDate() - 7);
      break;
    case 'mes':
      startDate = new Date(now.getFullYear(), now.getMonth(), 1);
      break;
    case 'mes-anterior': {
      const m = now.getMonth() === 0 ? 11 : now.getMonth() - 1;
      const y = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
      startDate = new Date(y, m, 1);
      endDate = new Date(y, m + 1, 0, 23, 59, 59, 999);
      break;
    }
    case 'trimestre':
      startDate = new Date(now);
      startDate.setMonth(now.getMonth() - 3);
      break;
    case 'semestre':
      startDate = new Date(now);
      startDate.setMonth(now.getMonth() - 6);
      break;
    case 'ano':
      startDate = new Date(now.getFullYear(), 0, 1);
      break;
    case 'tudo':
    default:
      startDate = new Date('2000-01-01');
      break;
  }

  startDate.setHours(0, 0, 0, 0);
  return { startDate, endDate };
}

module.exports = { formatAOA, formatConsumption, normalizeDriverName, normalizeDestination, getPeriodDates };
