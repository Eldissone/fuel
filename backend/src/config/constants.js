// Preço do combustível por litro (AOA)
const FUEL_PRICE = Number(process.env.FUEL_PRICE_PER_LITER) || 400;

// Meta global de consumo (L/100km)
const META_GLOBAL = 55;

// Limiar mínimo de prejuízo para contabilizar (AOA)
const LIMIAR_PREJUIZO_AOA = 60;

// Metas de consumo por marca (L/100km)
// OK < limOK | ALTO limOK-limCritico | CRITICO limCritico-limRoubo | ROUBO > limRoubo
const METAS_MARCA = {
  VOLVO:    { meta: 52, limOK: 55, limCritico: 68, limRoubo: 88 },
  MAN:      { meta: 54, limOK: 58, limCritico: 72, limRoubo: 92 },
  SINOTRUK: { meta: 60, limOK: 65, limCritico: 80, limRoubo: 100 },
  SHACKMAN: { meta: 62, limOK: 68, limCritico: 82, limRoubo: 102 },
  _default: { meta: 55, limOK: 60, limCritico: 75, limRoubo: 95 },
};

// Palavras-chave para rotas com consumo elevado esperado
const ROTAS_ESPECIAIS_DEFAULT = {
  keywords: ['pedreira', 'pedreira chibia', 'canteira', 'mina', 'carrinha'],
  factor: 1.30,
};

// Perfis de utilizador e seus níveis
const ROLES = {
  OWNER:       'owner',
  ADMIN:       'admin',
  RELATORISTA: 'relatorista',
  CHEFIA:      'chefia',
  VISUALIZADOR:'visualizador',
};

// Hierarquia de permissões (maior = mais acesso)
const ROLE_LEVEL = {
  owner:        100,
  admin:         80,
  relatorista:   50,
  chefia:        40,
  visualizador:  20,
};

module.exports = {
  FUEL_PRICE,
  META_GLOBAL,
  LIMIAR_PREJUIZO_AOA,
  METAS_MARCA,
  ROTAS_ESPECIAIS_DEFAULT,
  ROLES,
  ROLE_LEVEL,
};
