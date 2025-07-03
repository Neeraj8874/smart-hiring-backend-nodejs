import express from 'express';
import { createJob, deleteJob, deleteJobDescription, getAllJobs, getJobById, updateJob, uploadJobDescriptions } from '../controllers/jobController';
import { verifyToken } from '../middleware/authMiddleware';
import { upload } from '../utils/multer';

const router = express.Router();

router.post('/create', verifyToken, createJob);
router.get('/get', verifyToken, getAllJobs);
router.get('/get/:id', verifyToken, getJobById);
router.put('/update/:id', verifyToken, updateJob);
router.delete('/delete/:id', verifyToken,  deleteJob);
router.post('/:jobId/upload-jd', verifyToken, upload.array('jd', 5), uploadJobDescriptions);
router.post('/:jobId/delete-jd', verifyToken, deleteJobDescription);
export default router;
