require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const { hashPassword } = require('../src/utils/hashPassword');
const { METAS_MARCA, ROTAS_ESPECIAIS_DEFAULT } = require('../src/config/constants');

const prisma = new PrismaClient();

// ── Dados da frota (extraídos do index.html) ──────────────────────────────────
const VEHICLES = [
  { plate: 'LD-74-63-IC', brand: 'MAN' },
  { plate: 'LD-99-01-IC', brand: 'MAN' },
  { plate: 'LD-93-30-HR', brand: 'MAN' },
  { plate: 'LD-93-25-HR', brand: 'MAN' },
  { plate: 'LD-93-33-HR', brand: 'MAN' },
  { plate: 'LD-93-23-HQ', brand: 'MAN' },
  { plate: 'LD-93-26-HR', brand: 'MAN' },
  { plate: 'LD-74-64-IC', brand: 'MAN' },
  { plate: 'LD-93-22-HR', brand: 'MAN' },
  { plate: 'LDA-44-88-LG', brand: 'MAN' },
  { plate: 'LDA-45-89-TR', brand: 'MAN' },
  { plate: 'LD-60-82-HT', brand: 'SINOTRUK' },
  { plate: 'LD-60-60-HT', brand: 'SINOTRUK' },
  { plate: 'LD-60-84-HT', brand: 'SINOTRUK' },
  { plate: 'LD-31-25-HT', brand: 'SINOTRUK' },
  { plate: 'LD-31-62-HT', brand: 'SINOTRUK' },
  { plate: 'LD-60-89-HT', brand: 'SINOTRUK' },
  { plate: 'LD-24-68-HT', brand: 'SINOTRUK' },
  { plate: 'LD-24-37-HT', brand: 'SINOTRUK' },
  { plate: 'LD-24-33-HT', brand: 'SINOTRUK' },
  { plate: 'LD-60-88-HT', brand: 'SINOTRUK' },
  { plate: 'LD-60-36-HT', brand: 'SINOTRUK' },
  { plate: 'LD-60-86-HT', brand: 'SINOTRUK' },
  { plate: 'LD-60-42-HT', brand: 'SINOTRUK' },
  { plate: 'LDA-46-90-AD', brand: 'SINOTRUK' },
  { plate: 'LDA-47-91-OP', brand: 'SINOTRUK' },
  { plate: 'LD-68-77-HQ', brand: 'VOLVO' },
  { plate: 'LD-58-53-HM', brand: 'VOLVO' },
  { plate: 'LD-78-87-HR', brand: 'VOLVO' },
  { plate: 'LD-93-29-HR', brand: 'VOLVO' },
  { plate: 'LD-78-88-HR', brand: 'VOLVO' },
  { plate: 'LD-88-84-HR', brand: 'VOLVO' },
  { plate: 'LD-30-17-HM', brand: 'VOLVO' },
  { plate: 'LD-68-76-HS', brand: 'VOLVO' },
  { plate: 'LD-58-51-HM', brand: 'VOLVO' },
  { plate: 'LD-68-75-HQ', brand: 'VOLVO' },
  { plate: 'LD-78-85-HR', brand: 'VOLVO' },
  { plate: 'LD-78-89-HR', brand: 'VOLVO' },
  { plate: 'LD-50-05-DZ', brand: 'VOLVO' },
  { plate: 'LD-58-52-HM', brand: 'VOLVO' },
  { plate: 'LD-98-97-IE', brand: 'VOLVO' },
  { plate: 'LD-78-86-HR', brand: 'VOLVO' },
  { plate: 'LD-68-74-HS', brand: 'VOLVO' },
  { plate: 'LD-58-50-HM', brand: 'VOLVO' },
  { plate: 'LD-75-27-BU', brand: 'VOLVO' },
  { plate: 'LD-58-49-HM', brand: 'VOLVO' },
  { plate: 'LDA-42-86-AD', brand: 'VOLVO' },
  { plate: 'LDA-43-87-OP', brand: 'VOLVO' },
  { plate: 'LDA-48-92-LG', brand: 'VOLVO' },
  { plate: 'LD-37-50-IG', brand: 'SHACKMAN' },
];

