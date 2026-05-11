const prisma = require('../../config/database');
const { METAS_MARCA, ROTAS_ESPECIAIS_DEFAULT } = require('../../config/constants');

/** GET /api/config/brand-targets */
const getBrandTargets = async (req, res, next) => {
  try {
    const rows = await prisma.brandTarget.findMany({ orderBy: { brand: 'asc' } });
    const brands = Object.keys(METAS_MARCA).filter(k => k !== '_default');
    const existing = new Set(rows.map(r => r.brand));
    const result = [...rows];
    brands.forEach(b => {
      if (!existing.has(b)) result.push({ brand: b, ...METAS_MARCA[b], id: null });
    });
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
};

/** PUT /api/config/brand-targets */
const updateBrandTargets = async (req, res, next) => {
  try {
    const { targets } = req.body;
    if (!Array.isArray(targets)) return res.status(400).json({ error: 'targets deve ser um array.' });

    const ops = targets.map(t =>
      prisma.brandTarget.upsert({
        where: { brand: t.brand.toUpperCase() },
        update:  { meta: +t.meta, limOK: +t.limOK, limCritico: +t.limCritico, limRoubo: +t.limRoubo },
        create:  { brand: t.brand.toUpperCase(), meta: +t.meta, limOK: +t.limOK, limCritico: +t.limCritico, limRoubo: +t.limRoubo },
      })
    );
    await prisma.$transaction(ops);
    res.json({ success: true });
  } catch (err) { next(err); }
};

/** GET /api/config/special-routes */
const getSpecialRoutes = async (req, res, next) => {
  try {
    let routes = await prisma.specialRoute.findMany({ orderBy: { keyword: 'asc' } });
    if (!routes.length) {
      routes = ROTAS_ESPECIAIS_DEFAULT.keywords.map(kw => ({
        id: null, keyword: kw, factor: ROTAS_ESPECIAIS_DEFAULT.factor, active: true,
      }));
    }
    res.json({ success: true, data: routes });
  } catch (err) { next(err); }
};

/** PUT /api/config/special-routes */
const updateSpecialRoutes = async (req, res, next) => {
  try {
    const { keywords, factor } = req.body;
    if (!Array.isArray(keywords)) return res.status(400).json({ error: 'keywords deve ser um array.' });

    await prisma.specialRoute.updateMany({ data: { active: false } });
    const ops = keywords.map(kw =>
      prisma.specialRoute.upsert({
        where: { keyword: kw.toLowerCase() },
        update:  { factor: +factor || 1.3, active: true },
        create:  { keyword: kw.toLowerCase(), factor: +factor || 1.3, active: true },
      })
    );
    await prisma.$transaction(ops);
    res.json({ success: true });
  } catch (err) { next(err); }
};

/** GET /api/config/system */
const getSystem = async (req, res, next) => {
  try {
    const rows = await prisma.systemConfig.findMany();
    const config = {};
    rows.forEach(r => { config[r.key] = r.value; });
    res.json({ success: true, data: config });
  } catch (err) { next(err); }
};

/** PUT /api/config/system */
const updateSystem = async (req, res, next) => {
  try {
    const { config } = req.body;
    const ops = Object.entries(config).map(([key, value]) =>
      prisma.systemConfig.upsert({
        where: { key },
        update:  { value: String(value) },
        create:  { key, value: String(value) },
      })
    );
    await prisma.$transaction(ops);
    res.json({ success: true });
  } catch (err) { next(err); }
};

/** GET /api/config/backup */
const getBackup = async (req, res, next) => {
  try {
    const [
      users, vehicles, drivers, fuelRecords, 
      systemConfig, brandTargets, specialRoutes, auditLogs, accessLogs
    ] = await Promise.all([
      prisma.user.findMany(),
      prisma.vehicle.findMany(),
      prisma.driver.findMany(),
      prisma.fuelRecord.findMany(),
      prisma.systemConfig.findMany(),
      prisma.brandTarget.findMany(),
      prisma.specialRoute.findMany(),
      prisma.auditLog.findMany(),
      prisma.accessLog.findMany(),
    ]);

    const backup = {
      timestamp: new Date().toISOString(),
      version: '1.1',
      data: {
        users,
        vehicles,
        drivers,
        fuelRecords,
        systemConfig,
        brandTargets,
        specialRoutes,
        auditLogs,
        accessLogs,
      }
    };

    res.json({ success: true, data: backup });
  } catch (err) { next(err); }
};

/** POST /api/config/restore */
const restoreBackup = async (req, res, next) => {
  try {
    const { backup } = req.body;
    if (!backup) return res.status(400).json({ error: 'Ficheiro de backup vazio.' });

    const isLegacy = !!backup.registos && Array.isArray(backup.registos);
    let dataToRestore = {};

    if (isLegacy) {
      console.log(`[RESTORE] Backup legado detectado com ${backup.registos.length} registos.`);
      dataToRestore = {
        fuelRecords: backup.registos.map(r => ({
          date: r.data || new Date(),
          plate: String(r.placa || 'SEM-PLACA').toUpperCase().trim(),
          driverName: String(r.moto || 'MOTORISTA DESCONHECIDO').trim(),
          km: parseFloat(r.km) || 0,
          liters: parseFloat(r.litros) || 0,
          valueAoa: parseFloat(r.valor) || 0,
          status: r.status || 'OK',
          isFirstRecord: r.status === 'PRIMEIRO',
          consumption: r.l100 ? parseFloat(r.l100) : null,
          distanceTraveled: r.dist ? parseFloat(r.dist) : 0,
          prejudice: r.perdaAOA ? parseFloat(r.perdaAOA) : 0,
          destination: r.destino || ''
        }))
      };
    } else {
      // Se não for legado, garantir que pegamos do campo .data se existir, senão o próprio objecto
      dataToRestore = backup.data && typeof backup.data === 'object' ? backup.data : backup;
    }

    const { 
      users, vehicles, drivers, fuelRecords, 
      systemConfig, brandTargets, specialRoutes, auditLogs 
    } = dataToRestore;

    await prisma.$transaction(async (tx) => {
      // 1. LIMPAR (Excepto Users e AccessLogs)
      console.log('[RESTORE] Limpando tabelas operacionais...');
      await tx.auditLog.deleteMany();
      await tx.fuelRecord.deleteMany();
      await tx.systemConfig.deleteMany();
      await tx.brandTarget.deleteMany();
      await tx.specialRoute.deleteMany();
      if (!isLegacy) {
        await tx.driver.deleteMany();
        await tx.vehicle.deleteMany();
      }

      // 2. UTILIZADORES (Manter existentes e adicionar novos)
      if (users?.length) {
        console.log('[RESTORE] Processando utilizadores...');
        for (const u of users) {
          await tx.user.upsert({
            where: { username: u.username },
            update: {},
            create: { 
              username: u.username, 
              name: u.name, 
              passwordHash: u.passwordHash || '', 
              role: u.role || 'admin',
              createdAt: new Date(u.createdAt || Date.now()) 
            }
          });
        }
      }

      // 3. VEÍCULOS E MOTORISTAS
      if (isLegacy) {
        console.log('[RESTORE] Sincronizando veículos e motoristas (Modo Legado)...');
        const plates = [...new Set(fuelRecords.map(r => r.plate))];
        const driverNames = [...new Set(fuelRecords.map(r => r.driverName))];
        
        const existingVehicles = await tx.vehicle.findMany({ where: { plate: { in: plates } } });
        const existingPlates = new Set(existingVehicles.map(v => v.plate));
        const newPlates = plates.filter(p => !existingPlates.has(p));
        if (newPlates.length) {
          await tx.vehicle.createMany({ data: newPlates.map(p => ({ plate: p, brand: 'DESCONHECIDA' })) });
        }

        const existingDrivers = await tx.driver.findMany({ where: { name: { in: driverNames } } });
        const existingNames = new Set(existingDrivers.map(d => d.name));
        const newNames = driverNames.filter(n => !existingNames.has(n));
        if (newNames.length) {
          await tx.driver.createMany({ data: newNames.map(n => ({ name: n })) });
        }
      } else {
        if (vehicles?.length) await tx.vehicle.createMany({ data: vehicles.map(v => ({ ...v, createdAt: new Date(v.createdAt) })) });
        if (drivers?.length) await tx.driver.createMany({ data: drivers.map(d => ({ ...d, createdAt: new Date(d.createdAt) })) });
      }

      // 4. REGISTOS DE COMBUSTÍVEL
      if (fuelRecords?.length) {
        console.log(`[RESTORE] Inserindo ${fuelRecords.length} registos...`);
        const vObjs = await tx.vehicle.findMany({ select: { id: true, plate: true } });
        const dObjs = await tx.driver.findMany({ select: { id: true, name: true } });
        const vMap = Object.fromEntries(vObjs.map(v => [v.plate, v.id]));
        const dMap = Object.fromEntries(dObjs.map(d => [d.name, d.id]));

        const toInsert = fuelRecords.map(r => {
          const vId = isLegacy ? vMap[r.plate] : r.vehicleId;
          const dId = isLegacy ? dMap[r.driverName] : r.driverId;
          if (!vId || !dId) return null;
          return {
            date: new Date(r.date),
            km: r.km,
            liters: r.liters,
            valueAoa: r.valueAoa,
            status: r.status,
            isFirstRecord: !!r.isFirstRecord,
            consumption: r.consumption,
            distanceTraveled: r.distanceTraveled,
            prejudice: r.prejudice,
            destination: r.destination,
            vehicleId: vId,
            driverId: dId,
            createdAt: new Date(r.createdAt || Date.now())
          };
        }).filter(Boolean);

        for (let i = 0; i < toInsert.length; i += 1000) {
          await tx.fuelRecord.createMany({ data: toInsert.slice(i, i + 1000) });
        }
      }

      // 5. CONFIGURAÇÕES
      if (systemConfig?.length) await tx.systemConfig.createMany({ data: systemConfig });
      if (brandTargets?.length) await tx.brandTarget.createMany({ data: brandTargets.map(bt => ({ ...bt, updatedAt: new Date() })) });
      if (specialRoutes?.length) await tx.specialRoute.createMany({ data: specialRoutes });

      if (auditLogs?.length && !isLegacy) {
        for (let i = 0; i < auditLogs.length; i += 1000) {
          await tx.auditLog.createMany({ data: auditLogs.slice(i, i + 1000).map(l => ({ ...l, createdAt: new Date(l.createdAt) })) });
        }
      }

    }, { timeout: 120000 });

    console.log('[RESTORE] Restauro concluído com sucesso.');
    res.json({ success: true, message: 'Sistema restaurado com sucesso!' });
  } catch (err) {
    console.error('[RESTORE] Erro:', err);
    res.status(500).json({ error: 'Erro no restauro: ' + (err.message || 'Erro desconhecido') });
  }
};

module.exports = { getBrandTargets, updateBrandTargets, getSpecialRoutes, updateSpecialRoutes, getSystem, updateSystem, getBackup, restoreBackup };
