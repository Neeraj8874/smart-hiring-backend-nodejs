"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const candidate_controller_1 = require("../controllers/candidate.controller");
const authMiddleware_1 = require("../../../middleware/authMiddleware");
const multerResume_1 = require("../../../middleware/multerMiddleware/multerResume");
const response_1 = require("../../../utils/response");
const statusCodes_1 = require("../../../constants/statusCodes");
const multer_1 = __importDefault(require("multer"));
const candidateResume_controller_1 = require("../controllers/candidateResume.controller");
const candidateTest_controller_1 = require("../controllers/candidateTest.controller");
const candidateOfferLetter_controller_1 = require("../controllers/candidateOfferLetter.controller");
const multerSignedOfferLetter_1 = require("../../../middleware/multerMiddleware/multerSignedOfferLetter");
const candidateHisory_controller_1 = require("../controllers/candidateHisory.controller");
const router = (0, express_1.Router)();
router.post("/results/by-candidate", candidateTest_controller_1.getCandidateMettlResultForJob);
router.get('/', authMiddleware_1.verifyToken, candidate_controller_1.getAllCandidates); // Paginated list
router.post('/', authMiddleware_1.verifyToken, candidate_controller_1.fetchAllCandidates);
router.get('/job/:jobId', authMiddleware_1.verifyToken, candidate_controller_1.fetchAllCandidatesByJobId); // Fetch candidates by job ID
router.get('/export', authMiddleware_1.verifyToken, authMiddleware_1.isSuperAdmin, candidate_controller_1.exportCandidatesCsv);
router.post('/resumes/upload/:id', (req, res, next) => {
    (0, multerResume_1.resumeUpload)(req, res, (err) => {
        if (err instanceof multer_1.default.MulterError) {
            if (err.code === 'LIMIT_FILE_SIZE') {
                return (0, response_1.errorResponse)(res, {}, {}, 'File too large. Maximum size is 10MB.', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            }
            if (err.code === 'LIMIT_FILE_COUNT') {
                return (0, response_1.errorResponse)(res, {}, {}, 'Too many files. Maximum is 50 files.', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            }
        }
        if (err) {
            return (0, response_1.errorResponse)(res, {}, err, err.message, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
        }
        next();
    });
}, authMiddleware_1.verifyToken, candidateResume_controller_1.uploadResumes);
// router.patch('/:id/archive', verifyToken, archiveCandidate);
// Test Links APIs
router.post("/send-email/testLinks", authMiddleware_1.verifyToken, candidateTest_controller_1.sendTestLinksToMultipleCandidates);
router.get("/status/:jobId", authMiddleware_1.verifyToken, candidateTest_controller_1.getTestStatus);
// Upload offer letter by candidateId and jobId
router.post('/upload/offerLetter/:candidateId/:jobId', authMiddleware_1.verifyToken, multerSignedOfferLetter_1.uploadSignedOfferLetter.single('signedOfferLetter'), candidateOfferLetter_controller_1.uploadSignedOfferLetters);
// Alternative: Upload offer letter by candidateJobId directly
router.post('/upload/offerLetter/candidateJob/:candidateJobId', authMiddleware_1.verifyToken, multerSignedOfferLetter_1.uploadSignedOfferLetter.single('signedOfferLetter'), candidateOfferLetter_controller_1.uploadSignedOfferLettersByCandidateJobId);
// Update CandidateJob status
router.put('/:candidateJobId/status', authMiddleware_1.verifyToken, candidate_controller_1.updateCandidateStatus);
router.post('/candidate-job-history', authMiddleware_1.verifyToken, candidateHisory_controller_1.getCandidateJobsByCandidateId);
exports.default = router;
