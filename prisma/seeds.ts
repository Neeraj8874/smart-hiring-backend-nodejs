import { PrismaClient } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';

const prisma = new PrismaClient();

async function main() {
  // Job Roles
  const jobRoles = ['Software Developer', 'Senior Software Developer', 'Engineering Manager'];
  for (const title of jobRoles) {
    await prisma.jobRole.upsert({
      where: { title },
      update: {},
      create: {
        id: uuidv4(),
        title,
      },
    });
  }

  // Countries
  const countries = ['India', 'USA', 'Canada', 'Colombia', 'Serbia'];
  for (const name of countries) {
    await prisma.country.upsert({
      where: { name },
      update: {},
      create: {
        id: uuidv4(),
        name,
      },
    });
  }

  // Job Types
  const jobTypes = ['Remote', 'Hybrid', 'OnSite'];
  for (const type of jobTypes) {
    await prisma.jobType.upsert({
      where: { type },
      update: {},
      create: {
        id: uuidv4(),
        type,
      },
    });
  }

  // Projects
  const projects = ['Tonic', 'EZCorp', 'JCP'];
  for (const name of projects) {
    await prisma.project.upsert({
      where: { name },
      update: {},
      create: {
        id: uuidv4(),
        name,
      },
    });
  }

  // Roles
  const roles = ['TA', 'TA_ADMIN', 'HIRING_MANAGER', 'SUPER_ADMIN', 'EXECUTIVE'];
  for (const role of roles) {
    await prisma.role.upsert({
      where: { name: role as any },
      update: {},
      create: { name: role as any },
    });
  }

  console.log('✅ Seeded data updated');
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