const DRIVERS = [
  'Abreu Lázaro', 'Adérito Sansão Cassoma', 'Afonso Tropa',
  'Agostinho Tchandikua Muteka', 'Alberto Monteiro da Rocha Soares',
  'Ângelo Chingala Capuca', 'António Alfredo Balaca', 'António Bulembi',
  'António Dias Marques de Matos', 'António João', 'Armando Sessa Daniel',
  'Artur Kassinguilo', 'Avelino Cassinda Lino', 'Bonifácio Fernando Pedro',
  'Diogo dos Santos Cangonvala Neto', 'Domingos Calunji da Silva',
  'Domingos Francisco Kiwaia', 'Evandro Alinho Patrocínio Duarte',
  'Fernando Angelino Tchialo', 'Fernando Laurindo Wahunga',
  'Francisco Candongo Carvalho Januário', 'Francisco Correia Domingos',
  'Gabriel Jacinto', 'Gervásio Vikuia Kalembe', 'Halala Ricardo Oliveira Landana',
  'Irineu José Victorino', 'Jaime Orlando Gomes Soares', 'João Baptista Hamuyela',
  'João Dinis Carlos dos Santos', 'Joaquim Gaspar Muquixi', 'José Chivela Tomás',
  'José Domingos Bambi', 'José Jorge Simão Miranda', 'José Kambuale Sapalo João',
  'José Tchimbali Bango', 'Júlio Agostinho dos Santos', 'Kuenda Castelo',
  'Laurindo Jongolo Chitocota', 'Leandro Graça de Sousa', 'Leonel António da Silva',
  'Luís da Costa de Lima', 'Luís Ipingue Paiva Gomes', 'Manuel Joaquim Tomás',
  'Marcelo Mango Ndukuta', 'Márcio Manuel Gonçalves Teixeira',
  'Marílio Alexandre de Freitas Guerreiro', 'Milton Hiskia Julume',
  'Moisés Artur Chile', 'Moisés Correia Ribeiro', 'Nzinga Jaime Munzemba',
  'Paulo Eduardo de Azevedo Reis', 'Pedro Jamba Tchimuco',
  'Pedro Sepleman Jorge Matari', 'Remígio António Nghendevali',
  'Setélio Jorge Arrimar Ferreira', 'Teófilo Eugénio',
  'Wilson Sachicaleco de Sousa Pontes',
];

async function main() {
  console.log('\n🌱 Starting seed...\n');

  // Viaturas
  console.log(`   Seeding ${VEHICLES.length} vehicles...`);
  for (const v of VEHICLES) {
    await prisma.vehicle.upsert({
      where: { plate: v.plate },
      update: {},
      create: { plate: v.plate, brand: v.brand },
    });
  }

  // Motoristas
  console.log(`   Seeding ${DRIVERS.length} drivers...`);
  for (const name of DRIVERS) {
    await prisma.driver.upsert({
      where: { name },
      update: {},
      create: { name },
    });
  }

  // Metas por marca
  console.log('   Seeding brand targets...');
  const brands = Object.entries(METAS_MARCA).filter(([k]) => k !== '_default');
  for (const [brand, cfg] of brands) {
    await prisma.brandTarget.upsert({
      where: { brand },
      update: cfg,
      create: { brand, ...cfg },
    });
  }

  // Rotas especiais
  console.log('   Seeding special routes...');
  for (const kw of ROTAS_ESPECIAIS_DEFAULT.keywords) {
    await prisma.specialRoute.upsert({
      where: { keyword: kw },
      update: { factor: ROTAS_ESPECIAIS_DEFAULT.factor, active: true },
      create: { keyword: kw, factor: ROTAS_ESPECIAIS_DEFAULT.factor },
    });
  }

  // Utilizadores
  console.log('   Seeding users...');
  const users = [
    { username: 'admin', name: 'Administrator', password: 'admin1234', role: 'admin' },
  ];

  const in90days = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);
  const in180days = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000);

  for (const u of users) {
    const expiresAt = u.isShared ? in180days : in90days;
    await prisma.user.upsert({
      where: { username: u.username },
      update: {},
      create: {
        username: u.username,
        name: u.name,
        passwordHash: hashPassword(u.password),
        role: u.role,
        isShared: !!u.isShared,
        expiresAt,
      },
    });
  }

  // Config sistema
  console.log('   Seeding system config...');
  const configs = [
    { key: 'admin.expiracaoDias', value: '90' },
    { key: 'admin.tentativasMax', value: '5' },
    { key: 'admin.tempoBloqueioMin', value: '30' },
    { key: 'partilhado.expiracaoDias', value: '180' },
    { key: 'partilhado.tentativasMax', value: '5' },
    { key: 'partilhado.tempoBloqueioMin', value: '15' },
    { key: 'fuel.preco', value: '400' },
    { key: 'fuel.meta', value: '55' },
  ];
  for (const c of configs) {
    await prisma.systemConfig.upsert({
      where: { key: c.key },
      update: {},
      create: c,
    });
  }

  console.log('\n✅ Seed completed successfully!\n');
  console.log('   Default credentials:');
  console.log('   admin / admin1234  (Admin)');
}

main()
  .catch(e => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
