import { Router } from 'express';
import {getAllCandidates, exportCandidateCsv } from '../controllers/candidateReports.controller';
import { verifyToken, isSuperAdmin } from '../../../middleware/authMiddleware';

const router = Router();


// GET /api/reports/candidates - for comprehensive candidate data
router.get('/',verifyToken, getAllCandidates);

router.post('/',verifyToken, getAllCandidates);


// GET /api/reports/candidates/export - for CSV export
router.get('/export',verifyToken, exportCandidateCsv);

export default router;

