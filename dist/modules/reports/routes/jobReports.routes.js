"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const jobReports_controller_1 = require("../controllers/jobReports.controller");
const authMiddleware_1 = require("../../../middleware/authMiddleware");
const router = (0, express_1.Router)();
// GET /api/reports/jobs
router.get('/', authMiddleware_1.verifyToken, jobReports_controller_1.getJobReports);
// POST /api/reports/jobs (body parameters)
router.post('/', authMiddleware_1.verifyToken, jobReports_controller_1.getJobReports);
// GET /api/reports/jobs/export
router.get('/export', authMiddleware_1.verifyToken, jobReports_controller_1.exportJobCsv);
exports.default = router;
