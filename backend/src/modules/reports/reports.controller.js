const prisma = require('../../config/database');
const { getPeriodDates } = require('../../utils/formatters');

/**
 * Gera dados para qualquer tipo de relatório.
 * O frontend usa esses dados para montar o PDF/Excel.
 */
const generate = async (req, res, next) => {
  try {
    const {
      type = 'executivo', motorista, viatura, marca,
      startDate, endDate, gravidade = 'todos',
      statusList, consumoMin, consumoMax, prejuizoMin, limite = 0,
    } = req.body;

    const where = { deletedAt: null, isFirstRecord: false };

    if (motorista) where.driver  = { name: { contains: motorista, mode: 'insensitive' } };
    if (viatura)   where.vehicle = { plate: viatura.toUpperCase() };
    if (marca)     where.vehicle = { ...where.vehicle, brand: marca.toUpperCase() };
    if (startDate) { where.date = { ...where.date, gte: new Date(startDate) }; }
    if (endDate)   { where.date = { ...where.date, lte: new Date(endDate + 'T23:59:59.999Z') }; }

    if (statusList && statusList.length) where.status = { in: statusList };
    if (consumoMin) where.consumption = { ...where.consumption, gte: Number(consumoMin) };
    if (consumoMax) where.consumption = { ...where.consumption, lte: Number(consumoMax) };
    if (prejuizoMin) where.prejudice  = { gte: Number(prejuizoMin) };

    if (gravidade === 'alertas') where.status = { in: ['ROUBO','CRITICO','ALTO'] };
    if (gravidade === 'bons')    where.status = 'OK';

    let records = await prisma.fuelRecord.findMany({
      where,
      include: {
        vehicle: { select: { plate: true, brand: true } },
        driver:  { select: { name: true } },
      },
      orderBy: { date: 'desc' },
      ...(Number(limite) > 0 ? { take: Number(limite) } : {}),
    });

    // Cálculos agregados
    const totalGasto    = records.reduce((s, r) => s + r.valueAoa, 0);
    const totalLitros   = records.reduce((s, r) => s + r.liters, 0);
    const totalPrejuizo = records.reduce((s, r) => s + (r.prejudice || 0), 0);
    const withCons      = records.filter(r => r.consumption != null);
    const avgConsumption = withCons.length
      ? withCons.reduce((s, r) => s + r.consumption, 0) / withCons.length : 0;
    const desvios       = records.filter(r => ['ROUBO','CRITICO'].includes(r.status));

    // Ranking motoristas
    const driverMap = {};
    records.forEach(r => {
      const n = r.driver.name;
      if (!driverMap[n]) driverMap[n] = { name: n, count: 0, prejudice: 0, consumptions: [], desvios: 0 };
      driverMap[n].count++;
      driverMap[n].prejudice += r.prejudice || 0;
      if (r.consumption) driverMap[n].consumptions.push(r.consumption);
      if (['ROUBO','CRITICO'].includes(r.status)) driverMap[n].desvios++;
    });
    const driverRanking = Object.values(driverMap).map(d => ({
      ...d,
      avg: d.consumptions.length ? d.consumptions.reduce((s, v) => s + v, 0) / d.consumptions.length : 0,
    })).sort((a, b) => b.avg - a.avg);

    res.json({
      success: true,
      data: {
        type, records, totalGasto, totalLitros, totalPrejuizo,
        avgConsumption, desvios: desvios.length,
        driverRanking, period: { startDate, endDate },
      },
    });
  } catch (err) { next(err); }
};

/**
 * GET /api/reports/ceo — dados CEO dashboard
 */
