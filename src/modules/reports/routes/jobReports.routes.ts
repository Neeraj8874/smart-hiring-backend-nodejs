import { Router } from 'express';
import { getJobReports, exportJobCsv } from '../controllers/jobReports.controller';
import { verifyToken, isSuperAdmin } from '../../../middleware/authMiddleware';

const router = Router();

// GET /api/reports/jobs
router.get('/', verifyToken, getJobReports);

// GET /api/reports/jobs/export
router.get('/export', verifyToken, exportJobCsv);

export default router;

