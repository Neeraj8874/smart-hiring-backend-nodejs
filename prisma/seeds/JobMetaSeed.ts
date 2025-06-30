import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // Job Roles
  const jobRoles = ['Software Developer', 'Senior Software Developer', 'Engineering Manager'];
  for (const title of jobRoles) {
    await prisma.jobRole.upsert({
      where: { title },
      update: {},
      create: { title },
    });
  }

  // Countries
  const countries = ['India', 'USA', 'Canada', 'Colombia', 'Serbia'];
  for (const name of countries) {
    await prisma.country.upsert({
      where: { name },
      update: {},
      create: { name },
    });
  }

  // Job Types
  const jobTypes = ['Remote', 'Hybrid', 'OnSite'];
  for (const type of jobTypes) {
    await prisma.jobType.upsert({
      where: { type },
      update: {},
      create: { type },
    });
  }

  // Projects
  const projects = ['Custom'];
  for (const name of projects) {
    await prisma.project.upsert({
      where: { name },
      update: {},
      create: { name },
    });
  }

  console.log('Seeded metadata tables.');
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
