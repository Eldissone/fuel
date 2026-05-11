const prisma = require('../../config/database');
const { classifyConsumption } = require('../../utils/classifyConsumption');
const { normalizeDriverName, normalizeDestination, getPeriodDates } = require('../../utils/formatters');
const { FUEL_PRICE } = require('../../config/constants');

/**
 * Encontra ou cria Vehicle e Driver pelo plate/name.
 */
async function resolveVehicleDriver(plate, brand, driverName) {
  const [vehicle, driver] = await Promise.all([
    prisma.vehicle.upsert({
      where: { plate: plate.toUpperCase() },
      update: {},
      create: { plate: plate.toUpperCase(), brand: (brand || '').toUpperCase() },
    }),
    prisma.driver.upsert({
      where: { name: normalizeDriverName(driverName) },
      update: {},
      create: { name: normalizeDriverName(driverName) },
    }),
  ]);
  return { vehicle, driver };
}

/**
 * Busca registos com filtros e paginação.
 */
async function findAll({ startDate, endDate, vehicleId, driverId, plate, driverName, status, search, deleted, page = 1, limit = 50 }) {
  const where = { deletedAt: deleted === 'true' || deleted === true ? { not: null } : null };


  if (vehicleId)  where.vehicleId = vehicleId;
  if (driverId)   where.driverId  = driverId;
  if (status && status !== 'todos') where.status = status;

  if (plate)      where.vehicle = { plate: { contains: plate.toUpperCase() } };
  if (driverName) where.driver  = { name: { contains: driverName, mode: 'insensitive' } };

  if (search) {
    where.OR = [
      { vehicle: { plate: { contains: search.toUpperCase() } } },
      { driver:  { name:  { contains: search, mode: 'insensitive' } } },
      { destination: { contains: search, mode: 'insensitive' } },
    ];
  }

  if (startDate || endDate) {
    where.date = {};
    if (startDate) where.date.gte = new Date(startDate);
    if (endDate)   where.date.lte = new Date(endDate + 'T23:59:59.999Z');
  }

  const skip = (Number(page) - 1) * Number(limit);

  const [records, total] = await Promise.all([
    prisma.fuelRecord.findMany({
      where,
      include: {
        vehicle: { select: { plate: true, brand: true } },
        driver:  { select: { name: true } },
      },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      skip,
      take: Number(limit),
    }),
    prisma.fuelRecord.count({ where }),
  ]);

  return { data: records, total, page: Number(page), limit: Number(limit), totalPages: Math.ceil(total / Number(limit)) };
}

/**
 * KPIs para o dashboard.
 */
async function getStats({ period, startDate: sD, endDate: eD }) {
  let start, end;
  if (sD && eD) {
    start = new Date(sD);
    end   = new Date(eD + 'T23:59:59.999Z');
  } else {
    const dates = getPeriodDates(period || 'mes');
    start = dates.startDate;
    end   = dates.endDate;
  }

  const where = { deletedAt: null, date: { gte: start, lte: end } };
  const records = await prisma.fuelRecord.findMany({
    where,
    include: { vehicle: { select: { plate: true, brand: true } }, driver: { select: { name: true } } },
    orderBy: { date: 'asc' },
  });

  const withConsumption = records.filter(r => r.consumption != null && !r.isFirstRecord);
  const avgConsumption = withConsumption.length
    ? withConsumption.reduce((s, r) => s + r.consumption, 0) / withConsumption.length : 0;

  const totalGasto     = records.reduce((s, r) => s + r.valueAoa, 0);
  const totalLitros    = records.reduce((s, r) => s + r.liters, 0);
  const totalPrejuizo  = records.reduce((s, r) => s + (r.prejudice || 0), 0);
  const desvios        = records.filter(r => ['ROUBO','CRITICO'].includes(r.status)).length;

  // Top 10 motoristas por consumo médio
  const driverMap = {};
  withConsumption.forEach(r => {
    const name = r.driver.name;
    if (!driverMap[name]) driverMap[name] = { name, consumptions: [], prejudice: 0, desvios: 0 };
    driverMap[name].consumptions.push(r.consumption);
    driverMap[name].prejudice += r.prejudice || 0;
    if (['ROUBO','CRITICO'].includes(r.status)) driverMap[name].desvios++;
  });

  const topDrivers = Object.values(driverMap)
    .map(d => ({ ...d, avg: d.consumptions.reduce((s, v) => s + v, 0) / d.consumptions.length }))
    .sort((a, b) => b.avg - a.avg)
    .slice(0, 10);

  // Tendência por mês
  const trend = {};
  records.forEach(r => {
    const key = r.date.toISOString().slice(0, 7);
    if (!trend[key]) trend[key] = { gasto: 0, litros: 0, count: 0 };
    trend[key].gasto  += r.valueAoa;
    trend[key].litros += r.liters;
    trend[key].count++;
  });

  return {
    totalGasto, totalLitros, totalPrejuizo, desvios,
    avgConsumption, totalRecords: records.length,
    topDrivers, trend, period: { start, end },
  };
}

