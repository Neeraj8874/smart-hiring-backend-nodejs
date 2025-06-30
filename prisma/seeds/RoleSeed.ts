// prisma/seed.ts
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const roles = ['TA', 'TA_ADMIN', 'HIRING_MANAGER', 'SUPER_ADMIN'];

  for (const role of roles) {
    await prisma.role.upsert({
      where: { name: role as any },
      update: {},
      create: { name: role as any },
    });
  }

  console.log('✅ Roles seeded successfully');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
