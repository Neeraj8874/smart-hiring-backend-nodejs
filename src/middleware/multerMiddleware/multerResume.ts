// middleware/multerResume.ts
import multer from 'multer';
import path from 'path';
import fs from 'fs';

// Create temp directory path
const tempResumePath = path.join(__dirname, '../../../uploads/resumes/tmp');

// Ensure temp directory exists
if (!fs.existsSync(tempResumePath)) {
  fs.mkdirSync(tempResumePath, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    // Directory already created above, just use it
    cb(null, tempResumePath);
  },
  filename: (req, file, cb) => {
    // Create unique filename with timestamp and random string
    const timestamp = Date.now();
    const randomString = Math.random().toString(36).substring(2, 8);
    const sanitizedOriginalName = file.originalname
      .replace(/[^a-zA-Z0-9.-]/g, '_') // Replace special chars with underscore
      .replace(/_{2,}/g, '_'); // Replace multiple underscores with single
    
    const uniqueName = `${timestamp}-${randomString}-${sanitizedOriginalName}`;
    cb(null, uniqueName);
  }
});

const fileFilter = (req: any, file: any, cb: any) => {
  // Define allowed MIME types
  const allowedMimes = [
    'application/pdf',
    'application/msword', // .doc
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // .docx
    'text/plain', // .txt (sometimes resumes are in text format)
  ];

  if (allowedMimes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error(`Invalid file type: ${file.mimetype}. Only PDF, DOC, DOCX, and TXT files are allowed.`), false);
  }
};

// Multer configuration
export const resumeUpload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit per file
    files: 50, // Maximum 50 files at once
  },
  // Handle multer errors
}).array('resumes', 50); // 'resumes' is the field name, max 50 files

// Alternative: Memory storage (if you want to avoid temp files completely)
export const resumeUploadMemory = multer({
  storage: multer.memoryStorage(),
  fileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit per file
    files: 50, // Maximum 50 files at once
  },
}).array('resumes', 50);

// Cleanup utility function
export const cleanupTempFiles = (files: Express.Multer.File[]) => {
  files.forEach(file => {
    if (file.path && fs.existsSync(file.path)) {
      try {
        fs.unlinkSync(file.path);
        console.log(`Cleaned up temp file: ${file.path}`);
      } catch (error) {
        console.error(`Failed to cleanup temp file ${file.path}:`, error);
      }
    }
  });
};

// Scheduled cleanup for orphaned temp files (optional)
export const cleanupOldTempFiles = () => {
  try {
    if (!fs.existsSync(tempResumePath)) return;

    const files = fs.readdirSync(tempResumePath);
    const now = Date.now();
    const maxAge = 24 * 60 * 60 * 1000; // 24 hours

    files.forEach(filename => {
      const filePath = path.join(tempResumePath, filename);
      const stats = fs.statSync(filePath);
      
      if (now - stats.mtime.getTime() > maxAge) {
        fs.unlinkSync(filePath);
        console.log(`Cleaned up old temp file: ${filename}`);
      }
    });
  } catch (error) {
    console.error('Error cleaning up old temp files:', error);
  }
};

// Run cleanup every hour (optional - you can set this up in your app initialization)
// setInterval(cleanupOldTempFiles, 60 * 60 * 1000);