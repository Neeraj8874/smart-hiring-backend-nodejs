import fs from 'fs';
import path from 'path';
import axios from 'axios';
import FormData from 'form-data';

// External OCR Service Configuration
// Add to .env file:
// OCR_SERVICE_URL=http://13.220.100.152:5000/parse-resume (staging)
// OCR_SERVICE_URL=http://127.0.0.1:5000/parse-resume (local development)
const OCR_SERVICE_URL = process.env.OCR_SERVICE_URL || 'http://13.220.100.152:5000/parse-resume';

type ResumeFields = {
  data: {
    name?: string;
    email?: string;
    phone?: string;
    skills: string[];
    experience?: string;
    education?: string;
    rawText?: string;
  } | null;
  success: boolean;
  error?: string | object;
};

export const parseFileWithOCR = async (filePath: string): Promise<ResumeFields> => {
  try {
    // Check if file exists
    if (!fs.existsSync(filePath)) {
      return {
        data: null,
        success: false,
        error: 'File not found'
      };
    }

    // Create form data with the resume file
    const formData = new FormData();
    formData.append('resume', fs.createReadStream(filePath));

    console.log(`🔍 Calling external OCR service: ${OCR_SERVICE_URL}`);
    console.log(`📄 Processing file: ${path.basename(filePath)}`);

    // Call the external OCR service
    const response = await axios.post(OCR_SERVICE_URL, formData, {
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
    } else {
      throw new Error('Invalid response from OCR service');
    }

  } catch (error: any) {
    console.error(`❌ External OCR service error:`, error.message);
    
    // Return detailed error
    return {
      data: null,
      success: false,
      error: `OCR service failed: ${error.message}. Please ensure the OCR service is running at ${OCR_SERVICE_URL}`
    };
  }
};

export default {
  parseFileWithOCR
};
