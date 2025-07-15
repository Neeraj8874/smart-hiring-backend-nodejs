import { Router } from 'express';
import { archiveCandidate, exportCandidatesCsv, getAllCandidates } from '../controllers/candidateController';
import { isSuperAdmin, verifyToken } from '../middleware/authMiddleware';

const router = Router();

router.get('/get', verifyToken, getAllCandidates); // Paginated list
router.get('/export', verifyToken, isSuperAdmin, exportCandidatesCsv);
router.patch('/:id/archive', verifyToken, archiveCandidate);

export default router;
