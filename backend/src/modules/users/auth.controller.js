const prisma = require('../../config/database');
const { hashPassword, verifyPassword } = require('../../utils/hashPassword');
const jwt = require('jsonwebtoken');

/**
 * POST /api/auth/login
 */
const login = async (req, res, next) => {
  try {
    const { username, password, ip } = req.body;
    const clientIp = ip || req.ip || req.headers['x-forwarded-for'] || 'unknown';

    if (!username || !password) {
      return res.status(400).json({ error: 'Username e senha são obrigatórios.' });
    }

    // Procurar utilizador
    const user = await prisma.user.findUnique({ where: { username: username.toLowerCase() } });

    // Registar tentativa de acesso
    const logBase = { profile: username, userName: username, ip: clientIp };

    if (!user || !user.active) {
      await prisma.accessLog.create({ data: { ...logBase, action: 'LOGIN_FAIL', success: false } });
      return res.status(401).json({ error: 'Credenciais inválidas.' });
    }

    // Verificar bloqueio
    if (user.lockedUntil && new Date() < new Date(user.lockedUntil)) {
      const mins = Math.ceil((new Date(user.lockedUntil) - new Date()) / 60000);
      await prisma.accessLog.create({ data: { ...logBase, userId: user.id, action: 'LOGIN_FAIL', success: false } });
      return res.status(423).json({ error: `Conta bloqueada. Tente em ${mins} min.` });
    }

    // Verificar senha
    const valid = verifyPassword(password, user.passwordHash);

    if (!valid) {
      const newAttempts = (user.loginAttempts || 0) + 1;
      const maxAttempts = 5;
      let lockedUntil = null;

      if (newAttempts >= maxAttempts) {
        lockedUntil = new Date(Date.now() + 30 * 60 * 1000); // 30 min
      }

      await prisma.user.update({
        where: { id: user.id },
        data: { loginAttempts: newAttempts, lockedUntil },
      });

      await prisma.accessLog.create({ data: { ...logBase, userId: user.id, action: 'LOGIN_FAIL', success: false } });

      const remaining = maxAttempts - newAttempts;
      return res.status(401).json({
        error: remaining > 0
          ? `Senha incorrecta. ${remaining} tentativa(s) restante(s).`
          : 'Conta bloqueada por 30 minutos.',
      });
    }

    // Login com sucesso
    await prisma.user.update({
      where: { id: user.id },
      data: { loginAttempts: 0, lockedUntil: null, lastLogin: new Date() },
    });
    await prisma.accessLog.create({
      data: { ...logBase, userId: user.id, action: 'LOGIN', success: true },
    });

    const token = jwt.sign(
      { id: user.id, username: user.username, name: user.name, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '8h' }
    );

    res.json({
      success: true,
      token,
      user: { id: user.id, username: user.username, name: user.name, role: user.role },
    });
  } catch (err) { next(err); }
};

/**
 * GET /api/auth/me
 */
const me = async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { id: true, username: true, name: true, role: true, lastLogin: true, active: true },
    });
    if (!user) return res.status(404).json({ error: 'Utilizador não encontrado.' });
    res.json({ success: true, data: user });
  } catch (err) { next(err); }
};

/**
 * POST /api/auth/unlock — verifica senha para desbloquear ecrã
 */
const unlock = async (req, res, next) => {
  try {
    const { password } = req.body;
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user) return res.status(404).json({ error: 'Utilizador não encontrado.' });

    const valid = verifyPassword(password, user.passwordHash);
    if (!valid) return res.status(401).json({ error: 'Senha incorrecta.' });

    res.json({ success: true });
  } catch (err) { next(err); }
};

module.exports = { login, me, unlock };