/**
 * Último KM registado para uma viatura.
 */
async function getLastKm(vehicleId) {
  const record = await prisma.fuelRecord.findFirst({
    where: { vehicleId, deletedAt: null },
    orderBy: { km: 'desc' },
    select: { km: true, date: true },
  });
  return record;
}

/**
 * Criar novo registo de abastecimento.
 */
async function create(data, userId) {
  const { plate, brand, driverName, date, time, destination, km, liters, valueAoa } = data;

  const { vehicle, driver } = await resolveVehicleDriver(plate, brand, driverName);

  // Verificar último registo da viatura
  const prevRecord = await prisma.fuelRecord.findFirst({
    where: { vehicleId: vehicle.id, deletedAt: null },
    orderBy: { km: 'desc' },
  });

  const isFirst         = !prevRecord;
  const distanceTraveled = prevRecord ? Math.max(0, km - prevRecord.km) : null;
  const consumption     = distanceTraveled && distanceTraveled > 0
    ? (liters / distanceTraveled) * 100 : null;

  let status = 'PRIMEIRO';
  let prejudice = 0;

  if (consumption !== null) {
    const classified = await classifyConsumption(consumption, vehicle.brand, destination);
    status    = classified.status;
    prejudice = classified.prejudice;
  }

  const record = await prisma.fuelRecord.create({
    data: {
      vehicleId: vehicle.id,
      driverId:  driver.id,
      date:      new Date(date),
      time:      time || null,
      destination: destination ? normalizeDestination(destination) : null,
      km:        Number(km),
      liters:    Number(liters),
      valueAoa:  Number(valueAoa),
      distanceTraveled,
      consumption,
      status,
      isFirstRecord: isFirst,
      prejudice,
      createdBy: userId,
    },
    include: {
      vehicle: { select: { plate: true, brand: true } },
      driver:  { select: { name: true } },
    },
  });

  return record;
}

/**
 * Editar registo com auditoria.
 */
async function update(id, data, userId) {
  const existing = await prisma.fuelRecord.findUnique({ where: { id }, include: { vehicle: true } });
  if (!existing || existing.deletedAt) throw Object.assign(new Error('Registo não encontrado.'), { status: 404 });

  // Snapshot antes da edição
  await prisma.auditLog.create({
    data: {
      userId, fuelRecordId: id,
      type: 'SNAPSHOT_PRE_EDICAO',
      description: `Edição por ${userId}`,
      payload: existing,
    },
  });

  const { km, liters, valueAoa, destination, driverName, plate, brand, date, time, editReason } = data;
  const updateData = {
    isEdited: true,
    editReason: editReason || 'Sem motivo indicado',
    editedBy: userId,
    editedAt: new Date(),
  };

  if (date)        updateData.date        = new Date(date);
  if (time)        updateData.time        = time;
  if (km)          updateData.km          = Number(km);
  if (liters)      updateData.liters      = Number(liters);
  if (valueAoa)    updateData.valueAoa    = Number(valueAoa);
  if (destination) updateData.destination = normalizeDestination(destination);

  // Recalcular consumo se km ou litros mudaram
  if ((km || liters) && !existing.isFirstRecord) {
    const prevRecord = await prisma.fuelRecord.findFirst({
      where: { vehicleId: existing.vehicleId, deletedAt: null, km: { lt: Number(km || existing.km) }, id: { not: id } },
      orderBy: { km: 'desc' },
    });
    if (prevRecord) {
      const dist = Math.max(0, Number(km || existing.km) - prevRecord.km);
      const cons = dist > 0 ? (Number(liters || existing.liters) / dist) * 100 : null;
      updateData.distanceTraveled = dist;
      updateData.consumption = cons;
      if (cons) {
        const classified = await classifyConsumption(cons, existing.vehicle.brand, destination || existing.destination);
        updateData.status    = classified.status;
        updateData.prejudice = classified.prejudice;
      }
    }
  }

  return prisma.fuelRecord.update({
    where: { id },
    data: updateData,
    include: { vehicle: { select: { plate: true, brand: true } }, driver: { select: { name: true } } },
  });
}

