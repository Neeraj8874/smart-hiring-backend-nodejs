import { Router } from 'express';
import { candidateTestStartedHandler, getCandidateTestReports } from '../controllers/candidateScore.controller';
import { verifyToken, isSuperAdmin } from '../../../middleware/authMiddleware';

const router = Router();


router.post('/', getCandidateTestReports);
router.post('/started', candidateTestStartedHandler);

// GET /api/reports/candidates/export - for CSV export
// router.get('/export',verifyToken, exportCandidateTestReportCsv);

export default router;

