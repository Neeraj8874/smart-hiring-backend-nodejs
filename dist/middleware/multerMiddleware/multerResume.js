"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.cleanupOldTempFiles = exports.cleanupTempFiles = exports.resumeUploadMemory = exports.resumeUpload = void 0;
// middleware/multerResume.ts
const multer_1 = __importDefault(require("multer"));
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
// Create temp directory path
const tempResumePath = path_1.default.join(__dirname, '../../../uploads/resumes/tmp');
// Ensure temp directory exists
if (!fs_1.default.existsSync(tempResumePath)) {
    fs_1.default.mkdirSync(tempResumePath, { recursive: true });
}
const storage = multer_1.default.diskStorage({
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
const fileFilter = (req, file, cb) => {
    // Define allowed MIME types
    const allowedMimes = [
        'application/pdf',
        'application/msword', // .doc
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // .docx
        'text/plain', // .txt (sometimes resumes are in text format)
    ];
    if (allowedMimes.includes(file.mimetype)) {
        cb(null, true);
    }
    else {
        cb(new Error(`Invalid file type: ${file.mimetype}. Only PDF, DOC, DOCX, and TXT files are allowed.`), false);
    }
};
// Multer configuration
exports.resumeUpload = (0, multer_1.default)({
    storage,
    fileFilter,
    limits: {
        fileSize: 10 * 1024 * 1024, // 10MB limit per file
        files: 50, // Maximum 50 files at once
    },
    // Handle multer errors
}).array('resumes', 50); // 'resumes' is the field name, max 50 files
// Alternative: Memory storage (if you want to avoid temp files completely)
exports.resumeUploadMemory = (0, multer_1.default)({
    storage: multer_1.default.memoryStorage(),
    fileFilter,
    limits: {
        fileSize: 10 * 1024 * 1024, // 10MB limit per file
        files: 50, // Maximum 50 files at once
    },
}).array('resumes', 50);
// Cleanup utility function
const cleanupTempFiles = (files) => {
    files.forEach(file => {
        if (file.path && fs_1.default.existsSync(file.path)) {
            try {
                fs_1.default.unlinkSync(file.path);
                console.log(`Cleaned up temp file: ${file.path}`);
            }
            catch (error) {
                console.error(`Failed to cleanup temp file ${file.path}:`, error);
            }
        }
    });
};
exports.cleanupTempFiles = cleanupTempFiles;
// Scheduled cleanup for orphaned temp files (optional)
const cleanupOldTempFiles = () => {
    try {
        if (!fs_1.default.existsSync(tempResumePath))
            return;
        const files = fs_1.default.readdirSync(tempResumePath);
        const now = Date.now();
        const maxAge = 24 * 60 * 60 * 1000; // 24 hours
        files.forEach(filename => {
            const filePath = path_1.default.join(tempResumePath, filename);
            const stats = fs_1.default.statSync(filePath);
            if (now - stats.mtime.getTime() > maxAge) {
                fs_1.default.unlinkSync(filePath);
                console.log(`Cleaned up old temp file: ${filename}`);
            }
        });
    }
    catch (error) {
        console.error('Error cleaning up old temp files:', error);
    }
};
exports.cleanupOldTempFiles = cleanupOldTempFiles;
// Run cleanup every hour (optional - you can set this up in your app initialization)
// setInterval(cleanupOldTempFiles, 60 * 60 * 1000);
