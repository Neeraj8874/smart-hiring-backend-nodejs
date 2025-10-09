"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.candidateAnalysisRoutes = exports.candidateRoutes = void 0;
const candidate_routes_1 = __importDefault(require("./routes/candidate.routes"));
exports.candidateRoutes = candidate_routes_1.default;
const candidateAnalysis_routes_1 = __importDefault(require("./routes/candidateAnalysis.routes"));
exports.candidateAnalysisRoutes = candidateAnalysis_routes_1.default;
