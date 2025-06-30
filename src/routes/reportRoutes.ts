import express from 'express';
import { getHiringStats } from '../controllers/reportController';
import { requireAuth } from '../middleware/authMiddleware';

const router = express.Router();
router.get('/hirign-stats', requireAuth(['TA', 'TA_ADMIN', 'HIRING_MANAGER']), getHiringStats);
export default router;
