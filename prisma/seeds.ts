import { PrismaClient } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';

const prisma = new PrismaClient();

async function main() {
  // Job Roles
  const jobRoles = ['Software Developer', 'Senior Software Developer', 'Engineering Manager'];
  for (const name of jobRoles) {
    await prisma.jobRole.upsert({
      where: { name },
      update: {},
      create: {
        id: uuidv4(),
        name,
      },
    });
  }

  // Countries
  const countries = [
    { name: 'India', currency: 'INR', currencySymbol: '₹' },
    { name: 'USA', currency: 'USD', currencySymbol: '$' },
    { name: 'Canada', currency: 'CAD', currencySymbol: '$' },
    { name: 'Colombia', currency: 'COP', currencySymbol: '$' },
    { name: 'Serbia', currency: 'RSD', currencySymbol: 'дин.' },
  ];
    for (const country of countries) {
      await prisma.country.upsert({
        where: { name: country.name },
        update: {
          currency: country.currency, // <-- update currency if already exists
          currencySymbol: country.currencySymbol
        },
        create: {
          id: uuidv4(),
          name: country.name,
          currency: country.currency,
          currencySymbol: country.currencySymbol
        },
      });
    };

  // Job Types
  const jobTypes = ['Remote', 'Hybrid', 'OnSite'];
  for (const name of jobTypes) {
    await prisma.jobType.upsert({
      where: { name },
      update: {},
      create: {
        id: uuidv4(),
        name,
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

  // Employment Type
  const employmentType = ['Full-Time', 'Contract', 'Internship'];
  for (const name of employmentType) {
    await prisma.employmentType.upsert({
      where: { name },
      update: {},
      create: {
        id: uuidv4(),
        name,
      },
    });
  }

  // Working Condition
  const workingCondition = ['5-day Work Week', '4-day Work Week', 'Night Shift', 'Day Shift'];
  for (const name of workingCondition) {
    await prisma.workingCondition.upsert({
      where: { name },
      update: {},
      create: {
        id: uuidv4(),
        name,
      },
    });
  }

  // SkillLevels
  const skillLevels = [
    { name: 'BEGINNER', minExp: 0, maxExp: 3 },
    { name: 'INTERMEDIATE', minExp: 3, maxExp: 7 },
    { name: 'ASSOCIATE', minExp: 7, maxExp: 10 },
    { name: 'EXPERT', minExp: 10, maxExp: null }, // open-ended
  ];
  for (const skillLevel of skillLevels) {
    await prisma.skillLevel.upsert({
      where: { name: skillLevel.name },
      update: {
        minExp: skillLevel.minExp,
        maxExp: skillLevel.maxExp
      },
      create: {
        id: uuidv4(),
        name: skillLevel.name,
        minExp: skillLevel.minExp,
        maxExp: skillLevel.maxExp
      },
    });
  };

  // Skills
  const skills = ['ReactJs', 'Figma', 'NodeJs', 'Java', 'AWS', 'HTML', 'CSS'];
  for (const name of skills) {
    await prisma.skill.upsert({
      where: { name },
      update: {},
      create: {
        id: uuidv4(),
        name,
      },
    });
  }

  // Qualifications
  const qualifications = ['B.Tech', 'M.Tech', 'BCA', 'MCA', 'B.Sc', 'M.Sc', 'BBA', 'MBA', 'Diploma'];
  for (const name of qualifications) {
    await prisma.qualification.upsert({
      where: { name },
      update: {},
      create: {
        id: uuidv4(),
        name,
      },
    });
  }


  // Roles
  // const roles = ['TALENT_ACQUISITION', 'HIRING_MANAGER', 'ADMIN_IT', 'SUPERADMIN', 'LEADERSHIP'];
  // for (const role of roles) {
  //   await prisma.role.upsert({
  //     where: { name: role as any },
  //     update: {},
  //     create: { name: role as any },
  //   });
  // }

  console.log('✅ Seeded data updated');
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
