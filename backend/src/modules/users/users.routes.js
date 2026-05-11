const express = require('express');
const router = express.Router();
const { getAll, create, update, deactivate, getAccessLogs } = require('./users.controller');
const { authenticate, requireRole } = require('../../middlewares/auth.middleware');

router.use(authenticate);

router.get('/',            requireRole('admin'), getAll);
router.post('/',           requireRole('admin'), create);
router.put('/:id',         requireRole('admin'), update);
router.delete('/:id',      requireRole('admin'), deactivate);
router.get('/access-logs', requireRole('admin'), getAccessLogs);

module.exports = router;
