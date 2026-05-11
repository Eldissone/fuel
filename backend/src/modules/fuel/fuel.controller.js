const svc = require('./fuel.service');

const getAll = async (req, res, next) => {
  try {
    const result = await svc.findAll(req.query);
    res.json({ success: true, ...result });
  } catch (err) { next(err); }
};

const getStats = async (req, res, next) => {
  try {
    const data = await svc.getStats(req.query);
    res.json({ success: true, data });
  } catch (err) { next(err); }
};

const getLastKm = async (req, res, next) => {
  try {
    const data = await svc.getLastKm(req.params.vehicleId);
    res.json({ success: true, data });
  } catch (err) { next(err); }
};

const create = async (req, res, next) => {
  try {
    const record = await svc.create(req.body, req.user.id);
    res.status(201).json({ success: true, data: record });
  } catch (err) { next(err); }
};

const update = async (req, res, next) => {
  try {
    const record = await svc.update(req.params.id, req.body, req.user.id);
    res.json({ success: true, data: record });
  } catch (err) { next(err); }
};

const remove = async (req, res, next) => {
  try {
    const { adminPassword } = req.body;
    await svc.softDelete(req.params.id, req.user.id, adminPassword);
    res.json({ success: true });
  } catch (err) { next(err); }
};

const restore = async (req, res, next) => {
  try {
    const record = await svc.restoreRecord(req.params.id, req.user.id);
    res.json({ success: true, data: record });
  } catch (err) { next(err); }
};

const justify = async (req, res, next) => {
  try {
    const { motive, observation } = req.body;
    if (!motive) return res.status(400).json({ error: 'Motivo é obrigatório.' });
    const record = await svc.justify(req.params.id, motive, observation, req.user.id);
    res.json({ success: true, data: record });
  } catch (err) { next(err); }
};

const getInvestigation = async (req, res, next) => {
  try {
    const data = await svc.getInvestigation(req.query);
    res.json({ success: true, data });
  } catch (err) { next(err); }
};

const getOne = async (req, res, next) => {
  try {
    const record = await svc.findById(req.params.id);
    if (!record) return res.status(404).json({ error: 'Registo não encontrado.' });
    res.json({ success: true, data: record });
  } catch (err) { next(err); }
};

module.exports = { getAll, getStats, getLastKm, getOne, create, update, remove, restore, justify, getInvestigation };
