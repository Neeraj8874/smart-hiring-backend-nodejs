import { Router } from 'express';
import { exportCandidatesCsv, getAllCandidates } from '../controllers/candidateController';
import { isSuperAdmin, verifyToken } from '../middleware/authMiddleware';

const router = Router();

router.get('/get', verifyToken, getAllCandidates); // Paginated list
router.get('/export', verifyToken, isSuperAdmin, exportCandidatesCsv); 

export default router;
