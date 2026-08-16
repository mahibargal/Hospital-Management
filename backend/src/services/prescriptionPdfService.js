const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');
const { query } = require('../config/db');

const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, '../../uploads/prescriptions');
const SIGNATURE_DIR = process.env.SIGNATURE_UPLOAD_DIR || path.join(__dirname, '../../uploads/signatures');
const LEFT_MARGIN = 50;
const CONTENT_WIDTH = 495;
const PAGE_BOTTOM = 720;

function ensureUploadDir() {
  if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  }
}

async function fetchPrescriptionData(prescriptionId) {
  const result = await query(
    `SELECT p.*, d.first_name as doctor_first, d.last_name as doctor_last, d.qualification, d.signature_url,
            pt.first_name as patient_first, pt.last_name as patient_last, pt.age, pt.gender, pt.blood_group,
            h.name as hospital_name, h.address as hospital_address, h.phone as hospital_phone
     FROM prescriptions p
     JOIN doctors d ON d.id = p.doctor_id
     JOIN patients pt ON pt.id = p.patient_id
     JOIN hospitals h ON h.id = pt.hospital_id
     WHERE p.id = $1`,
    [prescriptionId]
  );
  if (result.rows.length === 0) return null;

  const medicines = await query(
    `SELECT * FROM prescription_medicines WHERE prescription_id = $1 ORDER BY medicine_name`,
    [prescriptionId]
  );

  return { ...result.rows[0], medicines: medicines.rows };
}

function scheduleLabel(med) {
  const parts = [];
  if (med.morning) parts.push('Morning');
  if (med.afternoon) parts.push('Afternoon');
  if (med.night) parts.push('Night');
  return parts.join(', ') || 'As directed';
}

function ensureSpace(doc, neededHeight) {
  if (doc.y + neededHeight > PAGE_BOTTOM) {
    doc.addPage();
    doc.x = doc.page.margins.left;
  }
}

function contentWidth(doc) {
  return doc.page.width - doc.page.margins.left - doc.page.margins.right;
}

function prepareText(text) {
  return String(text || '')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .flatMap((word) => {
      if (word.length <= 40) return [word];
      return word.match(/.{1,40}/g) || [word];
    })
    .join(' ');
}

function textHeight(doc, text, width) {
  return doc.heightOfString(String(text || '-'), { width, align: 'left' });
}

function drawWrappedText(doc, text, x, y, width, options = {}) {
  const { font = 'Helvetica', fontSize = 9, color = '#334155', lineGap = 2 } = options;
  doc.font(font).fontSize(fontSize).fillColor(color);
  doc.text(String(text || '-'), x, y, { width, lineGap, align: 'left' });
}

function drawInstructionsSection(doc, instructions, startY) {
  const width = contentWidth(doc);
  doc.x = LEFT_MARGIN;
  doc.y = startY;
  ensureSpace(doc, 60);

  doc.fillColor('#1e293b').fontSize(11).font('Helvetica-Bold')
    .text('Special Instructions', { width, lineGap: 2 });
  doc.moveDown(0.4);

  doc.font('Helvetica').fontSize(10).fillColor('#475569');
  doc.text(prepareText(instructions), { width, lineGap: 4, paragraphGap: 2 });
}

