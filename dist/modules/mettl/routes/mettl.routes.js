"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const authMiddleware_1 = require("../../../middleware/authMiddleware");
const mettl_controller_1 = require("../controllers/mettl.controller");
const router = (0, express_1.Router)();
router.get('/assessements', authMiddleware_1.verifyToken, mettl_controller_1.getMettlAssessments);
router.post('/assessements-mapping', authMiddleware_1.verifyToken, mettl_controller_1.createOrUpdateJobRoleAssessmentMapping);
exports.default = router;
