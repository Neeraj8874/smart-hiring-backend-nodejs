import fs from 'fs';
import path from 'path';
import pdfParse from 'pdf-parse';
import mammoth from 'mammoth';
import { createWorker } from 'tesseract.js';

type ResumeFields = {
  data: {
    name?: string;
    email?: string;
    phone?: string;
    skills: string[];
    experience?: string;
    education?: string;
    rawText?: string;
  } | null;
  success: boolean;
  error?: string | object;
};

// Enhanced skills database with more comprehensive list
const SKILLS_DB = [
  // Programming Languages
  'javascript', 'typescript', 'python', 'java', 'c++', 'c#', 'php', 'ruby', 'go', 'rust',
  'swift', 'kotlin', 'scala', 'r', 'matlab', 'perl', 'bash', 'shell scripting',
  
  // Frontend Technologies
  'react', 'angular', 'vue', 'vue.js', 'svelte', 'html', 'css', 'sass', 'less',
  'bootstrap', 'tailwind', 'material-ui', 'jquery', 'webpack', 'vite', 'next.js', 'nuxt.js',
  
  // Backend Technologies
  'node.js', 'express', 'fastify', 'nest.js', 'django', 'flask', 'spring', 'spring boot',
  'laravel', 'symfony', 'ruby on rails', 'asp.net', '.net core', 'fastapi',
  
  // Databases
  'mongodb', 'postgresql', 'mysql', 'sqlite', 'redis', 'elasticsearch', 'cassandra',
  'dynamodb', 'oracle', 'sql server', 'mariadb', 'neo4j', 'firebase firestore',
  
  // Cloud & DevOps
  'aws', 'azure', 'google cloud', 'gcp', 'docker', 'kubernetes', 'jenkins', 'gitlab ci',
  'github actions', 'terraform', 'ansible', 'vagrant', 'nginx', 'apache', 'linux', 'ubuntu',
  
  // Data & Analytics
  'machine learning', 'data science', 'artificial intelligence', 'deep learning',
  'tensorflow', 'pytorch', 'pandas', 'numpy', 'scikit-learn', 'tableau', 'power bi',
  'spark', 'hadoop', 'kafka', 'airflow',
  
  // Mobile Development
  'react native', 'flutter', 'ionic', 'xamarin', 'android', 'ios', 'swift ui', 'jetpack compose',
  
  // Testing & Quality
  'jest', 'cypress', 'selenium', 'puppeteer', 'junit', 'pytest', 'mocha', 'chai',
  'testing', 'unit testing', 'integration testing', 'e2e testing',
  
  // API & Communication
  'rest api', 'graphql', 'grpc', 'websockets', 'microservices', 'soap', 'api development',
  
  // Version Control & Collaboration
  'git', 'github', 'gitlab', 'bitbucket', 'svn', 'mercurial',
  
  // Project Management & Methodologies
  'agile', 'scrum', 'kanban', 'jira', 'confluence', 'trello', 'asana', 'waterfall',
  
  // Other Technical Skills
  'firebase', 'supabase', 'strapi', 'contentful', 'shopify', 'wordpress', 'drupal',
  'blockchain', 'ethereum', 'solidity', 'web3', 'cryptocurrency'
];

const extractEmail = (text: string): string | undefined => {
  // More comprehensive email regex
  const emailRegex = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g;
  const matches = text.match(emailRegex);
  
  if (matches) {
    // Filter out common false positives and return the first valid email
    const validEmails = matches.filter(email => 
      !email.includes('example.com') && 
      !email.includes('domain.com') &&
      !email.includes('email.com') &&
      email.length > 5
    );
    return validEmails[0];
  }
  
  return undefined;
};

