"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const candidateAnalysis_controller_1 = require("../controllers/candidateAnalysis.controller");
const authMiddleware_1 = require("../../../middleware/authMiddleware");
const router = express_1.default.Router();
// Analyze single candidate-job match
router.post('/:id/analyze', authMiddleware_1.verifyToken, candidateAnalysis_controller_1.analyzeSingleCandidate);
// Batch analyze candidates for a job (on jobs routes)
// This will be imported in job routes
// Get candidates with analysis for a job (on jobs routes)
// This will be imported in job routes
exports.default = router;
