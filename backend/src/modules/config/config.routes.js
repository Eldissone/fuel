const express = require('express');
const router = express.Router();
const ctrl = require('./config.controller');
const { authenticate, requireRole } = require('../../middlewares/auth.middleware');

router.use(authenticate);

router.get('/brand-targets',   ctrl.getBrandTargets);
router.put('/brand-targets',   requireRole('admin'), ctrl.updateBrandTargets);
router.get('/special-routes',  ctrl.getSpecialRoutes);
router.put('/special-routes',  requireRole('admin'), ctrl.updateSpecialRoutes);
router.get('/system',          requireRole('admin'), ctrl.getSystem);
router.put('/system',          requireRole('admin'), ctrl.updateSystem);
router.get('/backup',          requireRole('admin'), ctrl.getBackup);
router.post('/restore',         requireRole('admin'), ctrl.restoreBackup);

module.exports = router;
