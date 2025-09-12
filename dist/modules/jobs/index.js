"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.jobMetaRoutes = exports.jobRoutes = void 0;
const job_routes_1 = __importDefault(require("./routes/job.routes"));
exports.jobRoutes = job_routes_1.default;
const jobMeta_routes_1 = __importDefault(require("./routes/jobMeta.routes"));
exports.jobMetaRoutes = jobMeta_routes_1.default;
