import { Router } from 'express';
import jobReportRoutes from './routes/jobReports.routes';
import candidateReportRoutes from './routes/candidateReports.routes';

const router = Router();

router.use('/jobs', jobReportRoutes);
router.use('/candidates', candidateReportRoutes);

export default router;

