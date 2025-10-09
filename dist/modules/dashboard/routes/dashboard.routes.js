"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const dashboard_controller_1 = require("../controllers/dashboard.controller");
const authMiddleware_1 = require("../../../middleware/authMiddleware");
const router = express_1.default.Router();
// Dashboard analytics route
router.get('/analytics', authMiddleware_1.verifyToken, dashboard_controller_1.getAnalytics);
// Cleanup route - WARNING: Destructive operation!
router.delete('/cleanup/jobs-and-candidates', authMiddleware_1.verifyToken, dashboard_controller_1.cleanupJobsAndCandidates);
exports.default = router;
