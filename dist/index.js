"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const dotenv_1 = __importDefault(require("dotenv"));
const jobs_1 = require("./modules/jobs");
const candidates_1 = require("./modules/candidates");
const dashboard_1 = require("./modules/dashboard");
const path_1 = __importDefault(require("path"));
const cors_1 = __importDefault(require("cors"));
const cookie_parser_1 = __importDefault(require("cookie-parser"));
const admin_1 = require("./modules/admin");
const auth_1 = require("./modules/auth");
const reports_1 = __importDefault(require("./modules/reports"));
const mettl_1 = require("./modules/mettl");
dotenv_1.default.config();
const app = (0, express_1.default)();
const allowedOrigins = [
    'http://13.221.109.161',
    'http://localhost:3000',
    'http://44.222.228.28',
    process.env.FRONTEND_URL || ''
].filter(Boolean);
app.use((0, cors_1.default)({
    origin: function (origin, callback) {
        if (!origin)
            return callback(null, true); // allow tools like Postman
        if (allowedOrigins.includes(origin))
            return callback(null, true);
        return callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
        'Content-Type',
        'Authorization',
        'ngrok-skip-browser-warning'
    ],
    optionsSuccessStatus: 204
}));
app.use((0, cookie_parser_1.default)());
app.use('/uploads', express_1.default.static(path_1.default.join(__dirname, '../uploads')));
app.use(express_1.default.json());
app.use('/api/auth', auth_1.authUserRoutes);
app.use('/api/jobs', jobs_1.jobRoutes);
app.use('/api/jobs/meta', jobs_1.jobMetaRoutes);
app.use('/api/candidates', candidates_1.candidateRoutes);
app.use('/api/candidate-jobs', candidates_1.candidateAnalysisRoutes);
app.use('/api/dashboard', dashboard_1.dashboardRoutes);
app.use('/api/admin/roles', admin_1.roleRoutes);
app.use('/api/admin/users', admin_1.adminUserRoutes);
app.use('/api/admin/permissions', admin_1.permisissionRoutes);
app.use('/api/admin/resources', admin_1.resourceRoutes);
app.use('/api/reports', reports_1.default);
app.use('/api/mettl', mettl_1.mettlRoutes);
app.use("/health-check", (req, res) => {
    return res.json("Healthy");
});
const PORT = process.env.PORT || 8080;
app.listen(PORT, () => {
    console.log(`Server started on port ${PORT}`);
});
