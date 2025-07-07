// middleware/multerResume.ts
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { prisma } from '../../config/db';

const tempResumePath = path.join(__dirname, '../../../uploads/resumes/tmp');

const storage = multer.diskStorage({
  destination: async (req, file, cb) => {

    // fs.mkdirSync(folderPath, { recursive: true });
    fs.mkdirSync(tempResumePath, { recursive: true });

    // cb(null, folderPath);
    cb(null, tempResumePath);
  },
  filename: (_req, file, cb) => {
    const uniqueName = `${Date.now()}-${file.originalname.replace(/\s+/g, '-')}`;
    cb(null, uniqueName);
  }
});

const fileFilter = (_req: any, file: any, cb: any) => {
  if (file.mimetype === 'application/pdf' || file.mimetype.includes('word')) {
    cb(null, true);
  } else {
    cb(new Error('Only PDF and Word documents are allowed'), false);
  }
};

export const resumeUpload = multer({
  storage,
  fileFilter
}).array('resumes'); // multiple files