const extractPhone = (text: string): string | undefined => {
  // Enhanced phone number patterns for different formats
  const phonePatterns = [
    // International format: +1-234-567-8900, +91 9876543210
    /(\+\d{1,3}[-.\s]?)?\d{10}/g,
    // US format: (123) 456-7890, 123-456-7890, 123.456.7890
    /(\(?\d{3}\)?[-.\s]?)?\d{3}[-.\s]?\d{4}/g,
    // Indian format: +91 98765 43210, 9876543210
    /(\+91[-.\s]?)?\d{5}[-.\s]?\d{5}/g,
  ];
  
  for (const pattern of phonePatterns) {
    const matches = text.match(pattern);
    if (matches) {
      // Return the first valid phone number (filter out short numbers)
      const validPhone = matches.find(phone => {
        const digitsOnly = phone.replace(/\D/g, '');
        return digitsOnly.length >= 10 && digitsOnly.length <= 15;
      });
      
      if (validPhone) {
        return validPhone.trim();
      }
    }
  }
  
  return undefined;
};

const extractSkills = (text: string): string[] => {
  const lowerText = text.toLowerCase();
  const foundSkills = new Set<string>();
  
  // Direct matching
  SKILLS_DB.forEach(skill => {
    const skillLower = skill.toLowerCase();
    if (lowerText.includes(skillLower)) {
      foundSkills.add(skill);
    }
  });
  
  // Handle variations and common abbreviations
  const skillVariations: { [key: string]: string[] } = {
    'javascript': ['js', 'javascript', 'java script'],
    'typescript': ['ts', 'typescript', 'type script'],
    'react': ['reactjs', 'react.js'],
    'node.js': ['nodejs', 'node js'],
    'vue.js': ['vuejs', 'vue js'],
    'next.js': ['nextjs', 'next js'],
    'asp.net': ['asp net', 'aspnet'],
    'c++': ['cpp', 'c plus plus'],
    'c#': ['csharp', 'c sharp'],
  };
  
  Object.entries(skillVariations).forEach(([mainSkill, variations]) => {
    variations.forEach(variation => {
      if (lowerText.includes(variation.toLowerCase())) {
        foundSkills.add(mainSkill);
      }
    });
  });
  
  return Array.from(foundSkills);
};

