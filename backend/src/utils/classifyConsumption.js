const { METAS_MARCA, ROTAS_ESPECIAIS_DEFAULT, FUEL_PRICE, LIMIAR_PREJUIZO_AOA } = require('../config/constants');
const prisma = require('../config/database');

/**
 * Obtém os limiares de consumo para uma marca e destino específicos.
 * Suporta override dinâmico via BD (BrandTarget + SpecialRoute).
 */
async function getLimiares(brand, destination, { brandTargets, specialRoutes } = {}) {
  // Usar cache passado por parâmetro ou buscar da BD
  let targets = brandTargets;
  let specials = specialRoutes;

  if (!targets) {
    const rows = await prisma.brandTarget.findMany();
    targets = {};
    rows.forEach(r => { targets[r.brand.toUpperCase()] = r; });
  }

  if (!specials) {
    specials = await prisma.specialRoute.findMany({ where: { active: true } });
  }

  const brandKey = (brand || '').toUpperCase();
  const cfg = targets[brandKey] || METAS_MARCA[brandKey] || METAS_MARCA['_default'];

  const dest = (destination || '').toLowerCase();
  const specialRoute = specials.find(s => dest.includes(s.keyword.toLowerCase()));

  if (specialRoute) {
    const f = specialRoute.factor;
    return {
      meta:       cfg.meta       * f,
      limOK:      cfg.limOK      * f,
      limCritico: cfg.limCritico * f,
      limRoubo:   cfg.limRoubo   * f,
      especial:   true,
    };
  }

  return {
    meta:       cfg.meta,
    limOK:      cfg.limOK,
    limCritico: cfg.limCritico,
    limRoubo:   cfg.limRoubo,
    especial:   false,
  };
}

/**
 * Classifica o consumo (L/100km) dado marca e destino.
 * Retorna { status, lim, prejudice }
 */
async function classifyConsumption(l100, brand, destination, opts = {}) {
  const lim = await getLimiares(brand, destination, opts);
  const v = Number(l100);

  let status;
  if (lim.especial) {
    if (v > lim.limRoubo)       status = 'PEDREIRA-ROUBO';
    else if (v > lim.limCritico) status = 'PEDREIRA-CRITICO';
    else if (v > lim.limOK)      status = 'PEDREIRA-ALTO';
    else                          status = 'PEDREIRA-OK';
  } else {
    if (v > lim.limRoubo)       status = 'ROUBO';
    else if (v > lim.limCritico) status = 'CRITICO';
    else if (v > lim.limOK)      status = 'ALTO';
    else                          status = 'OK';
  }

  // Calcular prejuízo estimado
  const excessLper100 = Math.max(0, v - lim.meta);
  const prejudicePerKm = (excessLper100 / 100) * FUEL_PRICE;
  const prejudice = prejudicePerKm > LIMIAR_PREJUIZO_AOA ? prejudicePerKm : 0;

  return { status, lim, prejudice };
}

/**
 * Versão síncrona (sem BD) para uso no seed e utils frontend.
 */
function classifyConsumptionSync(l100, brand, destination, { brandTargets = {}, specialRoutes = [] } = {}) {
  const brandKey = (brand || '').toUpperCase();
  const cfg = brandTargets[brandKey] || METAS_MARCA[brandKey] || METAS_MARCA['_default'];

  const dest = (destination || '').toLowerCase();
  const specialRoute = specialRoutes.find(s => dest.includes(s.keyword.toLowerCase()));

  let lim;
  if (specialRoute) {
    const f = specialRoute.factor;
    lim = { meta: cfg.meta * f, limOK: cfg.limOK * f, limCritico: cfg.limCritico * f, limRoubo: cfg.limRoubo * f, especial: true };
  } else {
    lim = { ...cfg, especial: false };
  }

  const v = Number(l100);
  let status;
  if (lim.especial) {
    if (v > lim.limRoubo)       status = 'PEDREIRA-ROUBO';
    else if (v > lim.limCritico) status = 'PEDREIRA-CRITICO';
    else if (v > lim.limOK)      status = 'PEDREIRA-ALTO';
    else                          status = 'PEDREIRA-OK';
  } else {
    if (v > lim.limRoubo)       status = 'ROUBO';
    else if (v > lim.limCritico) status = 'CRITICO';
    else if (v > lim.limOK)      status = 'ALTO';
    else                          status = 'OK';
  }

  const excessLper100 = Math.max(0, v - lim.meta);
  const prejudicePerKm = (excessLper100 / 100) * FUEL_PRICE;
  const prejudice = prejudicePerKm > LIMIAR_PREJUIZO_AOA ? prejudicePerKm : 0;

  return { status, lim, prejudice };
}

module.exports = { getLimiares, classifyConsumption, classifyConsumptionSync };
