"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseFileWithOCR = void 0;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const pdf_parse_1 = __importDefault(require("pdf-parse"));
const mammoth_1 = __importDefault(require("mammoth"));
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
const extractEmail = (text) => {
    // More comprehensive email regex
    const emailRegex = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g;
    const matches = text.match(emailRegex);
    if (matches) {
        // Filter out common false positives and return the first valid email
        const validEmails = matches.filter(email => !email.includes('example.com') &&
            !email.includes('domain.com') &&
            !email.includes('email.com') &&
            email.length > 5);
        return validEmails[0];
    }
    return undefined;
};
const extractPhone = (text) => {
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
const extractSkills = (text) => {
    const lowerText = text.toLowerCase();
    const foundSkills = new Set();
    // Direct matching
    SKILLS_DB.forEach(skill => {
        const skillLower = skill.toLowerCase();
        if (lowerText.includes(skillLower)) {
            foundSkills.add(skill);
        }
    });
    // Handle variations and common abbreviations
    const skillVariations = {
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
const extractName = (text) => {
    const lines = text.split('\n').map(l => l.trim()).filter(l => l);
    // Try first few lines for name
    for (let i = 0; i < Math.min(5, lines.length); i++) {
        const line = lines[i];
        // Skip lines that are clearly not names
        if (line.includes('@') || // email
            line.match(/\d{3,}/) || // phone numbers or long numbers
            line.toLowerCase().includes('resume') ||
            line.toLowerCase().includes('curriculum') ||
            line.toLowerCase().includes('cv') ||
            line.length < 2 ||
            line.length > 50 ||
            line.includes('http') ||
            line.includes('www.')) {
            continue;
        }
        // Check if it looks like a name (2-4 words, proper case)
        const words = line.split(/\s+/).filter(w => w.length > 0);
        if (words.length >= 2 &&
            words.length <= 4 &&
            words.every(word => /^[A-Za-z'.-]+$/.test(word)) &&
            words.some(word => word[0] === word[0].toUpperCase()) // At least one capitalized word
        ) {
            return line;
        }
    }
    return undefined;
};
const extractExperience = (text) => {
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
const extractEducation = (text) => {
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
const validateExtractedData = (data) => {
    // At minimum, we need either email or name to consider parsing successful
    return !!(data.email || data.name);
};
const parseFileWithOCR = async (filePath) => {
    try {
        // Check if file exists
        if (!fs_1.default.existsSync(filePath)) {
            return {
                data: null,
                success: false,
                error: 'File not found'
            };
        }
        const ext = path_1.default.extname(filePath).toLowerCase();
        let rawText = '';
        // Parse file based on extension
        try {
            if (ext === '.pdf') {
                const buffer = fs_1.default.readFileSync(filePath);
                const data = await (0, pdf_parse_1.default)(buffer);
                rawText = data.text;
            }
            else if (ext === '.docx') {
                const result = await mammoth_1.default.extractRawText({ path: filePath });
                rawText = result.value;
            }
            else if (ext === '.doc') {
                // For .doc files, try with mammoth (limited support)
                try {
                    const result = await mammoth_1.default.extractRawText({ path: filePath });
                    rawText = result.value;
                }
                catch (docError) {
                    throw new Error('DOC file format not fully supported. Please use DOCX or PDF.');
                }
            }
            else if (ext === '.txt') {
                rawText = fs_1.default.readFileSync(filePath, 'utf-8');
            }
            else {
                throw new Error(`Unsupported file format: ${ext}. Only PDF, DOCX, DOC, and TXT files are supported.`);
            }
        }
        catch (parseError) {
            console.error(`❌ Failed to parse ${path_1.default.basename(filePath)}:`, parseError.message);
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
        console.log(`✅ Successfully parsed ${path_1.default.basename(filePath)}`);
        console.log(`   - Name: ${extractedData.name || 'Not found'}`);
        console.log(`   - Email: ${extractedData.email || 'Not found'}`);
        console.log(`   - Phone: ${extractedData.phone || 'Not found'}`);
        console.log(`   - Skills: ${extractedData.skills.length} found`);
        return {
            data: extractedData,
            success: true
        };
    }
    catch (error) {
        console.error(`❌ Unexpected error parsing ${path_1.default.basename(filePath)}:`, error);
        return {
            data: null,
            success: false,
            error: `Unexpected error: ${error.message}`
        };
    }
};
exports.parseFileWithOCR = parseFileWithOCR;