const extractName = (text: string): string | undefined => {
  const lines = text.split('\n').map(l => l.trim()).filter(l => l);
  
  console.log(`🔍 Name extraction - Total lines: ${lines.length}`);
  console.log(`🔍 First 3 lines:`, lines.slice(0, 3));
  
  // Strategy 0: Look for names in the very first line (highest priority)
  if (lines.length > 0) {
    const firstLine = lines[0];
    console.log(`🔍 Checking first line: "${firstLine}"`);
    // Skip lines that are clearly not names
    if (!(
      firstLine.includes('@') || // email
      firstLine.match(/\d{3,}/) || // phone numbers or long numbers
      firstLine.toLowerCase().includes('resume') ||
      firstLine.toLowerCase().includes('curriculum') ||
      firstLine.toLowerCase().includes('cv') ||
      firstLine.length < 2 ||
      firstLine.length > 50 ||
      firstLine.includes('http') ||
      firstLine.includes('www.') ||
      firstLine.toLowerCase().includes('objective') ||
      firstLine.toLowerCase().includes('summary') ||
      firstLine.toLowerCase().includes('profile') ||
      firstLine.toLowerCase().includes('software engineer') ||
      firstLine.toLowerCase().includes('developer') ||
      firstLine.toLowerCase().includes('engineer')
    )) {
      // Check if it looks like a name (2-4 words, proper case)
      const words = firstLine.split(/\s+/).filter(w => w.length > 0);
      console.log(`🔍 First line words:`, words);
      console.log(`🔍 Word count: ${words.length}, All words valid: ${words.every(word => /^[A-Za-z'.-]+$/.test(word))}, Has capitalized: ${words.some(word => word[0] === word[0].toUpperCase())}, All lowercase: ${words.every(word => word[0] === word[0].toLowerCase())}`);
      
      // More flexible name validation - accept lowercase names too
      if (
        words.length >= 2 && 
        words.length <= 4 && 
        words.every(word => /^[A-Za-z'.-]+$/.test(word)) &&
        (words.some(word => word[0] === word[0].toUpperCase()) || // At least one capitalized word
         words.every(word => word[0] === word[0].toUpperCase()) || // Or all words capitalized
         words.every(word => word[0] === word[0].toLowerCase())) // Or all words lowercase (common in OCR)
      ) {
        // Additional check: make sure it's not a job title
        const lowerLine = firstLine.toLowerCase();
        const isJobTitle = [
          'software engineer', 'software developer', 'senior software engineer', 'senior developer',
          'full stack developer', 'frontend developer', 'backend developer', 'web developer',
          'mobile developer', 'ios developer', 'android developer', 'data scientist',
          'data analyst', 'machine learning engineer', 'ai engineer', 'devops engineer',
          'cloud engineer', 'system administrator', 'database administrator', 'qa engineer',
          'test engineer', 'quality assurance', 'product manager', 'project manager',
          'technical lead', 'team lead', 'architect', 'consultant', 'freelancer'
        ].some(title => lowerLine.includes(title));
        
        if (!isJobTitle) {
          // Capitalize the name properly if it's in lowercase
          const capitalizedName = firstLine.split(' ').map(word => 
            word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
          ).join(' ');
          return capitalizedName;
        }
      }
    }
  }

  // Strategy 1: Look for names in the first few lines (traditional approach)
  for (let i = 0; i < Math.min(8, lines.length); i++) {
    const line = lines[i];
    
    // Skip lines that are clearly not names
    if (
      line.includes('@') || // email
      line.match(/\d{3,}/) || // phone numbers or long numbers
      line.toLowerCase().includes('resume') ||
      line.toLowerCase().includes('curriculum') ||
      line.toLowerCase().includes('cv') ||
      line.length < 2 ||
      line.length > 50 ||
      line.includes('http') ||
      line.includes('www.') ||
      line.toLowerCase().includes('objective') ||
      line.toLowerCase().includes('summary') ||
      line.toLowerCase().includes('profile') ||
      line.toLowerCase().includes('software engineer') ||
      line.toLowerCase().includes('developer') ||
      line.toLowerCase().includes('engineer')
    ) {
      continue;
    }
    
    // Check if it looks like a name (2-4 words, proper case)
    const words = line.split(/\s+/).filter(w => w.length > 0);
    if (
      words.length >= 2 && 
      words.length <= 4 && 
      words.every(word => /^[A-Za-z'.-]+$/.test(word)) &&
      words.some(word => word[0] === word[0].toUpperCase()) // At least one capitalized word
    ) {
      // Additional check: make sure it's not a job title
      const lowerLine = line.toLowerCase();
      const isJobTitle = [
        'software engineer', 'software developer', 'senior software engineer', 'senior developer',
        'full stack developer', 'frontend developer', 'backend developer', 'web developer',
        'mobile developer', 'ios developer', 'android developer', 'data scientist',
        'data analyst', 'machine learning engineer', 'ai engineer', 'devops engineer',
        'cloud engineer', 'system administrator', 'database administrator', 'qa engineer',
        'test engineer', 'quality assurance', 'product manager', 'project manager',
        'technical lead', 'team lead', 'architect', 'consultant', 'freelancer'
      ].some(title => lowerLine.includes(title));
      
      if (!isJobTitle) {
        return line;
      }
    }
  }
  
  // Strategy 2: Look for names throughout the document using pattern matching
  const namePatterns = [
    // Pattern: FirstName LastName (most common)
    /\b[A-Z][a-z]+ [A-Z][a-z]+\b/g,
    // Pattern: FirstName MiddleName LastName
    /\b[A-Z][a-z]+ [A-Z][a-z]+ [A-Z][a-z]+\b/g,
    // Pattern: FirstName M. LastName (with middle initial)
    /\b[A-Z][a-z]+ [A-Z]\. [A-Z][a-z]+\b/g,
    // Pattern: F. LastName (with first initial)
    /\b[A-Z]\. [A-Z][a-z]+\b/g,
    // Pattern: LastName, FirstName (comma separated)
    /\b[A-Z][a-z]+, [A-Z][a-z]+\b/g
  ];
  
  const potentialNames: string[] = [];
  
  namePatterns.forEach(pattern => {
    const matches = text.match(pattern);
    if (matches) {
      potentialNames.push(...matches);
    }
  });
  
  // Filter out common false positives
  const filteredNames = potentialNames.filter(name => {
    const lowerName = name.toLowerCase();
    return !(
      lowerName.includes('email') ||
      lowerName.includes('phone') ||
      lowerName.includes('address') ||
      lowerName.includes('experience') ||
      lowerName.includes('education') ||
      lowerName.includes('skills') ||
      lowerName.includes('objective') ||
      lowerName.includes('summary') ||
      lowerName.includes('profile') ||
      lowerName.includes('resume') ||
      lowerName.includes('curriculum') ||
      lowerName.includes('cv') ||
      lowerName.includes('linkedin') ||
      lowerName.includes('github') ||
      lowerName.includes('portfolio') ||
      lowerName.includes('website') ||
      lowerName.includes('www') ||
      lowerName.includes('http') ||
      lowerName.includes('@') ||
      lowerName.match(/\d/) || // Contains numbers
      lowerName.length < 3 || // Too short
      lowerName.length > 50 || // Too long
      lowerName.split(' ').length > 4 // Too many words
    );
  });
  
  // Strategy 3: Look for names in specific sections (header, contact info)
  const headerSection = lines.slice(0, 10).join(' ');
  const contactSection = text.match(/(?:contact|personal|info)[\s\S]{0,200}/i)?.[0] || '';
  
  const sectionsToCheck = [headerSection, contactSection];
  
  sectionsToCheck.forEach(section => {
    namePatterns.forEach(pattern => {
      const matches = section.match(pattern);
      if (matches) {
        matches.forEach(match => {
          const cleanMatch = match.replace(/[^\w\s.-]/g, '').trim();
          if (cleanMatch && !filteredNames.includes(cleanMatch)) {
            filteredNames.push(cleanMatch);
          }
        });
      }
    });
  });
  
  // Strategy 4: Look for names near email addresses (common pattern)
  const emailPattern = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g;
  const emails = text.match(emailPattern) || [];
  
  emails.forEach(email => {
    const emailIndex = text.indexOf(email);
    const beforeEmail = text.substring(Math.max(0, emailIndex - 100), emailIndex);
    const afterEmail = text.substring(emailIndex + email.length, emailIndex + email.length + 100);
    
    const context = beforeEmail + ' ' + afterEmail;
    namePatterns.forEach(pattern => {
      const matches = context.match(pattern);
      if (matches) {
        matches.forEach(match => {
          const cleanMatch = match.replace(/[^\w\s.-]/g, '').trim();
          if (cleanMatch && !filteredNames.includes(cleanMatch)) {
            filteredNames.push(cleanMatch);
          }
        });
      }
    });
  });
  
  // Strategy 5: Look for names in the first line of each major section
  const sectionHeaders = ['experience', 'education', 'skills', 'projects', 'achievements', 'certifications'];
  sectionHeaders.forEach(header => {
    const headerRegex = new RegExp(`\\b${header}\\b[\\s\\S]{0,50}`, 'gi');
    const sectionMatch = text.match(headerRegex);
    if (sectionMatch) {
      const sectionText = sectionMatch[0];
      namePatterns.forEach(pattern => {
        const matches = sectionText.match(pattern);
        if (matches) {
          matches.forEach(match => {
            const cleanMatch = match.replace(/[^\w\s.-]/g, '').trim();
            if (cleanMatch && !filteredNames.includes(cleanMatch)) {
              filteredNames.push(cleanMatch);
            }
          });
        }
      });
    }
  });
  
  // Score and rank potential names
  const scoredNames = filteredNames.map(name => {
    let score = 0;
    const words = name.split(/\s+/);
    
    // Length scoring (prefer 2-3 words)
    if (words.length === 2) score += 3;
    else if (words.length === 3) score += 2;
    else if (words.length === 1) score += 1;
    
    // Position scoring (names at the beginning get much higher scores)
    const nameIndex = text.indexOf(name);
    const textLength = text.length;
    const positionScore = Math.max(0, 15 - (nameIndex / textLength) * 15); // Increased weight even more
    score += positionScore;
    
    // Header section bonus (first 20% of document)
    const headerThreshold = textLength * 0.2;
    if (nameIndex < headerThreshold) {
      score += 8; // Increased bonus for header names
    }
    
    // First line bonus (highest priority)
    const firstLine = text.split('\n')[0];
    if (firstLine.includes(name)) {
      score += 10; // Very high bonus for first line
    }
    
    // Capitalization scoring
    if (words.every(word => word[0] === word[0].toUpperCase())) score += 2;
    
    // Name pattern scoring (prefer traditional name patterns)
    if (words.length === 2 && words.every(word => /^[A-Z][a-z]+$/.test(word))) {
      score += 3; // Bonus for FirstName LastName pattern
    }
    
    // Penalize technical terms and common false positives
    const lowerName = name.toLowerCase();
    const technicalTerms = [
      'kafka', 'react', 'spring', 'boot', 'java', 'javascript', 'python', 'node',
      'angular', 'vue', 'express', 'mysql', 'mongodb', 'postgres', 'aws', 'docker',
      'kubernetes', 'jenkins', 'git', 'github', 'gitlab', 'jira', 'maven', 'gradle',
      'html', 'css', 'bootstrap', 'jquery', 'typescript', 'php', 'ruby', 'go',
      'swift', 'kotlin', 'scala', 'rust', 'c++', 'c#', 'dotnet', 'django', 'flask',
      'laravel', 'symfony', 'rails', 'express', 'hibernate', 'jpa', 'jdbc', 'jwt',
      'oauth', 'rest', 'api', 'graphql', 'microservices', 'agile', 'scrum', 'devops'
    ];
    
    // Penalize job titles and professional terms
    const jobTitles = [
      'software engineer', 'software developer', 'senior software engineer', 'senior developer',
      'full stack developer', 'frontend developer', 'backend developer', 'web developer',
      'mobile developer', 'ios developer', 'android developer', 'data scientist',
      'data analyst', 'machine learning engineer', 'ai engineer', 'devops engineer',
      'cloud engineer', 'system administrator', 'database administrator', 'qa engineer',
      'test engineer', 'quality assurance', 'product manager', 'project manager',
      'technical lead', 'team lead', 'architect', 'consultant', 'freelancer',
      'intern', 'internship', 'trainee', 'junior', 'senior', 'lead', 'principal',
      'director', 'manager', 'coordinator', 'specialist', 'analyst', 'consultant'
    ];
    
    technicalTerms.forEach(term => {
      if (lowerName.includes(term)) {
        score -= 10; // Heavy penalty for technical terms
      }
    });
    
    // Heavy penalty for job titles
    jobTitles.forEach(title => {
      if (lowerName.includes(title)) {
        score -= 15; // Very heavy penalty for job titles
      }
    });
    
    // Penalize common false positives
    if (lowerName.includes('university') || lowerName.includes('college') || 
        lowerName.includes('company') || lowerName.includes('corporation') ||
        lowerName.includes('inc') || lowerName.includes('ltd') ||
        lowerName.includes('corp') || lowerName.includes('llc')) {
      score -= 5;
    }
    
    // Penalize names that appear in skills/technical sections
    const skillsKeywords = ['skills', 'frameworks', 'languages', 'databases', 'tools', 'technologies'];
    const nameContext = text.substring(Math.max(0, nameIndex - 100), nameIndex + 100).toLowerCase();
    skillsKeywords.forEach(keyword => {
      if (nameContext.includes(keyword)) {
        score -= 8; // Penalty for appearing near skills sections
      }
    });
    
    // Heavy penalty for names that appear near contact information (LinkedIn, GitHub, etc.)
    const contactKeywords = ['linkedin', 'github', 'portfolio', 'website', 'email', 'phone', 'contact', 'address'];
    contactKeywords.forEach(keyword => {
      if (nameContext.includes(keyword)) {
        score -= 12; // Heavy penalty for appearing near contact info
      }
    });
    
    // Extra heavy penalty for names appearing after contact icons or labels
    const contactIcons = ['@', '📧', '📱', '🔗', '💼', '🌐'];
    contactIcons.forEach(icon => {
      if (nameContext.includes(icon)) {
        score -= 15; // Very heavy penalty for appearing after contact icons
      }
    });
    
    // Extra heavy penalty for names that appear after contact labels
    const contactLabels = ['linkedin:', 'github:', 'portfolio:', 'website:', 'email:', 'phone:'];
    contactLabels.forEach(label => {
      if (nameContext.includes(label)) {
        score -= 20; // Very heavy penalty for appearing after contact labels
      }
    });
    
    
    return { name, score };
  });
  
  // Sort by score and return the highest scoring name
  scoredNames.sort((a, b) => b.score - a.score);
  
  if (scoredNames.length > 0 && scoredNames[0].score > 0) {
    return scoredNames[0].name;
  }
  
  // Strategy 6: Fallback - Look for any capitalized words that might be names
  // This is a last resort for very difficult cases
  const fallbackPatterns = [
    // Look for any sequence of 2-3 capitalized words
    /\b[A-Z][a-z]+ [A-Z][a-z]+\b/g,
    // Look for single capitalized words that might be names
    /\b[A-Z][a-z]{2,}\b/g
  ];
  
  const fallbackNames: string[] = [];
  const technicalTerms = [
    'kafka', 'react', 'spring', 'boot', 'java', 'javascript', 'python', 'node',
    'angular', 'vue', 'express', 'mysql', 'mongodb', 'postgres', 'aws', 'docker',
    'kubernetes', 'jenkins', 'git', 'github', 'gitlab', 'jira', 'maven', 'gradle',
    'html', 'css', 'bootstrap', 'jquery', 'typescript', 'php', 'ruby', 'go',
    'swift', 'kotlin', 'scala', 'rust', 'c++', 'c#', 'dotnet', 'django', 'flask',
    'laravel', 'symfony', 'rails', 'express', 'hibernate', 'jpa', 'jdbc', 'jwt',
    'oauth', 'rest', 'api', 'graphql', 'microservices', 'agile', 'scrum', 'devops',
    'university', 'college', 'company', 'corporation', 'inc', 'ltd', 'corp', 'llc'
  ];
  
  const jobTitles = [
    'software engineer', 'software developer', 'senior software engineer', 'senior developer',
    'full stack developer', 'frontend developer', 'backend developer', 'web developer',
    'mobile developer', 'ios developer', 'android developer', 'data scientist',
    'data analyst', 'machine learning engineer', 'ai engineer', 'devops engineer',
    'cloud engineer', 'system administrator', 'database administrator', 'qa engineer',
    'test engineer', 'quality assurance', 'product manager', 'project manager',
    'technical lead', 'team lead', 'architect', 'consultant', 'freelancer',
    'intern', 'internship', 'trainee', 'junior', 'senior', 'lead', 'principal',
    'director', 'manager', 'coordinator', 'specialist', 'analyst', 'consultant'
  ];
  
  fallbackPatterns.forEach(pattern => {
    const matches = text.match(pattern);
    if (matches) {
      matches.forEach(match => {
        const cleanMatch = match.trim();
        const lowerMatch = cleanMatch.toLowerCase();
        
        // Check if it's a technical term or job title
        const isTechnicalTerm = technicalTerms.some(term => lowerMatch.includes(term));
        const isJobTitle = jobTitles.some(title => lowerMatch.includes(title));
        
        if (cleanMatch && 
            cleanMatch.length > 2 && 
            cleanMatch.length < 30 &&
            !cleanMatch.match(/\d/) && // No numbers
            !isTechnicalTerm && // Not a technical term
            !isJobTitle && // Not a job title
            !cleanMatch.toLowerCase().includes('email') &&
            !cleanMatch.toLowerCase().includes('phone') &&
            !cleanMatch.toLowerCase().includes('address') &&
            !cleanMatch.toLowerCase().includes('experience') &&
            !cleanMatch.toLowerCase().includes('education') &&
            !cleanMatch.toLowerCase().includes('skills') &&
            !cleanMatch.toLowerCase().includes('objective') &&
            !cleanMatch.toLowerCase().includes('summary') &&
            !cleanMatch.toLowerCase().includes('profile') &&
            !cleanMatch.toLowerCase().includes('resume') &&
            !cleanMatch.toLowerCase().includes('curriculum') &&
            !cleanMatch.toLowerCase().includes('cv') &&
            !cleanMatch.toLowerCase().includes('linkedin') &&
            !cleanMatch.toLowerCase().includes('github') &&
            !cleanMatch.toLowerCase().includes('portfolio') &&
            !cleanMatch.toLowerCase().includes('website') &&
            !cleanMatch.toLowerCase().includes('www') &&
            !cleanMatch.toLowerCase().includes('http') &&
            !cleanMatch.toLowerCase().includes('@') &&
            !fallbackNames.includes(cleanMatch)) {
          fallbackNames.push(cleanMatch);
        }
      });
    }
  });
  
  // Score fallback names and return the best one
  if (fallbackNames.length > 0) {
    const scoredFallbackNames = fallbackNames.map(name => {
      let score = 0;
      const nameIndex = text.indexOf(name);
      const textLength = text.length;
      
      // Position scoring (prefer names at the beginning)
      const positionScore = Math.max(0, 10 - (nameIndex / textLength) * 10);
      score += positionScore;
      
      // Header section bonus
      const headerThreshold = textLength * 0.2;
      if (nameIndex < headerThreshold) {
        score += 5;
      }
      
      // First line bonus
      const firstLine = text.split('\n')[0];
      if (firstLine.includes(name)) {
        score += 5;
      }
      
      return { name, score };
    });
    
    scoredFallbackNames.sort((a, b) => b.score - a.score);
    return scoredFallbackNames[0].name;
  }
  
  return undefined;
};

const extractExperience = (text: string): string | undefined => {
  const experienceKeywords = ['experience', 'work history', 'employment', 'career', 'professional'];
  const lines = text.split('\n');
  
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].toLowerCase();
    if (experienceKeywords.some(keyword => line.includes(keyword))) {
      // Extract next few lines as experience summary
      const experienceLines = lines.slice(i, i + 5)
        .map(l => l.trim())
        .filter(l => l.length > 0)
        .slice(0, 3); // First 3 relevant lines
      
      return experienceLines.join(' ').substring(0, 200) + '...';
    }
  }
  
  return undefined;
};

const extractEducation = (text: string): string | undefined => {
  const educationKeywords = ['education', 'qualification', 'degree', 'university', 'college', 'school'];
  const lines = text.split('\n');
  
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].toLowerCase();
    if (educationKeywords.some(keyword => line.includes(keyword))) {
      // Extract next few lines as education summary
      const educationLines = lines.slice(i, i + 4)
        .map(l => l.trim())
        .filter(l => l.length > 0)
        .slice(0, 2); // First 2 relevant lines
      
      return educationLines.join(' ').substring(0, 150) + '...';
    }
  }
  
  return undefined;
};

