const prisma = require('../../config/database');

/** GET /api/audit/logs */
const getLogs = async (req, res, next) => {
  try {
    const { type, page = 1, limit = 100 } = req.query;
    const where = {};
    if (type) where.type = type;

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        include: { user: { select: { name: true, username: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (Number(page) - 1) * Number(limit),
        take: Number(limit),
      }),
      prisma.auditLog.count({ where }),
    ]);

    res.json({ success: true, data: logs, total, page: Number(page), limit: Number(limit) });
  } catch (err) { next(err); }
};

/** POST /api/audit/restore/:logId — restaurar snapshot da lixeira */
const restore = async (req, res, next) => {
  try {
    const log = await prisma.auditLog.findUnique({ where: { id: req.params.logId } });
    if (!log || !log.payload) return res.status(404).json({ error: 'Snapshot não encontrado.' });

    const snap = log.payload;
    // Recriar o registo sem os campos de controlo
    const { id, deletedAt, createdAt, updatedAt, auditLogs, ...data } = snap;

    // Verificar se o registo já existe (cancelar soft delete)
    if (log.fuelRecordId) {
      await prisma.fuelRecord.update({
        where: { id: log.fuelRecordId },
        data: { deletedAt: null },
      });
      await prisma.auditLog.create({
        data: {
          userId: req.user.id,
          fuelRecordId: log.fuelRecordId,
          type: 'RESTORE',
          description: `Restaurado por ${req.user.name}`,
        },
      });
      return res.json({ success: true, message: 'Registo restaurado.' });
    }

    res.status(400).json({ error: 'Snapshot sem referência de registo.' });
  } catch (err) { next(err); }
};

module.exports = { getLogs, restore };
