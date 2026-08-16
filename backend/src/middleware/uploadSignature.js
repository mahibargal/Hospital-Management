const multer = require('multer');
const path = require('path');
const fs = require('fs');

const SIGNATURE_DIR = process.env.SIGNATURE_UPLOAD_DIR || path.join(__dirname, '../../uploads/signatures');

function ensureSignatureDir() {
  if (!fs.existsSync(SIGNATURE_DIR)) {
    fs.mkdirSync(SIGNATURE_DIR, { recursive: true });
  }
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    ensureSignatureDir();
    cb(null, SIGNATURE_DIR);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowed = ['.png', '.jpg', '.jpeg', '.webp'];
    const safeExt = allowed.includes(ext) ? ext : '.png';
    cb(null, `doctor-${req.user.doctor_id}${safeExt}`);
  },
});

const fileFilter = (_req, file, cb) => {
  const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
  if (allowed.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(Object.assign(new Error('Only PNG, JPG, or WEBP images are allowed'), { status: 400 }));
  }
};

const uploadSignature = multer({
  storage,
  fileFilter,
  limits: { fileSize: 2 * 1024 * 1024 },
}).single('signature');

module.exports = { uploadSignature, SIGNATURE_DIR };
