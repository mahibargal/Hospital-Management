import puppeteer from 'puppeteer';
import { fileURLToPath } from 'url';
import path from 'path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const htmlPath = path.join(__dirname, 'HOSPITAL_PLATFORM_HLD.html');
const pdfPath = path.join(__dirname, 'HOSPITAL_PLATFORM_HLD.pdf');

const browser = await puppeteer.launch({ headless: true });
const page = await browser.newPage();
await page.goto(`file:///${htmlPath.replace(/\\/g, '/')}`, { waitUntil: 'networkidle0' });
await page.waitForFunction(() => window.mermaid && document.querySelectorAll('.mermaid svg').length >= 5, {
  timeout: 30000,
}).catch(() => {});
await new Promise((r) => setTimeout(r, 2000));
await page.pdf({
  path: pdfPath,
  format: 'A4',
  printBackground: true,
  margin: { top: '16mm', bottom: '16mm', left: '14mm', right: '14mm' },
});
await browser.close();
console.log(`PDF saved: ${pdfPath}`);
