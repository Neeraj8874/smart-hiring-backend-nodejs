import { Router } from 'express';
import { isSuperAdmin, verifyToken } from '../../../middleware/authMiddleware';
import { errorResponse } from '../../../utils/response';
import { HTTP_STATUS } from '../../../constants/statusCodes';
import { getMettlAssessments } from '../controllers/mettl.controller';
const router = Router();

// Update CandidateJob status
// router.put('/:candidateJobId/status', verifyToken);
// router.post('/candidate-job-history', verifyToken, getCandidateJobsByCandidateId);
router.get('/assessements', verifyToken, getMettlAssessments);

export default router;
