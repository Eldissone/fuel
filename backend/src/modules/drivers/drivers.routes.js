const express = require('express');
const router = express.Router();
const ctrl = require('./drivers.controller');
const { authenticate, requireRole } = require('../../middlewares/auth.middleware');

router.use(authenticate);

router.get('/',           ctrl.getAll);
router.get('/:id/stats',  ctrl.getStats);
router.post('/',          requireRole('admin'), ctrl.create);
router.put('/:id',        requireRole('admin'), ctrl.update);

module.exports = router;
