"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const candidateReports_controller_1 = require("../controllers/candidateReports.controller");
const authMiddleware_1 = require("../../../middleware/authMiddleware");
const router = (0, express_1.Router)();
// GET /api/reports/candidates - for comprehensive candidate data
router.get('/', authMiddleware_1.verifyToken, candidateReports_controller_1.getAllCandidates);
router.post('/', authMiddleware_1.verifyToken, candidateReports_controller_1.getAllCandidates);
// GET /api/reports/candidates/export - for CSV export
router.get('/export', authMiddleware_1.verifyToken, candidateReports_controller_1.exportCandidateCsv);
exports.default = router;