async function generatePrescriptionPdf(prescriptionId) {
  ensureUploadDir();
  const data = await fetchPrescriptionData(prescriptionId);
  if (!data) throw Object.assign(new Error('Prescription not found'), { status: 404 });

  const filename = `prescription-${prescriptionId}.pdf`;
  const filepath = path.join(UPLOAD_DIR, filename);

  await new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50, size: 'A4' });
    const stream = fs.createWriteStream(filepath);
    doc.pipe(stream);

    // Header
    doc.fillColor('#0EA5E9').fontSize(22).font('Helvetica-Bold')
      .text(data.hospital_name || 'MediCare Hospital', { align: 'center' });
    doc.fillColor('#64748b').fontSize(10).font('Helvetica')
      .text(data.hospital_address || '', { align: 'center' })
      .text(data.hospital_phone ? `Phone: ${data.hospital_phone}` : '', { align: 'center' });

    doc.moveDown(0.5);
    doc.strokeColor('#0EA5E9').lineWidth(2)
      .moveTo(50, doc.y).lineTo(545, doc.y).stroke();
    doc.moveDown(1);

    doc.fillColor('#0EA5E9').fontSize(16).font('Helvetica-Bold')
      .text('PRESCRIPTION', { align: 'center' });
    doc.moveDown(1);

    // Patient & Doctor info
    const infoY = doc.y;
    doc.fillColor('#1e293b').fontSize(11).font('Helvetica-Bold').text('Patient Details', 50, infoY);
    doc.font('Helvetica').fontSize(10).fillColor('#475569');
    doc.text(`Name: ${data.patient_first} ${data.patient_last}`, 50, infoY + 18);
    doc.text(`Age/Gender: ${data.age || 'N/A'} / ${data.gender || 'N/A'}`, 50, infoY + 32);
    if (data.blood_group) doc.text(`Blood Group: ${data.blood_group}`, 50, infoY + 46);

    doc.fillColor('#1e293b').fontSize(11).font('Helvetica-Bold').text('Doctor Details', 320, infoY);
    doc.font('Helvetica').fontSize(10).fillColor('#475569');
    doc.text(`Dr. ${data.doctor_first} ${data.doctor_last}`, 320, infoY + 18);
    if (data.qualification) doc.text(data.qualification, 320, infoY + 32);
    doc.text(`Date: ${new Date(data.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}`, 320, infoY + 46);

    doc.moveDown(4);

    // Medicines table header
    const tableTop = doc.y + 10;
    doc.rect(50, tableTop, 495, 22).fill('#0EA5E9');
    doc.fillColor('#ffffff').fontSize(9).font('Helvetica-Bold');
    doc.text('#', 58, tableTop + 7, { width: 20 });
    doc.text('Medicine', 80, tableTop + 7, { width: 130 });
    doc.text('Dosage', 215, tableTop + 7, { width: 70 });
    doc.text('Schedule', 290, tableTop + 7, { width: 100 });
    doc.text('Days', 395, tableTop + 7, { width: 40 });
    doc.text('Notes', 440, tableTop + 7, { width: 100 });

    let rowY = tableTop + 28;
    doc.font('Helvetica').fontSize(9).fillColor('#334155');

    data.medicines.forEach((med, idx) => {
      const notes = med.special_instructions || '-';
      const rowHeight = Math.max(
        20,
        textHeight(doc, String(idx + 1), 20),
        textHeight(doc, med.medicine_name, 130),
        textHeight(doc, med.dosage || '-', 70),
        textHeight(doc, scheduleLabel(med), 100),
        textHeight(doc, String(med.days || '-'), 40),
        textHeight(doc, notes, 100),
      ) + 8;

      if (rowY + rowHeight > PAGE_BOTTOM) {
        doc.addPage();
        rowY = 50;
      }

      if (idx % 2 === 0) {
        doc.rect(50, rowY - 4, CONTENT_WIDTH, rowHeight).fill('#f8fafc');
        doc.fillColor('#334155');
      }

      drawWrappedText(doc, String(idx + 1), 58, rowY, 20);
      drawWrappedText(doc, med.medicine_name, 80, rowY, 130);
      drawWrappedText(doc, med.dosage || '-', 215, rowY, 70);
      drawWrappedText(doc, scheduleLabel(med), 290, rowY, 100);
      drawWrappedText(doc, String(med.days || '-'), 395, rowY, 40);
      drawWrappedText(doc, notes, 440, rowY, 100);
      rowY += rowHeight;
    });

    // Instructions — reset doc.x after absolute-positioned table rows
    if (data.instructions) {
      drawInstructionsSection(doc, data.instructions, Math.max(doc.y, rowY + 20));
    }

    // Footer — placed after content so long instructions don't overflow
    doc.x = LEFT_MARGIN;
    ensureSpace(doc, 120);
    doc.moveDown(2);

    const signatureY = doc.y + 10;
    const signaturePath = resolveSignaturePath(data.signature_url);
    let footerY;

    if (signaturePath) {
      try {
        doc.image(signaturePath, 380, signatureY, { fit: [140, 50], align: 'left' });
        doc.fillColor('#64748b').fontSize(8).font('Helvetica')
          .text('Doctor\'s Signature', 380, signatureY + 54);
        footerY = signatureY + 74;
      } catch {
        doc.fillColor('#334155').fontSize(10).font('Helvetica')
          .text('Doctor\'s Signature', 380, signatureY);
        doc.strokeColor('#334155').moveTo(380, signatureY + 25).lineTo(520, signatureY + 25).stroke();
        footerY = signatureY + 50;
      }
    } else {
      doc.fillColor('#334155').fontSize(10).font('Helvetica')
        .text('Doctor\'s Signature', 380, signatureY);
      doc.strokeColor('#334155').moveTo(380, signatureY + 25).lineTo(520, signatureY + 25).stroke();
      footerY = signatureY + 50;
    }
    doc.strokeColor('#e2e8f0').lineWidth(1).moveTo(LEFT_MARGIN, footerY).lineTo(LEFT_MARGIN + CONTENT_WIDTH, footerY).stroke();
    doc.fillColor('#94a3b8').fontSize(8).font('Helvetica')
      .text('This is a computer-generated prescription. Please consult your doctor before changing medication.', LEFT_MARGIN, footerY + 10, { align: 'center', width: CONTENT_WIDTH })
      .text(`Generated by MediCare HMS • ${new Date().toISOString()}`, LEFT_MARGIN, footerY + 24, { align: 'center', width: CONTENT_WIDTH });

    doc.end();
    stream.on('finish', resolve);
    stream.on('error', reject);
  });

  const pdfUrl = `/uploads/prescriptions/${filename}`;
  await query('UPDATE prescriptions SET pdf_url = $1 WHERE id = $2', [pdfUrl, prescriptionId]);

  return { filepath, filename, pdfUrl };
}

function getPdfPath(prescriptionId) {
  return path.join(UPLOAD_DIR, `prescription-${prescriptionId}.pdf`);
}

function resolveSignaturePath(signatureUrl) {
  if (!signatureUrl) return null;
  const filepath = path.join(SIGNATURE_DIR, path.basename(signatureUrl));
  return fs.existsSync(filepath) ? filepath : null;
}

module.exports = { generatePrescriptionPdf, fetchPrescriptionData, getPdfPath, UPLOAD_DIR };
