"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.uploadResumes = exports.bulkUploadCandidates = void 0;
const db_1 = require("../../../config/db");
const response_1 = require("../../../utils/response");
const fs_1 = __importDefault(require("fs"));
const statusCodes_1 = require("../../../constants/statusCodes");
const messages_1 = require("../../../constants/messages");
const S3UploadService_1 = require("../../../services/S3UploadService");
const ocrService_1 = require("../../../services/ocrService");
const candidateAnalysisService_1 = __importDefault(require("../../../services/candidateAnalysisService"));
const FormData = require('form-data');
const bulkUploadCandidates = async (req, res) => {
    try {
        const files = req.files;
        if (!files || files.length === 0) {
            (0, response_1.errorResponse)(res, {}, {}, 'No files uploaded', 400);
        }
        const uploadedFiles = files.map((file) => ({
            originalName: file.originalname,
            fileName: file.filename,
            path: `/uploads/${file.filename}`, // relative path
        }));
        (0, response_1.successResponse)(res, uploadedFiles, 'Resumes uploaded successfully');
    }
    catch (error) {
        (0, response_1.errorResponse)(res, error, 'Upload failed');
    }
};
exports.bulkUploadCandidates = bulkUploadCandidates;
// Upload Resumes and Fetch Details
// export const uploadResumess = async (req: Request, res: Response) => {
//     try {
//       const files = req.files as Express.Multer.File[];
//       const jobId = req.params.id;
//       if (!jobId) {
//         errorResponse(res, {}, {}, 'jobId required!', HTTP_STATUS.BAD_REQUEST);
//         return;
//       }
//         // ✅ Get Job Details for folder structure
//       const job = await prisma.job.findUnique({
//         where: { id: jobId },
//         include: { country: true, customer: true },
//       });
//       if (!job) { 
//         errorResponse(res, {}, {}, JOB_MESSAGES.JOB_NOT_FOUND, HTTP_STATUS.NOT_FOUND)
//         return;
//       }
//         const now = new Date();
//         const year = now.getFullYear().toString();
//         const month = `${now.getMonth() + 1}`.padStart(2, '0');
//         const country = job.country.name.replace(/\s+/g, '_');
//         const customer = job.customer.name.replace(/\s+/g, '_');
//       // const finalFolderPath = path.join(
//       //   __dirname,
//       //   '../../uploads/resumes',
//       //   year,
//       //   month,
//       //   country,
//       //   customer
//       // );
//         // fs.mkdirSync(finalFolderPath, { recursive: true });
//       const candidates: any[] = [];
//       for (const file of files) {
//         // const targetPath = path.join(finalFolderPath, file.originalname);
//         // fs.renameSync(file.path, targetPath); // Move file from temp to final location
//         const filePath = file.path;
//         const fileBuffer = fs.readFileSync(filePath); // ✅ Read as Buffer
//         const { url } = await uploadToS3({
//           buffer: fileBuffer,
//           keyPrefix: `resumes/${year}/${month}/${country}/${customer}/`,
//           fileName: file.originalname,
//         });
//         // Send to Python microservice
//         // const form = new FormData();
//         // form.append('resume', fs.createReadStream(targetPath), file.originalname);
//         // const parsedResponse = await axios.post(
//         //   'http://localhost:5000/parse-resume',
//         //   form,
//         //   { headers: form.getHeaders() }
//         // );
//         const parsed = await parseFileWithOCR(filePath)
//         if (parsed.success && parsed?.data?.email) {
//           const { name, email, phone, skills } = parsed.data
//           const [firstName, ...rest] = name?.split(' ') ?? ['Unknown'];
//           const lastName = rest.join(' ') || 'N/A';
//           const candidateEmailExists = await prisma.candidate.findUnique({
//             where: { email }
//           })
//           let candidate;
//           if (!candidateEmailExists) {
//             candidate = await prisma.candidate.create({
//               data: {
//                 firstName,
//                 lastName,
//                 email,
//                 phone,
//               },
//             });
//           } else {
//             candidate = candidateEmailExists;
//           }
//           const existingCandidateJob = await prisma.candidateJob.findUnique({
//             where: {
//               candidateId_jobId: {
//                 candidateId: candidate.id,
//                 jobId,
//               },
//             },
//           });
//           let candidateJob;
//           if (!existingCandidateJob) {
//             candidateJob = await prisma.candidateJob.create({
//               data: {
//                 candidateId: candidate.id,
//                 jobId,
//               },
//             });
//           } else {
//             candidateJob = await prisma.candidateJob.update({
//               data: {
//               }
//             })
//           }
//           const candidateResume = await prisma.candidateResume.create({
//             data: {
//               candidateJobId: candidateJob.id,
//               resumeUrl: url,
//               parsedData: parsed.data,
//             },
//           });
//           fs.unlinkSync(filePath); 
//           candidates.push(candidate, );
//         } else {
//           console.error(`Parsing failed for ${file.originalname}:`, parsed);
//         }
//       }
//         successResponse(res, candidates, {}, 'Resumes processed and candidates created', HTTP_STATUS.OK);
//         return
//     } catch (error) {
//       console.error('Upload failed:', error);
//         errorResponse(res, {}, error, ERROR_MESSAGES.SOMETHING_WENT_WRONG, HTTP_STATUS.INTERNAL_SERVER_ERROR);
//         return
//     }
//   };
// Upload Resumes and Fetch Details
const uploadResumes = async (req, res) => {
    try {
        const files = req.files;
        const jobId = req.params.id;
        if (!jobId) {
            (0, response_1.errorResponse)(res, {}, {}, 'jobId required!', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        if (!files || files.length === 0) {
            (0, response_1.errorResponse)(res, {}, {}, 'No files uploaded!', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
            return;
        }
        // ✅ Get Job Details for folder structure
        const job = await db_1.prisma.job.findUnique({
            where: { id: jobId },
            include: {
                country: true,
                customer: true,
                jobRole: true
            },
        });
        if (!job) {
            (0, response_1.errorResponse)(res, {}, {}, messages_1.JOB_MESSAGES.JOB_NOT_FOUND, statusCodes_1.HTTP_STATUS.NOT_FOUND);
            return;
        }
        const now = new Date();
        const year = now.getFullYear().toString();
        const month = `${now.getMonth() + 1}`.padStart(2, '0');
        const country = job.country.name.replace(/\s+/g, '_');
        const customer = job.customer.name.replace(/\s+/g, '_');
        const jobRole = job.jobRole.name.replace(/\s+/g, '_');
        const candidates = [];
        const errors = [];
        for (const file of files) {
            try {
                const filePath = file.path;
                const fileBuffer = fs_1.default.readFileSync(filePath);
                // Upload to S3
                const { url } = await (0, S3UploadService_1.uploadToS3)({
                    buffer: fileBuffer,
                    keyPrefix: `resumes/${year}/${month}/${country}/${customer}/${jobRole}/`,
                    fileName: file.originalname,
                });
                // Parse resume with OCR
                const parsed = await (0, ocrService_1.parseFileWithOCR)(filePath);
                if (parsed.success && parsed?.data?.email) {
                    const { name, email, phone, skills } = parsed.data;
                    const [firstName, ...rest] = name?.split(' ') ?? ['Unknown'];
                    const lastName = rest.join(' ') || 'N/A';
                    // Start a transaction for data consistency
                    const result = await db_1.prisma.$transaction(async (tx) => {
                        // Check if candidate with this email already exists
                        let candidate = await tx.candidate.findUnique({
                            where: { email }
                        });
                        if (!candidate) {
                            // Create new candidate if doesn't exist
                            candidate = await tx.candidate.create({
                                data: {
                                    firstName,
                                    lastName,
                                    email,
                                    phone: phone || null,
                                },
                            });
                        }
                        else {
                            // Update existing candidate with latest information
                            candidate = await tx.candidate.update({
                                where: { id: candidate.id },
                                data: {
                                    firstName,
                                    lastName,
                                    phone: phone || candidate.phone, // Keep existing phone if new one is empty
                                    updatedAt: new Date(),
                                },
                            });
                        }
                        // Check if there's an existing active candidateJob for this candidate and job
                        const existingCandidateJob = await tx.candidateJob.findFirst({
                            where: {
                                candidateId: candidate.id,
                                jobId,
                                isActive: true,
                            },
                        });
                        let candidateJob;
                        let initialStatus;
                        if (existingCandidateJob) {
                            // Mark existing candidateJob as inactive
                            await tx.candidateJob.update({
                                where: { id: existingCandidateJob.id },
                                data: {
                                    isActive: false,
                                    updatedAt: new Date(),
                                },
                            });
                            // Create new candidateJob
                            candidateJob = await tx.candidateJob.create({
                                data: {
                                    candidateId: candidate.id,
                                    jobId,
                                    isActive: true,
                                },
                            });
                            // Create initial status
                            initialStatus = await tx.candidateJobStatus.create({
                                data: {
                                    status: 'APPLIED',
                                    candidateJobId: candidateJob.id,
                                    createdById: req.user?.id || 'system', // Use system if no user
                                    updatedById: req.user?.id || 'system',
                                },
                            });
                            // Update candidateJob with currentStatusId
                            candidateJob = await tx.candidateJob.update({
                                where: { id: candidateJob.id },
                                data: {
                                    currentStatusId: initialStatus.id,
                                },
                            });
                        }
                        else {
                            // Create new candidateJob if none exists
                            candidateJob = await tx.candidateJob.create({
                                data: {
                                    candidateId: candidate.id,
                                    jobId,
                                    isActive: true,
                                },
                            });
                            // Create initial status
                            initialStatus = await tx.candidateJobStatus.create({
                                data: {
                                    status: 'APPLIED',
                                    candidateJobId: candidateJob.id,
                                    createdById: req.user?.id || 'system', // Use system if no user
                                    updatedById: req.user?.id || 'system',
                                },
                            });
                            // Update candidateJob with currentStatusId
                            candidateJob = await tx.candidateJob.update({
                                where: { id: candidateJob.id },
                                data: {
                                    currentStatusId: initialStatus.id,
                                },
                            });
                        }
                        // Create candidate resume record
                        const candidateResume = await tx.candidateResume.create({
                            data: {
                                candidateJobId: candidateJob.id,
                                resumeUrl: url,
                                parsedData: parsed.data || {},
                                isActive: true,
                            },
                        });
                        return {
                            candidate,
                            candidateJob: {
                                ...candidateJob,
                                currentStatus: initialStatus
                            },
                            candidateResume,
                        };
                    });
                    // Clean up temp file
                    fs_1.default.unlinkSync(filePath);
                    // Add to successful candidates list
                    candidates.push({
                        ...result.candidate,
                        candidateJobId: result.candidateJob.id,
                        resumeUrl: url,
                        status: result.candidateJob.currentStatus?.status || 'APPLIED',
                        parsedData: parsed.data,
                        fileName: file.originalname,
                    });
                    // Auto-trigger AI analysis in the background (non-blocking)
                    setImmediate(async () => {
                        try {
                            const jobWithDetails = await db_1.prisma.job.findUnique({
                                where: { id: jobId },
                                include: {
                                    jobRole: true,
                                    jobSkills: {
                                        where: { isActive: true },
                                        include: {
                                            skill: true,
                                            skillLevel: true
                                        }
                                    },
                                    jobDetails: {
                                        include: {
                                            jobDetailQualifications: {
                                                where: { isActive: true },
                                                include: {
                                                    qualification: true
                                                }
                                            }
                                        }
                                    }
                                }
                            });
                            if (jobWithDetails && parsed.data) {
                                const analysis = await candidateAnalysisService_1.default.analyzeCandidateJobMatch(parsed.data, jobWithDetails);
                                await db_1.prisma.candidateJobAnalysis.create({
                                    data: {
                                        candidateJobId: result.candidateJob.id,
                                        matchScore: analysis.matchScore,
                                        matchReasons: analysis.matchReasons,
                                        missingSkills: analysis.missingSkills,
                                        strengths: analysis.strengths,
                                        onboardingPlan: analysis.onboardingPlan,
                                        talentAcqNotes: analysis.talentAcqNotes,
                                        fullAnalysis: analysis
                                    }
                                });
                                console.log(`✅ Auto-analysis completed for candidate ${result.candidate.email} (Score: ${analysis.matchScore})`);
                            }
                        }
                        catch (analysisError) {
                            console.error('Auto-analysis failed (non-blocking):', analysisError);
                            // Don't fail the upload if analysis fails
                        }
                    });
                }
                else {
                    // Clean up temp file even if parsing failed
                    fs_1.default.unlinkSync(filePath);
                    errors.push({
                        fileName: file.originalname,
                        error: 'Resume parsing failed or no email found',
                        details: parsed.error || 'Invalid resume format',
                    });
                    console.error(`Parsing failed for ${file.originalname}:`, parsed);
                }
            }
            catch (fileError) {
                // Clean up temp file in case of error
                try {
                    fs_1.default.unlinkSync(file.path);
                }
                catch (unlinkError) {
                    console.error('Failed to delete temp file:', unlinkError);
                }
                errors.push({
                    fileName: file.originalname,
                    error: 'File processing failed',
                    details: fileError instanceof Error ? fileError.message : 'Unknown error',
                });
                console.error(`Processing failed for ${file.originalname}:`, fileError);
            }
        }
        // Prepare response
        const responseData = {
            processedFiles: files.length,
            successfulCandidates: candidates.length,
            failedFiles: errors.length,
            candidates,
            errors: errors.length > 0 ? errors : undefined,
            jobInfo: {
                id: job.id,
                role: job.jobRole.name,
                country: job.country.name,
                customer: job.customer.name,
            },
        };
        if (candidates.length > 0) {
            (0, response_1.successResponse)(res, responseData, {}, `Successfully processed ${candidates.length} out of ${files.length} resumes`, statusCodes_1.HTTP_STATUS.OK);
        }
        else {
            (0, response_1.errorResponse)(res, responseData, {}, 'No resumes were successfully processed', statusCodes_1.HTTP_STATUS.BAD_REQUEST);
        }
    }
    catch (error) {
        console.error('Upload failed:', error);
        // Clean up any remaining temp files
        if (req.files) {
            const files = req.files;
            files.forEach(file => {
                try {
                    fs_1.default.unlinkSync(file.path);
                }
                catch (unlinkError) {
                    console.error('Failed to delete temp file:', unlinkError);
                }
            });
        }
        (0, response_1.errorResponse)(res, {}, error, messages_1.ERROR_MESSAGES.SOMETHING_WENT_WRONG, statusCodes_1.HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
};
exports.uploadResumes = uploadResumes;
