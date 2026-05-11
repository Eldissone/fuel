const prisma = require('../../config/database');
const { normalizeDriverName } = require('../../utils/formatters');

/** GET /api/drivers */
const getAll = async (req, res, next) => {
  try {
    const drivers = await prisma.driver.findMany({
      where: { active: true },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, active: true },
    });
    res.json({ success: true, data: drivers });
  } catch (err) { next(err); }
};

/** GET /api/drivers/:id/stats */
const getStats = async (req, res, next) => {
  try {
    const { startDate, endDate } = req.query;
    const where = { driverId: req.params.id, deletedAt: null };
    if (startDate || endDate) {
      where.date = {};
      if (startDate) where.date.gte = new Date(startDate);
      if (endDate)   where.date.lte = new Date(endDate + 'T23:59:59');
    }

    const records = await prisma.fuelRecord.findMany({
      where,
      orderBy: { date: 'asc' },
      include: { vehicle: { select: { plate: true, brand: true } } },
    });

    const withConsumption = records.filter(r => r.consumption !== null);
    const avg = withConsumption.length
      ? withConsumption.reduce((s, r) => s + r.consumption, 0) / withConsumption.length
      : null;
    const totalLiters  = records.reduce((s, r) => s + r.liters, 0);
    const totalPrejuice = records.reduce((s, r) => s + (r.prejudice || 0), 0);
    const desvios = records.filter(r => ['ROUBO','CRITICO','ALTO'].includes(r.status));

    res.json({ success: true, data: { records, avg, totalLiters, totalPrejuice, desvios: desvios.length } });
  } catch (err) { next(err); }
};

/** POST /api/drivers */
const create = async (req, res, next) => {
  try {
    const { name } = req.body;
    if (!name) return res.status(400).json({ error: 'name é obrigatório.' });
    const driver = await prisma.driver.create({ data: { name: normalizeDriverName(name) } });
    res.status(201).json({ success: true, data: driver });
  } catch (err) { next(err); }
};

/** PUT /api/drivers/:id */
const update = async (req, res, next) => {
  try {
    const { name, active } = req.body;
    const data = {};
    if (name   !== undefined) data.name   = normalizeDriverName(name);
    if (active !== undefined) data.active = active;
    const driver = await prisma.driver.update({ where: { id: req.params.id }, data });
    res.json({ success: true, data: driver });
  } catch (err) { next(err); }
};

module.exports = { getAll, getStats, create, update };
