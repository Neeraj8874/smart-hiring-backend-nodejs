import { Router } from 'express';
import { candidateTestStartedHandler, getCandidateTestReports, candidateTestReportExportCsv } from '../controllers/candidateScore.controller';
import { verifyToken, isSuperAdmin } from '../../../middleware/authMiddleware';

const router = Router();


router.post('/',verifyToken, getCandidateTestReports);
router.post('/started',verifyToken, candidateTestStartedHandler);
router.get('/export-csv',verifyToken, candidateTestReportExportCsv);

export default router;

