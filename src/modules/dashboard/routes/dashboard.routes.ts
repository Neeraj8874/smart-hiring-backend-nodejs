import express from 'express';
import { getAnalytics, cleanupJobsAndCandidates } from '../controllers/dashboard.controller';
import { verifyToken } from '../../../middleware/authMiddleware';

const router = express.Router();

// Dashboard analytics route
router.get('/analytics', verifyToken, getAnalytics);

// Cleanup route - WARNING: Destructive operation!
router.delete('/cleanup/jobs-and-candidates', verifyToken, cleanupJobsAndCandidates);

export default router;
