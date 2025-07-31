import fs from 'fs';
import path from 'path';
import pdfParse from 'pdf-parse';
import mammoth from 'mammoth';

type ResumeFields = {
  name?: string;
  email?: string;
  phone?: string;
  skills: string[];
  rawText: string;
};

const SKILLS_DB = [
  'javascript', 'typescript', 'python', 'java', 'c++', 'react', 'node.js',
  'aws', 'docker', 'kubernetes', 'graphql', 'html', 'css', 'mongodb',
  'postgresql', 'mysql', 'angular', 'vue', 'flutter', 'swift',
  'machine learning', 'data science', 'git', 'azure', 'firebase'
];

const extractEmail = (text: string): string | undefined => {
  const match = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-z]{2,}/);
  return match?.[0];
};

const extractPhone = (text: string): string | undefined => {
  const match = text.match(/(\+?\d{1,3}[-.\s]?)?\(?\d{3,4}\)?[-.\s]?\d{3,4}[-.\s]?\d{3,4}/);
  return match?.[0];
};

const extractSkills = (text: string): string[] => {
  const lowerText = text.toLowerCase();
  return SKILLS_DB.filter(skill => lowerText.includes(skill));
};

const extractName = (text: string): string | undefined => {
  const lines = text.split('\n').map(l => l.trim()).filter(l => l);
  const probableName = lines[0];
  if (probableName.length > 2 && probableName.split(' ').length <= 4 && !probableName.includes('@')) {
    return probableName;
  }
  return undefined;
};

export const parseFileWithOCR = async (filePath: string): Promise<ResumeFields> => {
  const ext = path.extname(filePath).toLowerCase();
  let rawText = '';

  try {
    if (ext === '.pdf') {
      const buffer = fs.readFileSync(filePath);
      const data = await pdfParse(buffer);
      rawText = data.text;
    } else if (ext === '.docx') {
      const result = await mammoth.extractRawText({ path: filePath });
      rawText = result.value;
    } else {
      throw new Error('Unsupported file format. Only .pdf and .docx are allowed.');
    }
  } catch (err: any) {
    console.error(`❌ Failed to parse ${path.basename(filePath)}:`, err.message);
    rawText = '[ERROR] Unable to parse resume';
  }

  return {
    name: extractName(rawText),
    email: extractEmail(rawText),
    phone: extractPhone(rawText),
    skills: extractSkills(rawText),
    rawText,
  };
};
