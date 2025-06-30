import express from 'express';
import { createJob, deleteJob, getAllJobs, getJobById, updateJob } from '../controllers/jobController';
import { requireAuth, verifyToken } from '../middleware/authMiddleware';

const router = express.Router();

router.post('/create', verifyToken, createJob);
router.get('/get', verifyToken, getAllJobs);
router.get('/get/:id', verifyToken, getJobById);
router.put('/update/:id', verifyToken, updateJob);
router.delete('/delete/:id', verifyToken,  deleteJob);

export default router;
