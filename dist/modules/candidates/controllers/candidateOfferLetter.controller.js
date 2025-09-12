"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.uploadSignedOfferLettersByCandidateJobId = exports.uploadSignedOfferLetters = void 0;
const client_1 = require("@prisma/client");
const statusCodes_1 = require("../../../constants/statusCodes");
const response_1 = require("../../../utils/response");
const S3UploadService_1 = require("../../../services/S3UploadService");
const fs_1 = __importDefault(require("fs"));
const prisma = new client_1.PrismaClient();
// Helper function to update candidate job status to OFFER_ACCEPTED
const updateCandidateJobStatusToOfferAccepted = async (candidateJobId, userId) => {
    try {
        // Create new candidate job status
        const newCandidateJobStatus = await prisma.candidateJobStatus.create({
            data: {
                status: 'OFFER_ACCEPTED',
                candidateJobId: candidateJobId,
                createdById: userId,
                updatedById: userId,
            },
        });
        // Update candidate job's current status
        await prisma.candidateJob.update({
            where: { id: candidateJobId },
            data: {
                currentStatusId: newCandidateJobStatus.id,
            },
        });
        console.log(`✅ CandidateJob ${candidateJobId} status updated to OFFER_ACCEPTED`);
    }
    catch (statusError) {
        console.error('Error updating candidate job status:', statusError);
    }
};
const uploadSignedOfferLetters = async (req, res) => {
    try {
        const { candidateId, jobId } = req.params;
        const file = req.file;
        if (!file) {
            (0, response_1.errorResponse)(res, {}, {}, 'No files uploaded', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        if (!candidateId || !jobId) {
            (0, response_1.errorResponse)(res, {}, {}, 'Both candidateId and jobId are required', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        // Find candidate job for this specific candidate and job combination
        const candidateJob = await prisma.candidateJob.findFirst({
            where: {
                candidateId,
                jobId,
                isActive: true,
            },
            include: { candidate: true, job: true },
        });
        if (!candidateJob) {
            (0, response_1.errorResponse)(res, {}, {}, `Candidate Job not found for candidate ${candidateId} and job ${jobId}`, statusCodes_1.HTTP_STATUS.NOT_FOUND);
            return;
        }
        // Read file from disk storage
        const fileBuffer = fs_1.default.readFileSync(file.path);
        // Generate a meaningful filename for S3
        const candidate = candidateJob.candidate;
        const fileName = `signed-offer-letter-${candidate.firstName}-${candidate.lastName}-${Date.now()}.pdf`;
        // Upload to S3
        const { url } = await (0, S3UploadService_1.uploadToS3)({
            buffer: fileBuffer,
            keyPrefix: 'signed-offer-letters/',
            fileName,
            contentType: 'application/pdf',
        });
        // Create OfferLetter record
        const offerLetter = await prisma.offerLetter.create({
            data: {
                candidateJobId: candidateJob.id,
                offerLetterUrl: url,
            },
        });
        // Check if all required offer letters are uploaded for this job
        const job = candidateJob.job;
        const totalPositions = job.totalPositions || 1;
        // Get current job status for debugging
        const jobWithStatus = await prisma.job.findUnique({
            where: { id: job.id },
            include: { currentStatus: true }
        });
        console.log(`Debug - Job ${job.jobId} current status:`, jobWithStatus?.currentStatus?.status);
        // Count how many offer letters have been uploaded for this job
        const uploadedOfferLettersCount = await prisma.offerLetter.count({
            where: {
                candidateJob: {
                    jobId: job.id,
                    isActive: true,
                },
            },
        });
        console.log(`Debug - Job ${job.jobId}: totalPositions=${totalPositions}, uploadedCount=${uploadedOfferLettersCount}`);
        // If all required offer letters are uploaded, close the job
        if (uploadedOfferLettersCount >= totalPositions) {
            // Check if job is already closed
            const currentStatus = jobWithStatus?.currentStatus?.status;
            if (currentStatus === 'CLOSED') {
                console.log(`Job ${job.jobId} is already closed - skipping auto-close`);
            }
            else {
                // Get the current user ID from the request
                const currentUserId = req.user?.id;
                console.log(`Debug - Current user ID: ${currentUserId}`);
                if (currentUserId) {
                    try {
                        // Create new job status as CLOSED
                        const newJobStatus = await prisma.jobStatus.create({
                            data: {
                                status: 'CLOSED',
                                jobId: job.id,
                                createdById: currentUserId,
                                updatedById: currentUserId,
                            },
                        });
                        // Update job's current status
                        await prisma.job.update({
                            where: { id: job.id },
                            data: {
                                currentStatusId: newJobStatus.id,
                            },
                        });
                        console.log(`✅ Job ${job.jobId} automatically closed - all ${totalPositions} offer letters uploaded`);
                    }
                    catch (statusError) {
                        console.error('Error updating job status:', statusError);
                    }
                }
                else {
                    console.log('❌ No user ID found in request - cannot update job status');
                }
            }
        }
        else {
            console.log(`Job ${job.jobId} not closed yet - need ${totalPositions} offer letters, have ${uploadedOfferLettersCount}`);
        }
        // Update CandidateJob status to OFFER_ACCEPTED
        const currentUserId = req.user?.id;
        if (currentUserId) {
            await updateCandidateJobStatusToOfferAccepted(candidateJob.id, currentUserId);
        }
        else {
            console.log('❌ No user ID found - cannot update candidate job status');
        }
        const responseData = {
            id: offerLetter.id,
            candidateId: candidate.id,
            candidateJobId: offerLetter.candidateJobId,
            offerLetterUrl: offerLetter.offerLetterUrl,
            uploadedAt: offerLetter.createdAt,
        };
        // Clean up local file after S3 upload
        fs_1.default.unlinkSync(file.path);
        (0, response_1.successResponse)(res, responseData, {}, 'Signed offer letter uploaded successfully', statusCodes_1.HTTP_STATUS.OK);
        return;
    }
    catch (error) {
        console.error('Error uploading signed offer letter:', error);
        // Clean up local file on error
        if (req.file?.path && fs_1.default.existsSync(req.file.path)) {
            fs_1.default.unlinkSync(req.file.path);
        }
        if (error instanceof Error && error.message.includes('Only PDF files')) {
            (0, response_1.errorResponse)(res, {}, {}, error.message, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        (0, response_1.errorResponse)(res, {}, {}, 'Failed to upload signed offer letter', statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
        return;
    }
};
exports.uploadSignedOfferLetters = uploadSignedOfferLetters;
// Alternative function that accepts candidateJobId directly
const uploadSignedOfferLettersByCandidateJobId = async (req, res) => {
    try {
        const { candidateJobId } = req.params;
        const file = req.file;
        if (!file) {
            (0, response_1.errorResponse)(res, {}, {}, 'No files uploaded', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        if (!candidateJobId) {
            (0, response_1.errorResponse)(res, {}, {}, 'candidateJobId is required', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        // Find candidate job by candidateJobId
        const candidateJob = await prisma.candidateJob.findUnique({
            where: {
                id: candidateJobId,
                isActive: true,
            },
            include: { candidate: true, job: true },
        });
        if (!candidateJob) {
            (0, response_1.errorResponse)(res, {}, {}, `Candidate Job not found with ID ${candidateJobId}`, statusCodes_1.HTTP_STATUS.NOT_FOUND);
            return;
        }
        // Read file from disk storage
        const fileBuffer = fs_1.default.readFileSync(file.path);
        // Generate a meaningful filename for S3
        const candidate = candidateJob.candidate;
        const fileName = `signed-offer-letter-${candidate.firstName}-${candidate.lastName}-${Date.now()}.pdf`;
        // Upload to S3
        const { url } = await (0, S3UploadService_1.uploadToS3)({
            buffer: fileBuffer,
            keyPrefix: 'signed-offer-letters/',
            fileName,
            contentType: 'application/pdf',
        });
        // Create OfferLetter record
        const offerLetter = await prisma.offerLetter.create({
            data: {
                candidateJobId: candidateJob.id,
                offerLetterUrl: url,
            },
        });
        // Check if all required offer letters are uploaded for this job
        const job = candidateJob.job;
        const totalPositions = job.totalPositions || 1;
        // Get current job status for debugging
        const jobWithStatus = await prisma.job.findUnique({
            where: { id: job.id },
            include: { currentStatus: true }
        });
        console.log(`Debug - Job ${job.jobId} current status:`, jobWithStatus?.currentStatus?.status);
        // Count how many offer letters have been uploaded for this job
        const uploadedOfferLettersCount = await prisma.offerLetter.count({
            where: {
                candidateJob: {
                    jobId: job.id,
                    isActive: true,
                },
            },
        });
        console.log(`Debug - Job ${job.jobId}: totalPositions=${totalPositions}, uploadedCount=${uploadedOfferLettersCount}`);
        // If all required offer letters are uploaded, close the job
        if (uploadedOfferLettersCount >= totalPositions) {
            // Check if job is already closed
            const currentStatus = jobWithStatus?.currentStatus?.status;
            if (currentStatus === 'CLOSED') {
                console.log(`Job ${job.jobId} is already closed - skipping auto-close`);
            }
            else {
                // Get the current user ID from the request
                const currentUserId = req.user?.id;
                console.log(`Debug - Current user ID: ${currentUserId}`);
                if (currentUserId) {
                    try {
                        // Create new job status as CLOSED
                        const newJobStatus = await prisma.jobStatus.create({
                            data: {
                                status: 'CLOSED',
                                jobId: job.id,
                                createdById: currentUserId,
                                updatedById: currentUserId,
                            },
                        });
                        // Update job's current status
                        await prisma.job.update({
                            where: { id: job.id },
                            data: {
                                currentStatusId: newJobStatus.id,
                            },
                        });
                        console.log(`✅ Job ${job.jobId} automatically closed - all ${totalPositions} offer letters uploaded`);
                    }
                    catch (statusError) {
                        console.error('Error updating job status:', statusError);
                    }
                }
                else {
                    console.log('❌ No user ID found in request - cannot update job status');
                }
            }
        }
        else {
            console.log(`Job ${job.jobId} not closed yet - need ${totalPositions} offer letters, have ${uploadedOfferLettersCount}`);
        }
        // Update CandidateJob status to OFFER_ACCEPTED
        const currentUserId = req.user?.id;
        if (currentUserId) {
            await updateCandidateJobStatusToOfferAccepted(candidateJob.id, currentUserId);
        }
        else {
            console.log('❌ No user ID found - cannot update candidate job status');
        }
        const responseData = {
            id: offerLetter.id,
            candidateId: candidate.id,
            candidateJobId: offerLetter.candidateJobId,
            offerLetterUrl: offerLetter.offerLetterUrl,
            uploadedAt: offerLetter.createdAt,
        };
        // Clean up local file after S3 upload
        fs_1.default.unlinkSync(file.path);
        (0, response_1.successResponse)(res, responseData, {}, 'Signed offer letter uploaded successfully', statusCodes_1.HTTP_STATUS.OK);
        return;
    }
    catch (error) {
        console.error('Error uploading signed offer letter:', error);
        // Clean up local file on error
        if (req.file?.path && fs_1.default.existsSync(req.file.path)) {
            fs_1.default.unlinkSync(req.file.path);
        }
        if (error instanceof Error && error.message.includes('Only PDF files')) {
            (0, response_1.errorResponse)(res, {}, {}, error.message, statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        (0, response_1.errorResponse)(res, {}, {}, 'Failed to upload signed offer letter', statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
        return;
    }
};
exports.uploadSignedOfferLettersByCandidateJobId = uploadSignedOfferLettersByCandidateJobId;
