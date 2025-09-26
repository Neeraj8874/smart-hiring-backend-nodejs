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
  // Handle emails split by line breaks (common OCR issue across all resume formats)
  let processedText = text;
  
  // Universal solution: Fix emails split across lines in multiple ways
  
  // Pattern 1: Handle exact case "gmail.c" + newline + "om " = "gmail.com" 
  processedText = processedText.replace(
    /([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+)(\.)([a-z])(\s*\n)(\s*)(om|in|co|net|org|edu|com|io)/gi,
    '$1$2$3$6'
  );
  
  // Pattern 2: More general case - domain with partial extension split
  processedText = processedText.replace(
    /([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.\w)(\s*\n\s*)(\w{2,})/g,
    '$1$3'
  );
  
  // Pattern 3: Any email domain broken across lines
  processedText = processedText.replace(
    /([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+)(\s*\n\s*)([a-zA-Z]{2,})/g,
    '$1$3'
  );
  
  // Normalize all whitespace to find emails reliably
  processedText = processedText.replace(/\s+/g, ' ').replace(/[\r\n]+/g, ' ');
  
  // Clean up accidental concatenations: ensure spaces around non-alphanumeric words
  processedText = processedText.replace(/([a-z])([A-Z][A-Za-z]+)/g, '$1 $2');
  
  // Specifically clean up potential email concatenations with section headers
  const sectionWords = ['Skills', 'Experience', 'Education', 'Contact', 'Address', 'Phone', 'E-mail', 'Work', 'History'];
  for (const word of sectionWords) {
    const emailSectionPattern = new RegExp(`([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,})${word}`, 'gi');
    processedText = processedText.replace(emailSectionPattern, '$1 ' + word);
  }
  
  // Additional cleanup for common concatenated patterns
  processedText = processedText.replace(
    /([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})([A-Z][a-z]+)/g, 
    '$1 $2'
  );
  
  // Standard email regex with better word boundaries
  const emailRegex = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,15}(?=\b|\s|$)/g;
  const matches = processedText.match(emailRegex);
  
  if (matches && matches.length > 0) {
    // Filter out false positives and return the first valid email
    const validEmails = matches.filter(email => {
      // Additional validation: remove any email that ends with section headers that got concatenated
      const cleanEmail = email.replace(/\s*(Skills|Experience|Education|Contact|Address|Work|History|Phone|E-mail)\s*$/gi, '');
      
      const criteria = {
        length: cleanEmail.length > 8,
        hasAt: cleanEmail.includes('@'),
        hasDot: cleanEmail.includes('.'),
        notExample: !cleanEmail.includes('example.com') && !cleanEmail.includes('domain.com') && !cleanEmail.includes('email.com'),
        notTest: !cleanEmail.includes('test.') && !cleanEmail.includes('demo.'),
        notStartsWithDigit: !/^\d/.test(cleanEmail),
        noSpaces: !/\s/.test(cleanEmail),
        notConcatenated: !/@.*[A-Z][a-z]+$/.test(cleanEmail), // No section headers concatenated
        validDomain: /@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(cleanEmail) // Standard email domain format
      };
      
      const isValid = Object.values(criteria).every(Boolean);
      return isValid;
    });
    
    // Clean any trailing section headers that might have stuck
    const cleanedFinalEmails = matches.map(email => email.replace(/\s*(Skills|Experience|Education|Contact|Address|Work|History|Phone|E-mail)\s*$/gi, ''));
    if (cleanedFinalEmails.length > 0 && cleanedFinalEmails[0].length > 5) {
      return cleanedFinalEmails[0];
    }
    
    if (validEmails.length > 0) {
    return validEmails[0];
    }
  }
  
  // Fallback: Try alternative patterns
  const fallbackPatterns = [
    /[a-zA-Z0-9._%+-]{3,}@[a-zA-Z0-9.-]{2,}\.[a-zA-Z]{2,15}(?=\b|\s|$)/g,     // Basic pattern with word boundary
    /(?:mail|email)[:\s]*([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,15})(?=\b|\s|$)/gi  // With prefixes
  ];
  
  for (let i = 0; i < fallbackPatterns.length; i++) {
    const pattern = fallbackPatterns[i];
    const fallbackMatches = processedText.match(pattern);
    
    if (fallbackMatches && fallbackMatches.length > 0) {
      const extractedEmails = fallbackMatches.map(match => {
        // Extract email from pattern matches that may contain prefixes
        const emailMatch = match.match(/[a-zA-Z0-9._%+-]@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
        return emailMatch ? emailMatch[0] : match;
      });
      
      const fallbackEmails = extractedEmails.filter(email => 
        email.length > 5 &&
        !/^\d/.test(email) &&
        !email.includes('example') &&
        !email.includes('test@') &&
        email.includes('@') &&
        email.includes('.')
      );
      
      if (fallbackEmails.length > 0) {
        return fallbackEmails[0];
      }
    }
  }
  
  return undefined;
};

const extractPhone = (text: string): string | undefined => {
  // Enhanced phone number patterns for different formats
  const phonePatterns = [
    // International format: +1-234-567-8900, +91 9876543210
    { pattern: /(\+\d{1,3}[-.\s]?)?\d{10}/g, name: 'International (+country)' },
    // US format: (123) 456-7890, 123-456-7890, 123.456.7890
    { pattern: /(\(?\d{3}\)?[-.\s]?)?\d{3}[-.\s]?\d{4}/g, name: 'US format' },
    // Indian format: +91 98765 43210, 9876543210
    { pattern: /(\+91[-.\s]?)?\d{5}[-.\s]?\d{5}/g, name: 'Indian format' },
    // Additional patterns for better coverage
    { pattern: /\d{10,15}/g, name: 'Numbers only (10-15 digits)' },
    { pattern: /(\+\d{1,4}[-.\s]?\d{2,5}[-.\s]?\d{3,4}[-.\s]?\d{3,4})/g, name: 'Variable spacing' }
  ];
  
  for (let i = 0; i < phonePatterns.length; i++) {
    const { pattern } = phonePatterns[i];
    const matches = text.match(pattern);
    
    if (matches && matches.length > 0) {
      // Find first valid phone number (filter out short numbers)
      const validPhone = matches.find(phone => {
        const digitsOnly = phone.replace(/\D/g, '');
        const isValidLength = digitsOnly.length >= 10 && digitsOnly.length <= 15;
        return isValidLength;
      });
      
      if (validPhone) {
        const trimmedPhone = validPhone.trim();
        return trimmedPhone;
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
  
  // Strategy ENHANCED: Immediately filter out "Candidate Id" matches
  // For documenting culture, more skilful until we are safe to this . 
  const candidateIdLines: number[] = [];
  lines.forEach((line: string, idx: number) => {
    if (
      /candidate\s*id\s*:\d*/i.test(line) ||
      line.toLowerCase().includes('candidate id') ||
      /\d{8,}/.test(line)
    ) {
      candidateIdLines.push(idx);
    }
  });
  
  // Additional processing to FIND THE NEXT NON-ID LINE
  if (candidateIdLines.length > 0) {
    // Look the closest lines after all Candidate Id lines
    const lineIndex = Math.max(...candidateIdLines);
    if (lineIndex < lines.length - 1) {
      // Look the next several lines to find a potential candidate's name
      for (let i = lineIndex + 1; i < Math.min(lineIndex + 5, lines.length); i++) {
        const line = lines[i];
        if (!line) continue;
        
        const words = line.split(/\s+/).filter(w => w.length > 0);
        
        // Parse name "JEBIN FATHIMA" - ANY fewer than 8-digit string, that is not [Candidate | Id | : | Number ]
        // AND IS NOT CONTAINed BY Candidate Id like patterns
        
        if (words.length >= 2 && words.length <= 4 &&
            words.every(w => /^[A-Za-z'.-]+$/.test(w)) &&
            !line.toLowerCase().includes('candidate') &&
            !/\d{8,}/.test(line) &&
            !/id\s*:\s*\d+/.test(line.toLowerCase())){
          
          // First character uppercased, matching name pattern:
          if(words.every(word => /^[A-Za-z]/.test(word))){
            // looks a bit like a persons identity-> 2/4  valid a=>aA-Z=>z words
            const capitalizedName = words.map(w => 
              w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
            return capitalizedName;
          }
        }
      }
    }
  }
  
  // Strategy 0: Check for names split across multiple consecutive lines
  for (let lineIndex = 0; lineIndex < Math.min(3, lines.length); lineIndex++) {
    // Try to combine 2-3 consecutive lines to form a name
    for (let combineCount = 2; combineCount <= 3 && lineIndex + combineCount <= lines.length; combineCount++) {
      const combinedLines = lines.slice(lineIndex, lineIndex + combineCount);
      const combinedText = combinedLines.join(' ');
      
      // Skip lines that are clearly not names
      if (
        combinedText.includes('@') || // email
        combinedText.match(/\d{3,}/) || // phone numbers or long numbers
        combinedText.toLowerCase().includes('resume') ||
        combinedText.toLowerCase().includes('curriculum') ||
        combinedText.toLowerCase().includes('cv') ||
        combinedText.length < 2 ||
        combinedText.length > 50 ||
        combinedText.includes('http') ||
        combinedText.includes('www.') ||
        combinedText.toLowerCase().includes('objective') ||
        combinedText.toLowerCase().includes('summary') ||
        combinedText.toLowerCase().includes('profile') ||
        combinedText.toLowerCase().includes('business analyst') ||
        combinedText.toLowerCase().includes('software engineer') ||
        combinedText.toLowerCase().includes('developer') ||
        combinedText.toLowerCase().includes('engineer') ||
        combinedText.toLowerCase().includes('contact') ||
        combinedText.toLowerCase().includes('skills') ||
        combinedText.toLowerCase().includes('candidate id') || // Skip ID lines
        combinedText.toLowerCase().includes('id :') || // Skip ID lines with colon
        combinedText.toLowerCase().includes('reference') ||
        combinedText.toLowerCase().includes('employee id') ||
        combinedText.toLowerCase().includes('roll number') ||
        combinedText.toLowerCase().includes('registration') ||
        combinedText.toLowerCase().match(/^\s*candidate\s+id\s*:/) || // Match "Candidate Id :"
        combinedText.toLowerCase().match(/^\s*id\s*:\s*\d+/) || // Match "Id :123456..."
        /^\s*candidate\s*id\s*:\s*\d+/.test(combinedText.toLowerCase()) || // Match "Candidate Id :123456"
        /^\s*[A-Za-z]+\s+[Ii]d\s*:/.test(combinedText) || // Match word after "Id :" pattern
        /\bcandidate\s+id\s*:\s*\d+/.test(combinedText) || // Added explicit candidate id match
        combinedText.toLowerCase().startsWith('candidate id :') || // Added startsWith check
        /^.*candidate\s*id\s*:\d+.*$/i.test(combinedText) // Added comprehensive candidate id regex
      ) {
        continue;
      }
      
      // Check if combined lines look like a name (2-4 words, proper case)
      const words = combinedText.split(/\s+/).filter(w => w.length > 0);
      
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
        const lowerLine = combinedText.toLowerCase();
        const isJobTitle = [
          'software engineer', 'software developer', 'senior software engineer', 'senior developer',
          'full stack developer', 'frontend developer', 'backend developer', 'web developer',
          'mobile developer', 'ios developer', 'android developer', 'data scientist',
          'data analyst', 'machine learning engineer', 'ai engineer', 'devops engineer',
          'cloud engineer', 'system administrator', 'database administrator', 'qa engineer',
          'test engineer', 'quality assurance', 'product manager', 'project manager',
          'business analyst', 'technical lead', 'team lead', 'architect', 'consultant', 'freelancer'
        ].some(title => lowerLine.includes(title));
        
        if (!isJobTitle) {
          // Capitalize the name properly if it's in lowercase
          const capitalizedName = combinedText.split(/\s+/).map(word => 
            word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
          ).join(' ');
          return capitalizedName;
        }
      }
      
      // Special handling: if current line has ID information, prioritize next lines for name
      if (combinedText.toLowerCase().includes('candidate id') || 
          combinedText.toLowerCase().includes('id :') ||
          /^\s*[A-Za-z]+\s+[Ii]d\s*:/.test(combinedText) ||
          combinedText.toLowerCase().match(/\b\s*candidate\s+id\s*:\s*\d+/) ||
          /candidate\s*id\s*:\s*\d+/.test(combinedText.toLowerCase()) ||
          combinedText.includes('Candidate Id :') ||
          combinedText.match(/^.*\d{8,}.*$/)) { // Pattern for long ID numbers
        
        // Check next line for name immediately after ID
        for (let nextLineIndex = 0; nextLineIndex < Math.min(3, lines.length - lineIndex - combineCount); nextLineIndex++) {
          const nextLine = lines[lineIndex + combineCount + nextLineIndex];
          if (!nextLine || nextLine.trim().length === 0) continue;
          
          // Split line by common job title delimiters
          const parts = nextLine.split(/[|•]/).map(part => part.trim()).filter(part => part.length > 0);
          
          for (const part of parts) {
            const partWords = part.split(/\s+/).filter(w => w.length > 0);
            
            // Test for name (2-4 words, proper characters)
            if (partWords.length >= 2 && 
                partWords.length <= 4 && 
                partWords.every(word => /^[A-Za-z'.-]+$/.test(word)) &&
                (partWords.every(word => word[0] === word[0].toUpperCase()) || // All caps name
                 partWords.every(word => word[0] === word[0].toLowerCase()) || // All lowercase
                 partWords.some(word => word[0] === word[0].toUpperCase()))) { // Mixed case
              
              // Additional check: make sure it's not a job title
              const lowerPart = part.toLowerCase();
              const isJobTitle = [
                'software engineer', 'software developer', 'associate data conversion engineer',
                'data conversion engineer', 'senior developer', 'senior software engineer',
                'business analyst', 'product manager', 'project manager'
              ].some(title => lowerPart.includes(title));
              
              if (!isJobTitle) {
                const capitalizedName = part.split(/\s+/)
                  .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
                  .join(' ');
                return capitalizedName;
              }
            }
          }
        }
      }
    }
  }

  // Strategy 1: Enhanced name extraction for complex layouts
  // Check first 3 lines since names might appear in any of them in multi-column layouts
  for (let lineIndex = 0; lineIndex < Math.min(3, lines.length); lineIndex++) {
    const currentLine = lines[lineIndex];
    
    // Skip lines that are clearly not names
    if (
      currentLine.includes('@') || // email
      currentLine.match(/\d{3,}/) || // phone numbers or long numbers
      currentLine.toLowerCase().includes('resume') ||
      currentLine.toLowerCase().includes('curriculum') ||
      currentLine.toLowerCase().includes('cv') ||
      currentLine.length < 2 ||
      currentLine.length > 50 ||
      currentLine.includes('http') ||
      currentLine.includes('www.') ||
      currentLine.toLowerCase().includes('objective') ||
      currentLine.toLowerCase().includes('summary') ||
      currentLine.toLowerCase().includes('profile') ||
      currentLine.toLowerCase().includes('business analyst') ||
      currentLine.toLowerCase().includes('software engineer') ||
      currentLine.toLowerCase().includes('developer') ||
      currentLine.toLowerCase().includes('engineer') ||
      currentLine.toLowerCase().includes('contact') ||
      currentLine.toLowerCase().includes('skills') ||
      currentLine.toLowerCase().includes('candidate id') || // Skip ID lines
      currentLine.toLowerCase().includes('id :') || // Skip ID lines with colon
      currentLine.toLowerCase().includes('reference') ||
      currentLine.toLowerCase().includes('employee id') ||
      currentLine.toLowerCase().includes('roll number') ||
      currentLine.toLowerCase().includes('registration') ||
      currentLine.toLowerCase().match(/^\s*candidate\s+id\s*:/) || // Match "Candidate Id :"
      currentLine.toLowerCase().match(/^\s*id\s*:\s*\d+/) || // Match "Id :123456..."
      /^\s*candidate\s*id\s*:\s*\d+/.test(currentLine.toLowerCase()) || // Match "Candidate Id :123456"
      /^\s*[A-Za-z]+\s+[Ii]d\s*:/.test(currentLine) || // Match word after "Id :" pattern
      /\bcandidate\s+id\s*:\s*\d+/.test(currentLine) || // Added explicit candidate id match
      currentLine.toLowerCase().startsWith('candidate id :') || // Added startsWith check
      /^.*candidate\s*id\s*:\d+.*$/i.test(currentLine) || // Added comprehensive candidate id regex
      /\d{8,}/.test(currentLine) || // Skip long ID numbers like 1009459108
      currentLine.includes('Candidate Id :') // Strict direct match
    ) {
      continue;
    }
    
    // Check if it looks like a name (2-4 words, proper case)
    const words = currentLine.split(/\s+/).filter(w => w.length > 0);
    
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
      const lowerLine = currentLine.toLowerCase();
      const isJobTitle = [
        'software engineer', 'software developer', 'senior software engineer', 'senior developer',
        'full stack developer', 'frontend developer', 'backend developer', 'web developer',
        'mobile developer', 'ios developer', 'android developer', 'data scientist',
        'data analyst', 'machine learning engineer', 'ai engineer', 'devops engineer',
        'cloud engineer', 'system administrator', 'database administrator', 'qa engineer',
        'test engineer', 'quality assurance', 'product manager', 'project manager',
        'business analyst', 'technical lead', 'team lead', 'architect', 'consultant', 'freelancer'
      ].some(title => lowerLine.includes(title));
      
      if (!isJobTitle) {
        // Capitalize the name properly if it's in lowercase
        const capitalizedName = currentLine.split(' ').map(word => 
          word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
        ).join(' ');
        return capitalizedName;
      }
    }
  }

  // Strategy 2: Look for names in the first few lines (traditional approach)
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
      line.toLowerCase().includes('engineer') ||
      line.toLowerCase().includes('candidate id') ||
      line.toLowerCase().includes('id :') ||
      /\d{8,}/.test(line) || // Skip long ID numbers like 1009459108
      line.includes('Candidate Id :') ||
      /candidate\s*id\s*:\s*\d+/.test(line.toLowerCase()) // Match "Candidate Id :123456"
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
  
  // Strategy 3: Look for names throughout the document using pattern matching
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
  
  // Strategy 4: Look for names in specific sections (header, contact info)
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
  
  // Strategy 5: Look for names near email addresses (common pattern)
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
  
  // Strategy 6: Look for names in the first line of each major section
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
  
  // Strategy 7: Fallback - Look for any capitalized words that might be names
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
        
        // Enhanced PDF text extraction with multiple approaches for better Linux compatibility
        // Note: Removed PDF-to-image conversion to avoid external dependencies
        
        // Try enhanced text extraction if initial parsing was poor
        if (!rawText || rawText.trim().length < 100) {
          try {
            // Additional PDF parsing options to improve extraction
            const enhancedOptions = { 
              max: 0 // Parse all pages
            };
            
            const enhancedBuffer = fs.readFileSync(filePath);
            const enhancedData = await pdfParse(enhancedBuffer, enhancedOptions);
            
            if (enhancedData && enhancedData.text && enhancedData.text.trim().length > rawText.trim().length) {
              rawText = enhancedData.text;
            }
          } catch (enhancedError: any) {
            // Continue with original text if enhancement fails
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

    // Extract information
    const name = extractName(rawText);
    const email = extractEmail(rawText);
    const phone = extractPhone(rawText);
    
    const extractedData = {
      name,
      email,
      phone,
      skills: extractSkills(rawText),
      experience: extractExperience(rawText),
      education: extractEducation(rawText),
      rawText: rawText, // Store complete raw text for debugging
    };

    // Validate that we extracted meaningful data
    if (!validateExtractedData(extractedData)) {
      return {
        data: extractedData,
        success: false,
        error: 'Unable to extract essential information (name or email) from the resume'
      };
    }

    // Success logging removed for cleaner output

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