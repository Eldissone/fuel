const prisma = require('../../config/database');
const { hashPassword, verifyPassword } = require('../../utils/hashPassword');

/**
 * GET /api/users — listar admins
 */
const getAll = async (req, res, next) => {
  try {
    const users = await prisma.user.findMany({
      select: { id: true, username: true, name: true, role: true, active: true, lastLogin: true, expiresAt: true, lockedUntil: true, loginAttempts: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    });
    res.json({ success: true, data: users });
  } catch (err) { next(err); }
};

/**
 * POST /api/users — criar admin
 */
const create = async (req, res, next) => {
  try {
    const { username, name, password, role } = req.body;
    if (!username || !name || !password) {
      return res.status(400).json({ error: 'username, name e password são obrigatórios.' });
    }
    const passwordHash = hashPassword(password);
    const expiresAt = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);
    const user = await prisma.user.create({
      data: { username: username.toLowerCase(), name, passwordHash, role: role || 'admin', expiresAt },
      select: { id: true, username: true, name: true, role: true, createdAt: true },
    });
    res.status(201).json({ success: true, data: user });
  } catch (err) { next(err); }
};

/**
 * PUT /api/users/:id — editar / alterar senha
 */
const update = async (req, res, next) => {
  try {
    const { name, password, active, role } = req.body;
    const data = {};
    if (name)     data.name     = name;
    if (active !== undefined) data.active = active;
    if (role)     data.role     = role;
    if (password) data.passwordHash = hashPassword(password);

    const user = await prisma.user.update({
      where: { id: req.params.id },
      data,
      select: { id: true, username: true, name: true, role: true, active: true },
    });
    res.json({ success: true, data: user });
  } catch (err) { next(err); }
};

/**
 * DELETE /api/users/:id — desativar
 */
const deactivate = async (req, res, next) => {
  try {
    // Não pode desativar a si próprio
    if (req.params.id === req.user.id) {
      return res.status(400).json({ error: 'Não pode desativar a sua própria conta.' });
    }
    await prisma.user.update({ where: { id: req.params.id }, data: { active: false } });
    res.json({ success: true });
  } catch (err) { next(err); }
};

/**
 * GET /api/users/access-logs
 */
const getAccessLogs = async (req, res, next) => {
  try {
    const { profile, startDate, endDate, success, page = 1, limit = 100 } = req.query;
    const where = {};
    if (profile && profile !== 'todos') where.profile = { contains: profile, mode: 'insensitive' };
    if (success !== undefined && success !== 'todos') where.success = success === 'true';
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = new Date(startDate);
      if (endDate)   where.createdAt.lte = new Date(endDate + 'T23:59:59');
    }

    const [logs, total] = await Promise.all([
      prisma.accessLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (Number(page) - 1) * Number(limit),
        take: Number(limit),
      }),
      prisma.accessLog.count({ where }),
    ]);

    res.json({ success: true, data: logs, total, page: Number(page), limit: Number(limit) });
  } catch (err) { next(err); }
};

module.exports = { getAll, create, update, deactivate, getAccessLogs };
