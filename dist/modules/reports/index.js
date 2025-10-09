"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const jobReports_routes_1 = __importDefault(require("./routes/jobReports.routes"));
const candidateReports_routes_1 = __importDefault(require("./routes/candidateReports.routes"));
const candidateTestReports_routes_1 = __importDefault(require("./routes/candidateTestReports.routes"));
const router = (0, express_1.Router)();
router.use('/jobs', jobReports_routes_1.default);
router.use('/candidates', candidateReports_routes_1.default);
router.use('/candidate-test', candidateTestReports_routes_1.default);
exports.default = router;
