import { Router } from 'express';
import { exportCandidatesCsv, fetchAllCandidates, getAllCandidates, fetchAllCandidatesByJobId, updateCandidateStatus } from '../controllers/candidate.controller';
import { isSuperAdmin, verifyToken } from '../../../middleware/authMiddleware';
import { resumeUpload } from '../../../middleware/multerMiddleware/multerResume';
import { errorResponse } from '../../../utils/response';
import { HTTP_STATUS } from '../../../constants/statusCodes';
import multer from 'multer';
import { uploadResumes } from '../controllers/candidateResume.controller';
import { getCandidateMettlResultForJob, getTestStatus, sendTestLinksToMultipleCandidates, sendTestToSelectedCandidates } from '../controllers/candidateTest.controller';
import { uploadSignedOfferLetters, uploadSignedOfferLettersByCandidateJobId } from '../controllers/candidateOfferLetter.controller';
import { uploadSignedOfferLetter } from '../../../middleware/multerMiddleware/multerSignedOfferLetter';
import { getCandidateJobsByCandidateId } from '../controllers/candidateHisory.controller';

const router = Router();

router.post("/results/by-candidate", getCandidateMettlResultForJob);
router.get('/', verifyToken, getAllCandidates); // Paginated list
router.post('/', verifyToken, fetchAllCandidates);
router.get('/job/:jobId', verifyToken, fetchAllCandidatesByJobId); // Fetch candidates by job ID
router.get('/export', verifyToken, isSuperAdmin, exportCandidatesCsv);
router.post('/resumes/upload/:id', (req, res, next) => {
  resumeUpload(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return errorResponse(res, {}, {}, 'File too large. Maximum size is 10MB.', HTTP_STATUS.BAD_REQUEST);
      }
      if (err.code === 'LIMIT_FILE_COUNT') {
        return errorResponse(res, {}, {}, 'Too many files. Maximum is 50 files.', HTTP_STATUS.BAD_REQUEST);
      }
    }
    if (err) {
      return errorResponse(res, {}, err, err.message, HTTP_STATUS.BAD_REQUEST);
    }
    next();
  });
}, verifyToken, uploadResumes);
// router.patch('/:id/archive', verifyToken, archiveCandidate);

// Test Links APIs
router.post("/send-email/testLinks", verifyToken, sendTestLinksToMultipleCandidates);
router.get("/status/:jobId", verifyToken, getTestStatus);
// Upload offer letter by candidateId and jobId
router.post('/upload/offerLetter/:candidateId/:jobId',
  verifyToken,
  uploadSignedOfferLetter.single('signedOfferLetter'),
  uploadSignedOfferLetters
);

// Alternative: Upload offer letter by candidateJobId directly
router.post('/upload/offerLetter/candidateJob/:candidateJobId',
  verifyToken,
  uploadSignedOfferLetter.single('signedOfferLetter'),
  uploadSignedOfferLettersByCandidateJobId
);

// Update CandidateJob status
router.put('/:candidateJobId/status', verifyToken, updateCandidateStatus);
router.post('/candidate-job-history', verifyToken, getCandidateJobsByCandidateId);

export default router;