const bcrypt = require('bcryptjs');

/**
 * Soft delete com auditoria (lixeira 48h). Requere confirmação de senha.
 */
async function softDelete(id, userId, adminPassword) {
  if (!adminPassword) throw Object.assign(new Error('Senha de administrador é obrigatória.'), { status: 400 });

  const [existing, user] = await Promise.all([
    prisma.fuelRecord.findUnique({ where: { id }, include: { vehicle: true, driver: true } }),
    prisma.user.findUnique({ where: { id: userId } })
  ]);

  if (!existing || existing.deletedAt) throw Object.assign(new Error('Registo não encontrado.'), { status: 404 });
  if (!user) throw Object.assign(new Error('Utilizador não encontrado.'), { status: 404 });

  // Verificar senha
  const isMatch = await bcrypt.compare(adminPassword, user.passwordHash);
  if (!isMatch) throw Object.assign(new Error('Senha de administrador incorreta.'), { status: 403 });

  // Snapshot para lixeira
  await prisma.auditLog.create({
    data: {
      userId, fuelRecordId: id,
      type: 'SNAPSHOT_PRE_APAGAMENTO',
      description: `Apagado por ${user.name} (ID: ${userId})`,
      payload: existing,
    },
  });

  return prisma.fuelRecord.update({ where: { id }, data: { deletedAt: new Date() } });
}

/**
 * Restaurar registo da lixeira.
 */
async function restoreRecord(id, userId) {
  const existing = await prisma.fuelRecord.findUnique({ where: { id } });
  if (!existing) throw Object.assign(new Error('Registo não encontrado.'), { status: 404 });

  await prisma.auditLog.create({
    data: {
      userId, fuelRecordId: id,
      type: 'RESTORE',
      description: `Restaurado por ${userId}`,
    },
  });

  return prisma.fuelRecord.update({ where: { id }, data: { deletedAt: null } });
}


/**
 * Justificar desvio.
 */
async function justify(id, motive, observation, userId) {
  const existing = await prisma.fuelRecord.findUnique({ where: { id } });
  if (!existing) throw Object.assign(new Error('Registo não encontrado.'), { status: 404 });

  await prisma.auditLog.create({
    data: {
      userId, fuelRecordId: id,
      type: 'JUSTIFY',
      description: `Justificado: ${motive}`,
      payload: { motive, observation },
    },
  });

  return prisma.fuelRecord.update({
    where: { id },
    data: {
      isJustified: true,
      justification: `${motive}${observation ? ' — ' + observation : ''}`,
      justifiedBy: userId,
      justifiedAt: new Date(),
    },
    include: { vehicle: { select: { plate: true, brand: true } }, driver: { select: { name: true } } },
  });
}

/**
 * Dados de investigação: desvios agrupados por veículo, motorista, rota e padrões.
 */
