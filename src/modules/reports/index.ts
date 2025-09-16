import { Router } from 'express';
import jobReportRoutes from './routes/jobReports.routes';
import candidateReportRoutes from './routes/candidateReports.routes';
import candidateTestReportRoutes from './routes/candidateTestReports.routes'
//import { getCandidateTestReports } from './controllers/candidateScore.controller';
import { verifyToken } from '../../middleware/authMiddleware';

const router = Router();

router.use('/jobs', jobReportRoutes);
router.use('/candidates', candidateReportRoutes);
router.use('/candidate-test', candidateTestReportRoutes);

export default router;

