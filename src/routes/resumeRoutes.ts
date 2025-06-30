import express from 'express';
import { bulkUploadCandidates } from '../controllers/resumeController';
import { verifyToken } from '../middleware/authMiddleware';
import { upload } from '../utils/multer';

const router = express.Router();
// const upload = multer({ dest: 'uploads/' });

// router.post('/upload', upload.single('resume'), bulkUploadCandidates);
router.post('/upload', verifyToken, upload.array('resume', 10), bulkUploadCandidates);

export default router;
