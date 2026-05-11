/**
 * Middleware de tratamento global de erros.
 */
const errorHandler = (err, req, res, next) => {
  console.error(`[ERROR] ${req.method} ${req.path}:`, err.message);

  // Erros Prisma conhecidos
  if (err.code === 'P2002') {
    return res.status(409).json({ error: 'Registo duplicado. Verifique os dados únicos.' });
  }
  if (err.code === 'P2025') {
    return res.status(404).json({ error: 'Registo não encontrado.' });
  }

  // Erros de validação express-validator
  if (err.type === 'validation') {
    return res.status(422).json({ error: 'Dados inválidos.', details: err.details });
  }

  const status = err.status || err.statusCode || 500;
  res.status(status).json({
    error: err.message || 'Erro interno do servidor.',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
};

module.exports = errorHandler;
