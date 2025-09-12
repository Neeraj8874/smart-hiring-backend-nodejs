"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.JobService = void 0;
const db_1 = require("../../../config/db");
exports.JobService = {
    createJob: (data) => db_1.prisma.job.create({ data }),
    getAllJob: () => db_1.prisma.job.findMany()
};
