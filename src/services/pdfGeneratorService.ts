import puppeteer from 'puppeteer';
import handlebars from 'handlebars';
import fs from 'fs';
import path from 'path';
import { whyJoinUs } from '../constants/data';
import { formatJobDataForPdf, getJobDescriptionJsonData } from '../utils/pdfData';

/**
 * Generates a PDF from a Handlebars HTML template.
 *
 * @param templatePath - Path to the HTML template file
 * @param data - Object containing dynamic data to render in the template
 * @returns Buffer containing the generated PDF
 */
export const generatePdfFromTemplate = async (
  templatePath: string,
  jobId: string
): Promise<Buffer> => {
  const cssPath = path.resolve(__dirname, '../templates/styles.css');
  const logoPath = path.join(__dirname, '../templates/logo.png');
  const htmlTemplatePath = templatePath
  const footerPath = path.join(__dirname, '../templates/footer.html');
  const footerTemplate = fs.readFileSync(footerPath, 'utf-8')

  // Load logo as base64
  const logoData = fs.readFileSync(logoPath).toString('base64');
  const styleContent = fs.readFileSync(cssPath, 'utf-8');

  const absolutePath = path.resolve(templatePath);
  const templateContent = fs.readFileSync(htmlTemplatePath, 'utf-8');

  const finalData = formatJobDataForPdf({
    data: await getJobDescriptionJsonData(jobId),
    logoData,
    styleContent,
  });

  const compiledHtml = handlebars.compile(templateContent)(finalData);

  const browser = await puppeteer.launch({
    headless: true, executablePath: process.env.PUPPETEER_EXECUTABLE_PATH,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });
  const page = await browser.newPage();
  await page.setContent(compiledHtml, { waitUntil: 'domcontentloaded' });

  const pdfUint8 = await page.pdf({ 
    format: 'A4', 
    printBackground: true, 
    displayHeaderFooter: true, 
    footerTemplate,
    margin: {
      top: '0.5in',
      right: '0.5in',
      bottom: '0.8in',
      left: '0.5in'
    }
  });
  await browser.close();

  return Buffer.from(pdfUint8);
};

export const generateAiPdfFromTemplate = async (
  templatePath: string,
  jobId: string,
  aiJobDescription: any
): Promise<Buffer> => {
  const cssPath = path.resolve(__dirname, '../templates/styles.css');
  const logoPath = path.join(__dirname, '../templates/logo.png');
  const footerPath = path.join(__dirname, '../templates/footer.html');
  const footerTemplate = fs.readFileSync(footerPath, 'utf-8')

  // Load logo as base64
  const logoData = fs.readFileSync(logoPath).toString('base64');
  const styleContent = fs.readFileSync(cssPath, 'utf-8');

  const templateContent = fs.readFileSync(templatePath, 'utf-8');

  const { formatAiJobDataForPdf } = await import('../utils/pdfData');
  const finalData = await formatAiJobDataForPdf(jobId, aiJobDescription, logoData, styleContent);

  const compiledHtml = handlebars.compile(templateContent)(finalData);

  const browser = await puppeteer.launch({
    headless: true, executablePath: process.env.PUPPETEER_EXECUTABLE_PATH,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });
  const page = await browser.newPage();
  await page.setContent(compiledHtml, { waitUntil: 'domcontentloaded' });

  const pdfUint8 = await page.pdf({ 
    format: 'A4', 
    printBackground: true, 
    displayHeaderFooter: true, 
    footerTemplate,
    margin: {
      top: '0.5in',
      right: '0.5in',
      bottom: '0.8in',
      left: '0.5in'
    }
  });
  await browser.close();

  return Buffer.from(pdfUint8);
};
