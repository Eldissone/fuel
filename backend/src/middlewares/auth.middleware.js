const jwt = require('jsonwebtoken');
const { ROLE_LEVEL } = require('../config/constants');

/**
 * Middleware de autenticação JWT.
 */
const authenticate = (req, res, next) => {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Não autenticado. Token obrigatório.' });
  }
  const token = auth.split(' ')[1];
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Token inválido ou expirado.' });
  }
};

/**
 * Middleware de autorização por perfil.
 * Aceita um ou mais roles. O utilizador precisa ter pelo menos um deles,
 * ou um nível igual/superior ao mais baixo exigido.
 */
const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'Não autenticado.' });

  const userLevel = ROLE_LEVEL[req.user.role] || 0;
  const minLevel  = Math.min(...roles.map(r => ROLE_LEVEL[r] || 0));

  if (userLevel < minLevel) {
    return res.status(403).json({ error: 'Acesso negado. Perfil insuficiente.' });
  }
  next();
};

module.exports = { authenticate, requireRole };
