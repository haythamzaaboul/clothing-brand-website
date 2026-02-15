// server/prisma/seed.cjs
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
  const email = process.env.ADMIN_EMAIL || 'owner@mybrand.com';
  const password = process.env.ADMIN_SEED_PASSWORD;
  if (!password) {
    console.error('❌ Set ADMIN_SEED_PASSWORD env variable before seeding.');
    process.exit(1);
  }
  const passwordHash = await bcrypt.hash(password, 12);

  await prisma.adminUser.upsert({
    where: { email },
    update: {},
    create: { email, passwordHash, role: 'admin' },
  });

  console.log(`✅ Admin user created: ${email}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
