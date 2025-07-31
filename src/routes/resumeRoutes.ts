import express from 'express';
import { bulkUploadCandidates, uploadResumes } from '../controllers/resumeController';
import { verifyToken } from '../middleware/authMiddleware';
import multer from 'multer';
import { resumeUpload } from '../middleware/multerMiddleware/multerResume';

const router = express.Router();
// const upload = multer({ dest: 'uploads/' });

// router.post('/upload', upload.single('resume'), bulkUploadCandidates);
router.post('/upload-resumes/:id', verifyToken, resumeUpload, uploadResumes);
// router.post('/upload', verifyToken, upload.array('resume', 10), bulkUploadCandidates);

export default router;
