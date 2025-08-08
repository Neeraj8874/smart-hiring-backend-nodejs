import express from 'express';
import { createJob, fetchAllJobs, getAllJobs, getJobById, updateJob } from '../controllers/job.controller';
import { verifyToken } from '../../../middleware/authMiddleware';
import { generateJobDescriptionPdf, getAllJobsPreview, getJobPreviewById } from '../controllers/jobPreview.controller';

const router = express.Router();

router.post('/create', verifyToken, createJob);
router.get('/get', verifyToken, getAllJobs);
router.post('/fetch', verifyToken, fetchAllJobs);
router.get('/get/:id', verifyToken, getJobById);
router.put('/update/:id', verifyToken, updateJob);
// router.delete('/delete/:id', verifyToken,  deleteJob);
// router.post('/:jobId/upload-jd', verifyToken, uploadJD.array('jd', 5), uploadJobDescriptions);
// router.post('/:jobId/delete-jd', verifyToken, deleteJobDescription);
router.get('/preview', verifyToken, getAllJobsPreview);
router.get('/preview/:id', verifyToken, getJobPreviewById);
router.post('/generate-jd/:id', verifyToken, generateJobDescriptionPdf)
// router.patch('/:jobId/archive', verifyToken, archiveJob);

// router.post('/smart-search', handleSmartSearch);


export default router;
