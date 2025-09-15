import express from 'express';
import { getAnalytics } from '../controllers/dashboard.controller';
import { verifyToken } from '../../../middleware/authMiddleware';

const router = express.Router();

// Dashboard analytics route
router.get('/analytics',verifyToken,getAnalytics);

export default router;
