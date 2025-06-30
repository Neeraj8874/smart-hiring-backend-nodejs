import * as fs from 'fs';
import * as Tesseract from 'tesseract.js';

export const extractTextFromFile = async (filePath: string): Promise<string> => {
  const ext = filePath.split('.').pop()?.toLowerCase();

  // If not image, return dummy for MVP
  if (!['png', 'jpg', 'jpeg'].includes(ext || '')) {
    const text = fs.readFileSync(filePath, 'utf-8');
    return text;
  }

  // OCR from image files
  const result = await Tesseract.recognize(filePath, 'eng');
  return result.data.text;
};
