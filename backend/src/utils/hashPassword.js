const crypto = require('crypto');

const SALT = 'fuel_analytics_salt_2025';

/**
 * Hash SHA-256 de uma senha (igual ao frontend para compatibilidade).
 */
function hashPassword(password) {
  return crypto
    .createHash('sha256')
    .update(password + SALT)
    .digest('hex');
}

/**
 * Verifica senha suportando texto puro (migração) e hash.
 */
function verifyPassword(plain, stored) {
  if (!stored) return false;
  // Hash (64 hex chars)
  if (stored.length === 64 && /^[0-9a-f]+$/.test(stored)) {
    return hashPassword(plain) === stored;
  }
  // Texto puro (legado)
  return plain === stored;
}

module.exports = { hashPassword, verifyPassword };
