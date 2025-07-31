import express from 'express';
import { createJob, deleteJob, deleteJobDescription, getAllJobs, getJobById, updateJob, uploadJobDescriptions } from '../controllers/jobController';
import { verifyToken } from '../middleware/authMiddleware';
import { uploadJD } from '../middleware/multerMiddleware/multerJD';
import { resumeUpload } from '../middleware/multerMiddleware/multerResume';
import { generateJobDescriptionPdf, getAllJobsPreview, getJobPreviewById } from '../controllers/jobPreviewController';

const router = express.Router();

router.post('/create', verifyToken, createJob);
router.get('/get', verifyToken, getAllJobs);
router.get('/get/:id', verifyToken, getJobById);
router.put('/update/:id', verifyToken, updateJob);
router.delete('/delete/:id', verifyToken,  deleteJob);
router.post('/:jobId/upload-jd', verifyToken, uploadJD.array('jd', 5), uploadJobDescriptions);
router.post('/:jobId/delete-jd', verifyToken, deleteJobDescription);
router.get('/preview', verifyToken, getAllJobsPreview);
router.get('/preview/:id', verifyToken, getJobPreviewById);
router.post('/generate-jd/:id', verifyToken, generateJobDescriptionPdf)
// router.patch('/:jobId/archive', verifyToken, archiveJob);

export default router;