const getCEO = async (req, res, next) => {
  try {
    const { period = 'mes', startDate: sD, endDate: eD, marca, motorista } = req.query;
    let start, end;

    if (period === 'personalizado' && sD && eD) {
      start = new Date(sD);
      end   = new Date(eD + 'T23:59:59.999Z');
    } else {
      const d = getPeriodDates(period === 'mes-anterior' ? 'mes-anterior' : period);
      start = d.startDate;
      end   = d.endDate;
    }

    const where = { deletedAt: null, date: { gte: start, lte: end }, isFirstRecord: false };
    if (marca)    where.vehicle = { brand: marca.toUpperCase() };
    if (motorista) where.driver = { name: { contains: motorista, mode: 'insensitive' } };

    const records = await prisma.fuelRecord.findMany({
      where,
      include: {
        vehicle: { select: { plate: true, brand: true } },
        driver:  { select: { name: true } },
      },
      orderBy: { date: 'asc' },
    });

    const withCons = records.filter(r => r.consumption != null);
    const avg      = withCons.length ? withCons.reduce((s, r) => s + r.consumption, 0) / withCons.length : 0;
    const totalGasto   = records.reduce((s, r) => s + r.valueAoa, 0);
    const totalLitros  = records.reduce((s, r) => s + r.liters, 0);
    const totalPrejuizo = records.reduce((s, r) => s + (r.prejudice || 0), 0);
    const META = 55;
    const desvioVsMeta = avg > 0 ? ((avg - META) / META) * 100 : 0;

    // Por mês
    const monthMap = {};
    records.forEach(r => {
      const k = r.date.toISOString().slice(0, 7);
      if (!monthMap[k]) monthMap[k] = { gasto: 0, litros: 0 };
      monthMap[k].gasto  += r.valueAoa;
      monthMap[k].litros += r.liters;
    });

    // Por marca
    const brandMap = {};
    records.forEach(r => {
      const b = r.vehicle.brand;
      if (!brandMap[b]) brandMap[b] = 0;
      brandMap[b] += r.liters;
    });

    // Motoristas
    const driverMap = {};
    withCons.forEach(r => {
      const n = r.driver.name;
      if (!driverMap[n]) driverMap[n] = { name: n, consumptions: [], prejudice: 0 };
      driverMap[n].consumptions.push(r.consumption);
      driverMap[n].prejudice += r.prejudice || 0;
    });
    const driverRanking = Object.values(driverMap)
      .map(d => ({ ...d, avg: d.consumptions.reduce((s, v) => s + v, 0) / d.consumptions.length }))
      .sort((a, b) => b.avg - a.avg);

    res.json({
      success: true,
      data: {
        totalGasto, totalLitros, totalPrejuizo, avg,
        desvioVsMeta, totalRecords: records.length,
        monthMap, brandMap,
        piores:   driverRanking.slice(0, 3),
        melhores: [...driverRanking].reverse().slice(0, 3),
        period: { start, end },
      },
    });
  } catch (err) { next(err); }
};

/**
 * GET /api/reports/analysis — análise detalhada por filtro
 */
const getAnalysis = async (req, res, next) => {
  try {
    const { period = 'mes', vehicleId, driverId, startDate: sD, endDate: eD } = req.query;
    let start, end;

    if (period === 'custom' && sD && eD) {
      start = new Date(sD);
      end   = new Date(eD + 'T23:59:59.999Z');
    } else {
      const d = getPeriodDates(period);
      start = d.startDate;
      end   = d.endDate;
    }

    const where = { deletedAt: null, date: { gte: start, lte: end }, isFirstRecord: false };
    if (vehicleId) where.vehicleId = vehicleId;
    if (driverId)  where.driverId  = driverId;

    const records = await prisma.fuelRecord.findMany({
      where,
      include: {
        vehicle: { select: { plate: true, brand: true } },
        driver:  { select: { name: true } },
      },
      orderBy: { date: 'asc' },
    });

    const withCons = records.filter(r => r.consumption != null);

    // Evolução (Agrupado por Dia ou Semana dependendo do período)
    const evoMap = {};
    withCons.forEach(r => {
      const k = r.date.toISOString().split('T')[0];
      if (!evoMap[k]) evoMap[k] = { sum: 0, count: 0 };
      evoMap[k].sum += r.consumption;
      evoMap[k].count++;
    });
    const evolution = Object.entries(evoMap).map(([label, v]) => ({
      label,
      avg: +(v.sum / v.count).toFixed(1)
    }));

    // Por Marca
    const brandMap = {};
    withCons.forEach(r => {
      const b = r.vehicle.brand;
      if (!brandMap[b]) brandMap[b] = { sum: 0, count: 0 };
      brandMap[b].sum += r.consumption;
      brandMap[b].count++;
    });
    const byBrand = Object.entries(brandMap).map(([brand, v]) => ({
      brand,
      avg: +(v.sum / v.count).toFixed(1)
    }));

    res.json({ 
      success: true, 
      records: records.slice().reverse(), // Inverter para mostrar mais recentes primeiro na tabela
      evolution,
      byBrand
    });
  } catch (err) { next(err); }
};

module.exports = { generate, getCEO, getAnalysis };
