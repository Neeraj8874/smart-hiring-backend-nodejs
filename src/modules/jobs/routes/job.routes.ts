import express from 'express';
import { createJob, fetchAllJobs, getAllJobs, getJobById, updateJob, createJobWithJD, updateJobStatus, updateJobWithJD, generateAiJobDescription } from '../controllers/job.controller';
import { verifyToken } from '../../../middleware/authMiddleware';
import { generateJobDescriptionPdf, getAllJobsPreview, getJobPreviewById } from '../controllers/jobPreview.controller';
import { batchAnalyzeCandidates, getCandidatesWithAnalysis } from '../../candidates/controllers/candidateAnalysis.controller';

const router = express.Router();

router.post('/', verifyToken, createJob);
router.post('/create-with-jd', verifyToken, createJobWithJD); // Enhanced API: Create Job + Generate JD
router.get('/', verifyToken, getAllJobs);
router.post('/fetch', verifyToken, fetchAllJobs);
router.get('/preview', verifyToken, getAllJobsPreview);
router.get('/preview/:id', verifyToken, getJobPreviewById);
router.post('/generate-jd/:id', verifyToken, generateJobDescriptionPdf)
router.post('/generate-ai-jd/:id', verifyToken, generateAiJobDescription)
router.post('/:jobId/analyze-candidates', verifyToken, batchAnalyzeCandidates)
router.get('/:jobId/candidates-with-analysis', verifyToken, getCandidatesWithAnalysis)
router.get('/:id', verifyToken, getJobById);
router.put('/update/:id', verifyToken, updateJob);
router.put('/update-with-jd/:id', verifyToken, updateJobWithJD);
router.put('/:id/status', verifyToken, updateJobStatus);
// router.delete('/delete/:id', verifyToken,  deleteJob);
// router.post('/:jobId/upload-jd', verifyToken, uploadJD.array('jd', 5), uploadJobDescriptions);
// router.post('/:jobId/delete-jd', verifyToken, deleteJobDescription);
// router.patch('/:jobId/archive', verifyToken, archiveJob);


export default router;
