// middleware/multerResume.ts
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { prisma } from '../../config/db';

const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    const { countryId, projectId } = req.body;

    const now = new Date();
    const year = now.getFullYear();
    const month = `${now.getMonth() + 1}`.padStart(2, '0');

    const country = await prisma.country.findUnique({
        where: { id: countryId}
    })

    const project = await prisma.project.findUnique({
        where: { id: projectId}
    })

    const folderPath = path.join(
      __dirname,
      '../../../uploads/resumes',
      year.toString(),
      month,
      country.name,
      project.name
    );

    fs.mkdirSync(folderPath, { recursive: true });

    cb(null, folderPath);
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
