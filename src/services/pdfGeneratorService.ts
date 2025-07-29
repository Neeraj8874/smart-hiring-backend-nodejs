import puppeteer from 'puppeteer';
import handlebars from 'handlebars';
import fs from 'fs';
import path from 'path';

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
  const absolutePath = path.resolve(templatePath);
  const templateContent = fs.readFileSync(absolutePath, 'utf-8');
  const compiledHtml = handlebars.compile(templateContent)(data);

  const browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  await page.setContent(compiledHtml, { waitUntil: 'networkidle0' });

  const pdfUint8 = await page.pdf({ format: 'A4', printBackground: true });
  await browser.close();

  return Buffer.from(pdfUint8);
};
