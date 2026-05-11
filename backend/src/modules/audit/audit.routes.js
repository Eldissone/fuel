const express = require('express');
const router = express.Router();
const ctrl = require('./audit.controller');
const { authenticate, requireRole } = require('../../middlewares/auth.middleware');

router.use(authenticate, requireRole('admin'));

router.get('/logs',            ctrl.getLogs);
router.post('/restore/:logId', ctrl.restore);

module.exports = router;