const validateExtractedData = (data: any): boolean => {
  // At minimum, we need either email or name to consider parsing successful
  return !!(data.email || data.name);
};

export const parseFileWithOCR = async (filePath: string): Promise<ResumeFields> => {
  try {
    // Check if file exists
    if (!fs.existsSync(filePath)) {
      return {
        data: null,
        success: false,
        error: 'File not found'
      };
    }

    const ext = path.extname(filePath).toLowerCase();
    let rawText = '';

    // Parse file based on extension
    try {
      if (ext === '.pdf') {
        const buffer = fs.readFileSync(filePath);
        const data = await pdfParse(buffer);
        rawText = data.text;
        
        // If PDF text extraction fails or returns minimal text, try OCR
        if (!rawText || rawText.trim().length < 50) {
          console.log(`⚠️ PDF text extraction returned minimal text, trying OCR...`);
          try {
            const worker = await createWorker('eng');
            const { data: { text } } = await worker.recognize(buffer);
            await worker.terminate();
            rawText = text;
            console.log(`✅ OCR extraction successful`);
          } catch (ocrError) {
            console.log(`❌ OCR failed:`, ocrError);
          }
        }
      } else if (ext === '.docx') {
        const result = await mammoth.extractRawText({ path: filePath });
        rawText = result.value;
      } else if (ext === '.doc') {
        // For .doc files, try with mammoth (limited support)
        try {
          const result = await mammoth.extractRawText({ path: filePath });
          rawText = result.value;
        } catch (docError) {
          throw new Error('DOC file format not fully supported. Please use DOCX or PDF.');
        }
      } else if (ext === '.txt') {
        rawText = fs.readFileSync(filePath, 'utf-8');
      } else {
        throw new Error(`Unsupported file format: ${ext}. Only PDF, DOCX, DOC, and TXT files are supported.`);
      }
    } catch (parseError: any) {
      console.error(`❌ Failed to parse ${path.basename(filePath)}:`, parseError.message);
      return {
        data: null,
        success: false,
        error: `File parsing failed: ${parseError.message}`
      };
    }

    // Check if we extracted any meaningful text
    if (!rawText || rawText.trim().length < 10) {
      return {
        data: null,
        success: false,
        error: 'No readable text found in the document'
      };
    }

    // Debug: Log the first few lines of extracted text
    const firstLines = rawText.split('\n').slice(0, 5).map(line => line.trim()).filter(line => line);
    console.log(`🔍 First 5 lines of extracted text:`, firstLines);

    // Extract information
    const extractedData = {
      name: extractName(rawText),
      email: extractEmail(rawText),
      phone: extractPhone(rawText),
      skills: extractSkills(rawText),
      experience: extractExperience(rawText),
      education: extractEducation(rawText),
      rawText: rawText.substring(0, 1000) + '...', // Store first 1000 chars for debugging
    };

    // Validate that we extracted meaningful data
    if (!validateExtractedData(extractedData)) {
      return {
        data: extractedData,
        success: false,
        error: 'Unable to extract essential information (name or email) from the resume'
      };
    }

    console.log(`✅ Successfully parsed ${path.basename(filePath)}`);
    console.log(`   - Name: ${extractedData.name || 'Not found'}`);
    console.log(`   - Email: ${extractedData.email || 'Not found'}`);
    console.log(`   - Phone: ${extractedData.phone || 'Not found'}`);
    console.log(`   - Skills: ${extractedData.skills.length} found`);

    return {
      data: extractedData,
      success: true
    };

  } catch (error: any) {
    console.error(`❌ Unexpected error parsing ${path.basename(filePath)}:`, error);
    return {
      data: null,
      success: false,
      error: `Unexpected error: ${error.message}`
    };
  }
};