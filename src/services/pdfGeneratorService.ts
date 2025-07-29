import puppeteer from 'puppeteer';
import handlebars from 'handlebars';
import fs from 'fs';
import path from 'path';
import { whyJoinUs } from '../constants/data';

/**
 * Generates a PDF from a Handlebars HTML template.
 *
 * @param templatePath - Path to the HTML template file
 * @param data - Object containing dynamic data to render in the template
 * @returns Buffer containing the generated PDF
 */
export const generatePdfFromTemplate = async (
  templatePath: string,
  data: Record<string, any>
): Promise<Buffer> => {
  const cssPath = path.resolve(__dirname, '../templates/styles.css');
  const logoPath = path.join(__dirname, '../templates/logo.png');
  const htmlTemplatePath = templatePath
  const footerPath = path.join(__dirname, '../templates/footer.html');
  const footerTemplate = fs.readFileSync(footerPath, 'utf-8')

  console.log("PDF data", htmlTemplatePath, data)

   // Load logo as base64
   const logoData = fs.readFileSync(logoPath).toString('base64');
   const styleContent = fs.readFileSync(cssPath, 'utf-8');

  const absolutePath = path.resolve(templatePath);
  const templateContent = fs.readFileSync(htmlTemplatePath, 'utf-8');

 const finalData = {
    ...data,
    logo: logoData,
    jobRole: data.jobRole.name,
    currencySymbol:data.country.currencySymbol,
    project:data.project.name,
    country:data.country.name,
    jobType:data.jobType.name,
    employmentType:data.employmentType.name,
    workingCondition:data.workingCondition.name,
    jobSummary: data.jobSummary,
    aboutUs: whyJoinUs,
    qualification: data.jobDetails.workingConditionNote,
    minSalary: data.jobDetails.minSalary,
    maxSalary: data.jobDetails.maxSalary,
    primarySkills: "ReactJs",
    secondarySkills: "AWS",
    inlineStyles: `<style>${styleContent}</style>`
 }

  const compiledHtml = handlebars.compile(templateContent)(finalData);

  const browser = await puppeteer.launch({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--no-sandbox', '--disable-setuid-sandbox'], });
  const page = await browser.newPage();
  await page.setContent(compiledHtml, { waitUntil: 'domcontentloaded' });

  const pdfUint8 = await page.pdf({ format: 'A4', printBackground: true,  displayHeaderFooter: true, footerTemplate });
  await browser.close();

  return Buffer.from(pdfUint8);
};
