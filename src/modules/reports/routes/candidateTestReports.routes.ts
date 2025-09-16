import { Router } from 'express';
import { candidateTestStartedHandler, getCandidateTestReports } from '../controllers/candidateScore.controller';
import { verifyToken, isSuperAdmin } from '../../../middleware/authMiddleware';

const router = Router();


router.get('/', verifyToken, getCandidateTestReports);
router.post('/started', verifyToken, candidateTestStartedHandler);

// GET /api/reports/candidates/export - for CSV export
// router.get('/export',verifyToken, exportCandidateTestReportCsv);

export default router;

