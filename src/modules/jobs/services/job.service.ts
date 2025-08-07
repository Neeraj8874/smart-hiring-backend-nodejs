import { prisma } from "../../../config/db";

export const JobService = {
    createJob: (data: any) => prisma.job.create({ data }),
    getAllJob: () => prisma.job.findMany()
}