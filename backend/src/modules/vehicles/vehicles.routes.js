const express = require('express');
const router = express.Router();
const ctrl = require('./vehicles.controller');
const { authenticate, requireRole } = require('../../middlewares/auth.middleware');

router.use(authenticate);

router.get('/',      ctrl.getAll);
router.get('/:id',   ctrl.getOne);
router.post('/',     requireRole('admin'), ctrl.create);
router.put('/:id',   requireRole('admin'), ctrl.update);
router.delete('/:id',requireRole('admin'), ctrl.deactivate);

module.exports = router;
