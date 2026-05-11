const express = require('express');
const router = express.Router();
const ctrl = require('./reports.controller');
const { authenticate, requireRole } = require('../../middlewares/auth.middleware');

router.use(authenticate);

router.post('/generate',  requireRole('relatorista'), ctrl.generate);
router.get('/ceo',        requireRole('chefia'),       ctrl.getCEO);
router.get('/analysis',   ctrl.getAnalysis);

module.exports = router;
