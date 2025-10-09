import express from 'express';
import { analyzeSingleCandidate, batchAnalyzeCandidates, getCandidatesWithAnalysis } from '../controllers/candidateAnalysis.controller';
import { verifyToken } from '../../../middleware/authMiddleware';

const router = express.Router();

// Analyze single candidate-job match
router.post('/:id/analyze', verifyToken, analyzeSingleCandidate);

// Batch analyze candidates for a job (on jobs routes)
// This will be imported in job routes

// Get candidates with analysis for a job (on jobs routes)
// This will be imported in job routes

export default router;
