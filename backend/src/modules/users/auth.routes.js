const express = require('express');
const router = express.Router();
const { login, me, unlock } = require('./auth.controller');
const { authenticate } = require('../../middlewares/auth.middleware');

router.post('/login',  login);
router.get('/me',      authenticate, me);
router.post('/unlock', authenticate, unlock);

module.exports = router;
