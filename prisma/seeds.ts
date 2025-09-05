import { PrismaClient } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting comprehensive seed data creation...');

  // Job Roles - Comprehensive list
  const jobRoles = [
    'Software Developer',
    'Senior Software Developer', 
    'Lead Software Developer',
    'Principal Software Developer',
    'Engineering Manager',
    'Technical Lead',
    'Frontend Developer',
    'Backend Developer',
    'Full Stack Developer',
    'DevOps Engineer',
    'Data Engineer',
    'Data Scientist',
    'Machine Learning Engineer',
    'QA Engineer',
    'Senior QA Engineer',
    'Product Manager',
    'UI/UX Designer',
    'System Administrator',
    'Database Administrator',
    'Cloud Architect',
    'Security Engineer',
    'Mobile Developer',
    'iOS Developer',
    'Android Developer'
  ];
  
  console.log('📝 Creating job roles...');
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

  // Countries - Extended list
  const countries = [
    { name: 'India', currency: 'INR', currencySymbol: '₹' },
    { name: 'USA', currency: 'USD', currencySymbol: '$' },
    { name: 'Canada', currency: 'CAD', currencySymbol: '$' },
    { name: 'Colombia', currency: 'COP', currencySymbol: '$' },
    { name: 'Serbia', currency: 'RSD', currencySymbol: 'дин.' },
    { name: 'United Kingdom', currency: 'GBP', currencySymbol: '£' },
    { name: 'Germany', currency: 'EUR', currencySymbol: '€' },
    { name: 'France', currency: 'EUR', currencySymbol: '€' },
    { name: 'Australia', currency: 'AUD', currencySymbol: '$' },
    { name: 'Japan', currency: 'JPY', currencySymbol: '¥' },
    { name: 'Singapore', currency: 'SGD', currencySymbol: '$' },
    { name: 'Brazil', currency: 'BRL', currencySymbol: 'R$' },
    { name: 'Mexico', currency: 'MXN', currencySymbol: '$' },
    { name: 'Argentina', currency: 'ARS', currencySymbol: '$' },
    { name: 'Chile', currency: 'CLP', currencySymbol: '$' },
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
  const jobTypes = ['Remote', 'Hybrid', 'OnSite', 'Flexible'];
  console.log('🏢 Creating job types...');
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

  // Customers - Extended list
  const customers = [
    'Tonic', 'EZCorp', 'JCP', 'Balsamiq'
  ];
  console.log('🏢 Creating customers...');
  for (const name of customers) {
    await prisma.customer.upsert({
      where: { name },
      update: {},
      create: {
        id: uuidv4(),
        name,
      },
    });
  }

  // Employment Type
  const employmentType = ['Full-Time', 'Part-Time', 'Contract', 'Internship', 'Freelance', 'Consultant'];
  console.log('💼 Creating employment types...');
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
  const workingCondition = [
    '5-day Work Week', '4-day Work Week', 'Night Shift', 'Day Shift',
    'Flexible Hours', 'Rotating Shifts', 'Weekend Work', 'On-call'
  ];
  console.log('⏰ Creating working conditions...');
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
    { name: 'BEGINNER', minExp: 0, maxExp: 2 },
    { name: 'JUNIOR', minExp: 1, maxExp: 3 },
    { name: 'INTERMEDIATE', minExp: 3, maxExp: 5 },
    { name: 'SENIOR', minExp: 5, maxExp: 8 },
    { name: 'LEAD', minExp: 8, maxExp: 12 },
    { name: 'EXPERT', minExp: 10, maxExp: null }, // open-ended
  ];
  console.log('📊 Creating skill levels...');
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

  // Skills - Comprehensive list
  const skills = [
    // Frontend
    'React', 'Vue.js', 'Angular', 'JavaScript', 'TypeScript', 'HTML', 'CSS', 'SASS', 'SCSS',
    'Tailwind CSS', 'Bootstrap', 'jQuery', 'Next.js', 'Nuxt.js', 'Gatsby',
    
    // Backend
    'Node.js', 'Express.js', 'NestJS', 'Java', 'Spring Boot', 'Python', 'Django', 'Flask',
    'C#', '.NET', 'ASP.NET', 'PHP', 'Laravel', 'Ruby', 'Ruby on Rails', 'Go', 'Rust',
    
    // Databases
    'PostgreSQL', 'MySQL', 'MongoDB', 'Redis', 'SQLite', 'Oracle', 'SQL Server',
    
    // Cloud & DevOps
    'AWS', 'Azure', 'Google Cloud', 'Docker', 'Kubernetes', 'Jenkins', 'GitLab CI',
    'Terraform', 'Ansible', 'Linux', 'Bash', 'PowerShell',
    
    // Mobile
    'React Native', 'Flutter', 'iOS', 'Android', 'Swift', 'Kotlin', 'Xamarin',
    
    // Data & AI
    'Python', 'R', 'TensorFlow', 'PyTorch', 'Pandas', 'NumPy', 'Scikit-learn',
    'Apache Spark', 'Hadoop', 'Kafka', 'Elasticsearch',
    
    // Design & Tools
    'Figma', 'Adobe XD', 'Sketch', 'Photoshop', 'Illustrator', 'Git', 'Jira', 'Confluence'
  ];
  console.log('🛠️ Creating skills...');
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
  const qualifications = [
    'B.Tech', 'M.Tech', 'BCA', 'MCA', 'B.Sc', 'M.Sc', 'BBA', 'MBA', 'Diploma',
    'B.E', 'M.E', 'B.Com', 'M.Com', 'B.A', 'M.A', 'Ph.D', 'Certification',
    'High School', 'Associate Degree', 'Bachelor Degree', 'Master Degree',
    'Professional Certification', 'Bootcamp', 'Self-taught'
  ];
  console.log('🎓 Creating qualifications...');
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


  // Seniority Levels
  const seniorityLevels = [
    { name: 'Entry Level', minExp: 0, maxExp: 2, description: '0-2 years experience' },
    { name: 'Junior', minExp: 1, maxExp: 3, description: '1-3 years experience' },
    { name: 'Mid Level', minExp: 3, maxExp: 5, description: '3-5 years experience' },
    { name: 'Senior', minExp: 5, maxExp: 8, description: '5-8 years experience' },
    { name: 'Lead', minExp: 8, maxExp: 12, description: '8-12 years experience' },
    { name: 'Principal', minExp: 12, maxExp: null, description: '12+ years experience' }
  ];
  console.log('👔 Creating seniority levels...');
  for (const level of seniorityLevels) {
    await prisma.seniorityLevel.upsert({
      where: { name: level.name },
      update: {
        minExp: level.minExp,
        maxExp: level.maxExp,
        description: level.description
      },
      create: {
        id: uuidv4(),
        name: level.name,
        minExp: level.minExp,
        maxExp: level.maxExp,
        description: level.description
      },
    });
  }

  // Departments
  const departments = [
    'Engineering', 'Product', 'Design', 'Marketing', 'Sales', 'HR', 'Finance',
    'Operations', 'Customer Success', 'Data Science', 'DevOps', 'QA', 'Security'
  ];
  console.log('🏢 Creating departments...');
  for (const name of departments) {
    await prisma.department.upsert({
      where: { name },
      update: {},
      create: {
        id: uuidv4(),
        name,
      },
    });
  }

  // Domains
  const domains = [
    'Technology', 'Healthcare', 'Finance', 'E-commerce', 'Education', 'Manufacturing',
    'Real Estate', 'Media & Entertainment', 'Travel & Hospitality', 'Automotive',
    'Energy', 'Telecommunications', 'Government', 'Non-profit', 'Consulting'
  ];
  console.log('🌐 Creating domains...');
  for (const name of domains) {
    await prisma.domain.upsert({
      where: { name },
      update: {},
      create: {
        id: uuidv4(),
        name,
      },
    });
  }

  // Benefits & Perks
  const benefitsPerks = [
    'Health Insurance', 'Dental Insurance', 'Vision Insurance', 'Life Insurance',
    '401(k) Matching', 'Stock Options', 'Flexible PTO', 'Work From Home',
    'Gym Membership', 'Free Meals', 'Transportation Allowance', 'Learning Budget',
    'Maternity/Paternity Leave', 'Childcare Support', 'Mental Health Support',
    'Professional Development', 'Conference Attendance', 'Equipment Allowance'
  ];
  console.log('🎁 Creating benefits & perks...');
  for (const name of benefitsPerks) {
    await prisma.benefitsPerks.upsert({
      where: { name },
      update: {},
      create: {
        id: uuidv4(),
        name,
      },
    });
  }

  // Create sample projects for customers
  // console.log('📁 Creating sample projects...');
  // const allCustomers = await prisma.customer.findMany();
  // const projectTemplates = [
  //   { name: 'Web Development', description: 'Frontend and backend web development project' },
  //   { name: 'Mobile App', description: 'iOS and Android mobile application development' },
  //   { name: 'Data Analytics', description: 'Data analysis and reporting project' },
  //   { name: 'DevOps', description: 'Infrastructure and deployment automation' },
  //   { name: 'AI/ML', description: 'Machine learning and artificial intelligence project' },
  //   { name: 'E-commerce Platform', description: 'Online shopping platform development' },
  //   { name: 'API Development', description: 'RESTful API and microservices development' },
  //   { name: 'Cloud Migration', description: 'Legacy system migration to cloud' }
  // ];

  // for (const customer of allCustomers) {
  //   // Create 2-3 projects per customer
  //   const numProjects = Math.floor(Math.random() * 3) + 2;
  //   const selectedProjects = projectTemplates.sort(() => 0.5 - Math.random()).slice(0, numProjects);
    
  //   for (const projectTemplate of selectedProjects) {
  //     await prisma.project.upsert({
  //       where: { 
  //         customer_project_unique: {
  //           customerId: customer.id,
  //           name: `${projectTemplate.name} - ${customer.name}`
  //         }
  //       },
  //       update: {},
  //       create: {
  //         id: uuidv4(),
  //         name: `${projectTemplate.name} - ${customer.name}`,
  //         description: projectTemplate.description,
  //         customerId: customer.id,
  //         isActive: true
  //       },
  //     });
  //   }
  // }

  // Roles & Permissions
  const roles = [
    { name: 'SUPERADMIN', key: 'superadmin' },
    { name: 'ADMIN', key: 'admin' },
    { name: 'HIRING MANAGER', key: 'hiring_manager' },
    { name: 'TALENT ACQUISITION', key: 'talent_acquisition' },
    { name: 'RECRUITER', key: 'recruiter' },
    { name: 'INTERVIEWER', key: 'interviewer' },
    { name: 'VIEWER', key: 'viewer' }
  ];
  console.log('👥 Creating roles...');
  for (const role of roles) {
    await prisma.role.upsert({
      where: { key: role.key },
      update: { name: role.name },
      create: {
        id: uuidv4(),
        name: role.name,
        key: role.key,
      },
    });
  }

  // Resources
  const resources = [
    { name: 'JOB', description: 'Job management' },
    { name: 'CANDIDATE', description: 'Candidate management' },
    { name: 'DASHBOARD', description: 'Dashboard management' },
    { name: 'SETTINGS', description: 'Settings management' },
    { name: 'ADMIN', description: 'Admin management' },
    { name: 'REPORT', description: 'Report management' }
  ];
  console.log('📋 Creating resources...');
  for (const resource of resources) {
    await prisma.resource.upsert({
      where: { name: resource.name },
      update: { description: resource.description },
      create: {
        id: uuidv4(),
        name: resource.name,
        description: resource.description,
      },
    });
  }

  // Permissions
  const permissions = [
    { name: 'CREATE JOB', key: 'CREATE_JOB', resourceName: 'JOB' },
    { name: 'READ JOB', key: 'READ_JOB', resourceName: 'JOB' },
    { name: 'UPDATE JOB', key: 'UPDATE_JOB', resourceName: 'JOB' },
    { name: 'DELETE JOB', key: 'DELETE_JOB', resourceName: 'JOB' },
    { name: 'CREATE CANDIDATE', key: 'CREATE_CANDIDATE', resourceName: 'CANDIDATE' },
    { name: 'READ CANDIDATE', key: 'READ_CANDIDATE', resourceName: 'CANDIDATE' },
    { name: 'UPDATE CANDIDATE', key: 'UPDATE_CANDIDATE', resourceName: 'CANDIDATE' },
    { name: 'DELETE CANDIDATE', key: 'DELETE_CANDIDATE', resourceName: 'CANDIDATE' },
    { name: 'CREATE DASHBOARD', key: 'CREATE_DASHBOARD', resourceName: 'DASHBOARD' },
    { name: 'READ DASHBOARD', key: 'READ_DASHBOARD', resourceName: 'DASHBOARD' },
    { name: 'UPDATE DASHBOARD', key: 'UPDATE_DASHBOARD', resourceName: 'DASHBOARD' },
    { name: 'DELETE DASHBOARD', key: 'DELETE_DASHBOARD', resourceName: 'DASHBOARD' },
    { name: 'CREATE SETTINGS', key: 'CREATE_SETTINGS', resourceName: 'SETTINGS' },
    { name: 'READ SETTINGS', key: 'READ_SETTINGS', resourceName: 'SETTINGS' },
    { name: 'UPDATE SETTINGS', key: 'UPDATE_SETTINGS', resourceName: 'SETTINGS' },
    { name: 'DELETE SETTINGS', key: 'DELETE_SETTINGS', resourceName: 'SETTINGS' },
    { name: 'CREATE ADMIN', key: 'CREATE_ADMIN', resourceName: 'ADMIN' },
    { name: 'READ ADMIN', key: 'READ_ADMIN', resourceName: 'ADMIN' },
    { name: 'UPDATE ADMIN', key: 'UPDATE_ADMIN', resourceName: 'ADMIN' },
    { name: 'DELETE ADMIN', key: 'DELETE_ADMIN', resourceName: 'ADMIN' },
    { name: 'CREATE REPORT', key: 'CREATE_REPORT', resourceName: 'REPORT' },
    { name: 'READ REPORT', key: 'READ_REPORT', resourceName: 'REPORT' },
    { name: 'UPDATE REPORT', key: 'UPDATE_REPORT', resourceName: 'REPORT' },
    { name: 'DELETE REPORT', key: 'DELETE_REPORT', resourceName: 'REPORT' },
  ];
  console.log('🔐 Creating permissions...');
  for (const permission of permissions) {
    const resource = await prisma.resource.findUnique({ where: { name: permission.resourceName } });
    if (resource) {
      await prisma.permission.upsert({
        where: { key: permission.key },
        update: { name: permission.name, resourceId: resource.id },
        create: {
          id: uuidv4(),
          name: permission.name,
          key: permission.key,
          resourceId: resource.id,
        },
      });
    }
  }

  console.log('✅ Comprehensive seed data created successfully!');
  console.log('📊 Summary:');
  console.log(`   - Job Roles: ${jobRoles.length}`);
  console.log(`   - Countries: ${countries.length}`);
  console.log(`   - Job Types: ${jobTypes.length}`);
  console.log(`   - Customers: ${customers.length}`);
  console.log(`   - Employment Types: ${employmentType.length}`);
  console.log(`   - Working Conditions: ${workingCondition.length}`);
  console.log(`   - Skill Levels: ${skillLevels.length}`);
  console.log(`   - Skills: ${skills.length}`);
  console.log(`   - Qualifications: ${qualifications.length}`);
  console.log(`   - Seniority Levels: ${seniorityLevels.length}`);
  console.log(`   - Departments: ${departments.length}`);
  console.log(`   - Domains: ${domains.length}`);
  console.log(`   - Benefits & Perks: ${benefitsPerks.length}`);
  console.log(`   - Roles: ${roles.length}`);
  console.log(`   - Resources: ${resources.length}`);
  console.log(`   - Permissions: ${permissions.length}`);
  // console.log(`   - Projects: Created for each customer`);
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
