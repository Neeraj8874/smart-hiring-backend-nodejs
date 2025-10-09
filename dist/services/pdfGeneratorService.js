"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateAiPdfFromTemplate = exports.generatePdfFromTemplate = void 0;
const puppeteer_1 = __importDefault(require("puppeteer"));
const handlebars_1 = __importDefault(require("handlebars"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const pdfData_1 = require("../utils/pdfData");
/**
 * Generates a PDF from a Handlebars HTML template.
 *
 * @param templatePath - Path to the HTML template file
 * @param data - Object containing dynamic data to render in the template
 * @returns Buffer containing the generated PDF
 */
const generatePdfFromTemplate = async (templatePath, jobId) => {
    const cssPath = path_1.default.resolve(__dirname, '../templates/styles.css');
    const logoPath = path_1.default.join(__dirname, '../templates/logo.png');
    const htmlTemplatePath = templatePath;
    const footerPath = path_1.default.join(__dirname, '../templates/footer.html');
    const footerTemplate = fs_1.default.readFileSync(footerPath, 'utf-8');
    // Load logo as base64
    const logoData = fs_1.default.readFileSync(logoPath).toString('base64');
    const styleContent = fs_1.default.readFileSync(cssPath, 'utf-8');
    const absolutePath = path_1.default.resolve(templatePath);
    const templateContent = fs_1.default.readFileSync(htmlTemplatePath, 'utf-8');
    const finalData = (0, pdfData_1.formatJobDataForPdf)({
        data: await (0, pdfData_1.getJobDescriptionJsonData)(jobId),
        logoData,
        styleContent,
    });
    const compiledHtml = handlebars_1.default.compile(templateContent)(finalData);
    const browser = await puppeteer_1.default.launch({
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
exports.generatePdfFromTemplate = generatePdfFromTemplate;
const generateAiPdfFromTemplate = async (templatePath, jobId, aiJobDescription) => {
    const cssPath = path_1.default.resolve(__dirname, '../templates/styles.css');
    const logoPath = path_1.default.join(__dirname, '../templates/logo.png');
    const footerPath = path_1.default.join(__dirname, '../templates/footer.html');
    const footerTemplate = fs_1.default.readFileSync(footerPath, 'utf-8');
    // Load logo as base64
    const logoData = fs_1.default.readFileSync(logoPath).toString('base64');
    const styleContent = fs_1.default.readFileSync(cssPath, 'utf-8');
    const templateContent = fs_1.default.readFileSync(templatePath, 'utf-8');
    const { formatAiJobDataForPdf } = await Promise.resolve().then(() => __importStar(require('../utils/pdfData')));
    const finalData = await formatAiJobDataForPdf(jobId, aiJobDescription, logoData, styleContent);
    const compiledHtml = handlebars_1.default.compile(templateContent)(finalData);
    const browser = await puppeteer_1.default.launch({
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
exports.generateAiPdfFromTemplate = generateAiPdfFromTemplate;
