"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const job_controller_1 = require("../controllers/job.controller");
const authMiddleware_1 = require("../../../middleware/authMiddleware");
const jobPreview_controller_1 = require("../controllers/jobPreview.controller");
const router = express_1.default.Router();
router.post('/', authMiddleware_1.verifyToken, job_controller_1.createJob);
router.post('/create-with-jd', authMiddleware_1.verifyToken, job_controller_1.createJobWithJD); // Enhanced API: Create Job + Generate JD
router.get('/', authMiddleware_1.verifyToken, job_controller_1.getAllJobs);
router.post('/fetch', authMiddleware_1.verifyToken, job_controller_1.fetchAllJobs);
router.get('/analytics', authMiddleware_1.verifyToken, job_controller_1.getAnalytics);
router.get('/preview', authMiddleware_1.verifyToken, jobPreview_controller_1.getAllJobsPreview);
router.get('/preview/:id', authMiddleware_1.verifyToken, jobPreview_controller_1.getJobPreviewById);
router.post('/generate-jd/:id', authMiddleware_1.verifyToken, jobPreview_controller_1.generateJobDescriptionPdf);
router.get('/:id', authMiddleware_1.verifyToken, job_controller_1.getJobById);
router.put('/update/:id', authMiddleware_1.verifyToken, job_controller_1.updateJob);
router.put('/update-with-jd/:id', authMiddleware_1.verifyToken, job_controller_1.updateJobWithJD);
router.put('/:id/status', authMiddleware_1.verifyToken, job_controller_1.updateJobStatus);
// router.delete('/delete/:id', verifyToken,  deleteJob);
// router.post('/:jobId/upload-jd', verifyToken, uploadJD.array('jd', 5), uploadJobDescriptions);
// router.post('/:jobId/delete-jd', verifyToken, deleteJobDescription);
// router.patch('/:jobId/archive', verifyToken, archiveJob);
exports.default = router;
