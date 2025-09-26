import { Router } from 'express';
import { isSuperAdmin, verifyToken } from '../../../middleware/authMiddleware';
import { errorResponse } from '../../../utils/response';
import { HTTP_STATUS } from '../../../constants/statusCodes';
import { createOrUpdateJobRoleAssessmentMapping, getMettlAssessments } from '../controllers/mettl.controller';
const router = Router();

router.get('/assessements', verifyToken, getMettlAssessments);
router.post('/assessements-mapping', verifyToken, createOrUpdateJobRoleAssessmentMapping);

export default router;
