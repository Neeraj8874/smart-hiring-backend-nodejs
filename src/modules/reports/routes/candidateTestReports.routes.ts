import { Router } from 'express';
import { getCandidateTestReports } from '../controllers/candidateScore.controller';
import { verifyToken, isSuperAdmin } from '../../../middleware/authMiddleware';

const router = Router();


// GET /api/reports/candidates - for comprehensive candidate data
router.get('/', getCandidateTestReports);

// GET /api/reports/candidates/export - for CSV export
// router.get('/export',verifyToken, exportCandidateTestReportCsv);

export default router;