async function getInvestigation({ period, startDate: sD, endDate: eD }) {
  let start, end;
  if (sD && eD) {
    start = new Date(sD);
    end   = new Date(eD + 'T23:59:59.999Z');
  } else {
    const dates = getPeriodDates(period || 'tudo');
    start = dates.startDate;
    end   = dates.endDate;
  }

  const records = await prisma.fuelRecord.findMany({
    where: { deletedAt: null, date: { gte: start, lte: end }, isFirstRecord: false },
    include: {
      vehicle: { select: { plate: true, brand: true } },
      driver:  { select: { name: true } },
    },
    orderBy: { date: 'desc' },
  });

  const desvios = records.filter(r => ['ROUBO','CRITICO','ALTO','PEDREIRA-ROUBO','PEDREIRA-CRITICO','PEDREIRA-ALTO'].includes(r.status));
  const perdaTotal = desvios.reduce((s, r) => s + (r.prejudice || 0), 0);

  // Por veículo
  const vehicleMap = {};
  records.forEach(r => {
    const key = r.vehicle.plate;
    if (!vehicleMap[key]) vehicleMap[key] = { plate: key, brand: r.vehicle.brand, records: [], desvios: 0, prejudice: 0, consumptions: [] };
    vehicleMap[key].records.push(r);
    if (['ROUBO','CRITICO','ALTO'].includes(r.status)) vehicleMap[key].desvios++;
    vehicleMap[key].prejudice += r.prejudice || 0;
    if (r.consumption) vehicleMap[key].consumptions.push(r.consumption);
  });

  // Por motorista
  const driverMap = {};
  records.forEach(r => {
    const key = r.driver.name;
    if (!driverMap[key]) driverMap[key] = { name: key, records: [], desvios: 0, prejudice: 0, consumptions: [], vehicles: new Set() };
    driverMap[key].records.push(r);
    if (['ROUBO','CRITICO','ALTO'].includes(r.status)) driverMap[key].desvios++;
    driverMap[key].prejudice += r.prejudice || 0;
    if (r.consumption) driverMap[key].consumptions.push(r.consumption);
    driverMap[key].vehicles.add(r.vehicle.plate);
  });

  // Por rota
  const routeMap = {};
  records.forEach(r => {
    const key = r.destination || 'Sem destino';
    if (!routeMap[key]) routeMap[key] = { destination: key, records: [], desvios: 0, prejudice: 0, consumptions: [] };
    routeMap[key].records.push(r);
    if (['ROUBO','CRITICO','ALTO'].includes(r.status)) routeMap[key].desvios++;
    routeMap[key].prejudice += r.prejudice || 0;
    if (r.consumption) routeMap[key].consumptions.push(r.consumption);
  });

  const calcAvg = arr => arr.length ? arr.reduce((s, v) => s + v, 0) / arr.length : 0;

  const byVehicle = Object.values(vehicleMap).map(v => ({
    ...v, records: undefined,
    avg: calcAvg(v.consumptions), count: v.records.length,
  })).sort((a, b) => b.desvios - a.desvios);

  const byDriver = Object.values(driverMap).map(d => ({
    ...d, records: undefined,
    vehicles: [...d.vehicles],
    avg: calcAvg(d.consumptions), count: d.records.length,
  })).sort((a, b) => b.desvios - a.desvios);

  const byRoute = Object.values(routeMap).map(r => ({
    ...r, records: undefined,
    avg: calcAvg(r.consumptions), count: r.records.length,
  })).sort((a, b) => b.desvios - a.desvios);

  // Padrões por mês
  const monthMap = {};
  desvios.forEach(r => {
    const key = r.date.toISOString().slice(0, 7);
    if (!monthMap[key]) monthMap[key] = 0;
    monthMap[key]++;
  });

  return { 
    desvios, 
    perdaTotal, 
    totalVehicles: byVehicle.filter(v => v.desvios > 0).length,
    totalDrivers: byDriver.filter(d => d.desvios > 0).length,
    byVehicle: byVehicle.slice(0, 10), 
    byDriver: byDriver.slice(0, 10), 
    byRoute: byRoute.slice(0, 10), 
    monthMap 
  };
}

async function findById(id) {
  return prisma.fuelRecord.findUnique({
    where: { id },
    include: {
      vehicle: { select: { plate: true, brand: true } },
      driver:  { select: { name: true } },
    }
  });
}

module.exports = { 
  findAll, getStats, getLastKm, findById, create, update, softDelete, restoreRecord, justify, getInvestigation 
};
