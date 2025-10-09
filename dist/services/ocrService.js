"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseFileWithOCR = void 0;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const axios_1 = __importDefault(require("axios"));
const form_data_1 = __importDefault(require("form-data"));
// External OCR Service Configuration
// Add to .env file:
// OCR_SERVICE_URL=http://13.220.100.152:5000/parse-resume (staging)
// OCR_SERVICE_URL=http://127.0.0.1:5000/parse-resume (local development)
const OCR_SERVICE_URL = process.env.OCR_SERVICE_URL || 'http://13.220.100.152:5000/parse-resume';
const parseFileWithOCR = async (filePath) => {
    try {
        // Check if file exists
        if (!fs_1.default.existsSync(filePath)) {
            return {
                data: null,
                success: false,
                error: 'File not found'
            };
        }
        // Create form data with the resume file
        const formData = new form_data_1.default();
        formData.append('resume', fs_1.default.createReadStream(filePath));
        console.log(`🔍 Calling external OCR service: ${OCR_SERVICE_URL}`);
        console.log(`📄 Processing file: ${path_1.default.basename(filePath)}`);
        // Call the external OCR service
        const response = await axios_1.default.post(OCR_SERVICE_URL, formData, {
            headers: {
                ...formData.getHeaders(),
            },
            timeout: 60000, // 60 second timeout for complex resumes
            maxContentLength: Infinity,
            maxBodyLength: Infinity
        });
        // Parse the response
        if (response.data) {
            // Handle different response formats
            const responseData = response.data.data || response.data;
            const extractedData = {
                name: responseData?.name || undefined,
                email: responseData?.email || undefined,
                phone: responseData?.phone || undefined,
                skills: responseData?.skills || [],
                experience: responseData?.experience || undefined,
                education: responseData?.education || undefined,
                rawText: responseData?.rawText || responseData?.raw_text || undefined
            };
            console.log(`✅ OCR Service Response:`);
            console.log(`   - Name: ${extractedData.name || 'Not found'}`);
            console.log(`   - Email: ${extractedData.email || 'Not found'}`);
            console.log(`   - Phone: ${extractedData.phone || 'Not found'}`);
            console.log(`   - Skills: ${extractedData.skills?.length || 0} found`);
            // Validate that we got meaningful data
            if (!extractedData.name && !extractedData.email) {
                return {
                    data: extractedData,
                    success: false,
                    error: 'OCR service did not extract essential information (name or email)'
                };
            }
            return {
                data: extractedData,
                success: true
            };
        }
        else {
            throw new Error('Invalid response from OCR service');
        }
    }
    catch (error) {
        console.error(`❌ External OCR service error:`, error.message);
        // Return detailed error
        return {
            data: null,
            success: false,
            error: `OCR service failed: ${error.message}. Please ensure the OCR service is running at ${OCR_SERVICE_URL}`
        };
    }
};
exports.parseFileWithOCR = parseFileWithOCR;
exports.default = {
    parseFileWithOCR: exports.parseFileWithOCR
};
