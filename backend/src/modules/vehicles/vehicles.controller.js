const prisma = require('../../config/database');

/** GET /api/vehicles */
const getAll = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, search = '' } = req.query;
    const skip = (page - 1) * limit;

    const where = {
      active: true,
      OR: [
        { plate: { contains: search, mode: 'insensitive' } },
        { brand: { contains: search, mode: 'insensitive' } },
      ],
    };

    const [total, vehicles] = await Promise.all([
      prisma.vehicle.count({ where }),
      prisma.vehicle.findMany({
        where,
        orderBy: { plate: 'asc' },
        select: { 
          id: true, plate: true, brand: true, active: true,
          fuelRecords: { where: { deletedAt: null }, orderBy: { date: 'desc' }, take: 1 }
        },
        skip: +skip,
        take: +limit,
      }),
    ]);

    res.json({ 
      success: true, 
      data: vehicles,
      total,
      page: +page,
      totalPages: Math.ceil(total / limit)
    });
  } catch (err) { next(err); }
};

/** GET /api/vehicles/:id */
const getOne = async (req, res, next) => {
  try {
    const vehicle = await prisma.vehicle.findUnique({
      where: { id: req.params.id },
      include: {
        fuelRecords: {
          where: { deletedAt: null },
          orderBy: { date: 'desc' },
          take: 50,
        },
      },
    });
    if (!vehicle) return res.status(404).json({ error: 'Viatura não encontrada.' });
    res.json({ success: true, data: vehicle });
  } catch (err) { next(err); }
};

/** POST /api/vehicles */
const create = async (req, res, next) => {
  try {
    const { plate, brand } = req.body;
    if (!plate || !brand) return res.status(400).json({ error: 'plate e brand são obrigatórios.' });
    const vehicle = await prisma.vehicle.create({
      data: { plate: plate.toUpperCase(), brand: brand.toUpperCase() },
    });
    res.status(201).json({ success: true, data: vehicle });
  } catch (err) { next(err); }
};

/** PUT /api/vehicles/:id */
const update = async (req, res, next) => {
  try {
    const { plate, brand, active } = req.body;
    const data = {};
    if (plate  !== undefined) data.plate  = plate.toUpperCase();
    if (brand  !== undefined) data.brand  = brand.toUpperCase();
    if (active !== undefined) data.active = active;
    const vehicle = await prisma.vehicle.update({ where: { id: req.params.id }, data });
    res.json({ success: true, data: vehicle });
  } catch (err) { next(err); }
};

/** DELETE /api/vehicles/:id — soft deactivate */
const deactivate = async (req, res, next) => {
  try {
    await prisma.vehicle.update({ where: { id: req.params.id }, data: { active: false } });
    res.json({ success: true });
  } catch (err) { next(err); }
};

module.exports = { getAll, getOne, create, update, deactivate };
