import fs from 'fs';
import path from 'path';
import pdfParse from 'pdf-parse';
import mammoth from 'mammoth';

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
      line.toLowerCase().includes('profile')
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
      return line;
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
    
    // Position scoring (names at the beginning get higher scores)
    const nameIndex = text.indexOf(name);
    const textLength = text.length;
    const positionScore = Math.max(0, 5 - (nameIndex / textLength) * 5);
    score += positionScore;
    
    // Capitalization scoring
    if (words.every(word => word[0] === word[0].toUpperCase())) score += 2;
    
    // Avoid common false positives
    const lowerName = name.toLowerCase();
    if (lowerName.includes('university') || lowerName.includes('college') || 
        lowerName.includes('company') || lowerName.includes('corporation')) {
      score -= 5;
    }
    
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
  fallbackPatterns.forEach(pattern => {
    const matches = text.match(pattern);
    if (matches) {
      matches.forEach(match => {
        const cleanMatch = match.trim();
        if (cleanMatch && 
            cleanMatch.length > 2 && 
            cleanMatch.length < 30 &&
            !cleanMatch.match(/\d/) && // No numbers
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
  
  // If we found any fallback names, return the first one
  if (fallbackNames.length > 0) {
    return fallbackNames[0];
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

    // console.log(`✅ Successfully parsed ${path.basename(filePath)}`);
    // console.log(`   - Name: ${extractedData.name || 'Not found'}`);
    // console.log(`   - Email: ${extractedData.email || 'Not found'}`);
    // console.log(`   - Phone: ${extractedData.phone || 'Not found'}`);
    // console.log(`   - Skills: ${extractedData.skills.length} found`);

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