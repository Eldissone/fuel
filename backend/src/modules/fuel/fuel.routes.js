const express = require('express');
const router = express.Router();
const ctrl = require('./fuel.controller');
const { authenticate, requireRole } = require('../../middlewares/auth.middleware');

router.use(authenticate);

router.get('/',                        ctrl.getAll);
router.get('/stats',                   ctrl.getStats);
router.get('/investigation',           ctrl.getInvestigation);
router.get('/last-km/:vehicleId',      ctrl.getLastKm);
router.get('/:id',                     ctrl.getOne);
router.post('/',                       requireRole('relatorista'), ctrl.create);
router.put('/:id',                     requireRole('admin'),       ctrl.update);
router.delete('/:id',                  requireRole('admin'),       ctrl.remove);
router.post('/restore/:id',            requireRole('admin'),       ctrl.restore);
router.post('/:id/justify',            requireRole('relatorista'), ctrl.justify);

module.exports = router;
